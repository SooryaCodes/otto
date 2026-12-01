import { Inject, Injectable, Module } from '@nestjs/common';
import {
  type AwayImpact,
  type AwayPeriod,
  DEFAULT_PLAN,
  type IsoDate,
  type PlanSettings,
  addDays,
  awayImpact,
  centreKey,
  daysBetween,
  hallmarkAllowance,
  turnaround,
} from '@otto/domain';
import { and, eq, gte, inArray } from 'drizzle-orm';
import { DB, type Db } from '../db/db.module.js';
import { awayPeriods, hallmarkTrips } from '../db/schema.js';

/** Today in India as YYYY-MM-DD. Kept here (not imported from lots) so lots can depend on the Planner. */
export function plannerToday(): IsoDate {
  return new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
}

/** The calendar day in India of a stored time. */
export function istDay(at: Date): IsoDate {
  return new Date(at.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
}

type AwayRow = typeof awayPeriods.$inferSelect;
type TripRow = typeof hallmarkTrips.$inferSelect;

/** What anyone sees of an away period: the dates and who set them. Never a reason; none is kept. */
export function awayView(a: AwayRow) {
  return {
    id: a.id,
    partyId: a.partyId,
    from: a.fromDate,
    to: a.toDate,
    days: daysBetween(a.fromDate, a.toDate) + 1,
    status: a.status,
    setBy: a.setBy,
    createdAt: a.createdAt,
    confirmedAt: a.confirmedAt,
  };
}

export interface CentreTurnaround {
  centre: string;
  /** Completed trips the median is taken over (the last 10 at most). */
  trips: number;
  medianMinutes: number | null;
  /** The median as plan days. */
  days: number | null;
  /** Three or more trips: the Planner uses this instead of the fixed allowance. */
  measured: boolean;
  /** Trips sent and not back yet. */
  atCentre: number;
  lastSentAt: Date | null;
}

export interface HallmarkPlan {
  /** The centre the plan assumes: this lot's own trip, or the workshop's usual centre. Null with no trips at all. */
  centre: string | null;
  days: number;
  source: 'measured' | 'default';
  trips: number;
  medianMinutes: number | null;
}

/** The lot fields the Planner reads. */
export interface PlannedLot {
  id: string;
  karigarId: string;
  dueDate: string | null;
  workDays: number | null;
  createdAt: Date;
  status: 'open' | 'closed';
}

/**
 * The Planner's facts from the database: confirmed away days and measured hallmarking times.
 * Every date and number comes from @otto/domain; this only loads and groups.
 */
@Injectable()
export class PlannerService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Confirmed away periods per person that ended within the last year or are still to come (days already spent away count against open work). */
  async confirmedAway(workshopId: string, partyIds?: string[], since?: IsoDate): Promise<Map<string, AwayPeriod[]>> {
    if (partyIds && partyIds.length === 0) return new Map();
    const conds = [eq(awayPeriods.workshopId, workshopId), eq(awayPeriods.status, 'confirmed'), gte(awayPeriods.toDate, since ?? addDays(plannerToday(), -365))];
    if (partyIds) conds.push(inArray(awayPeriods.partyId, partyIds));
    const rows = await this.db.select().from(awayPeriods).where(and(...conds));
    const out = new Map<string, AwayPeriod[]>();
    for (const r of rows) out.set(r.partyId, [...(out.get(r.partyId) ?? []), { from: r.fromDate, to: r.toDate }]);
    return out;
  }

  /** How the away days bear on one lot: null when they do not push it past its due date. */
  impact(lot: PlannedLot, periods: readonly AwayPeriod[] | undefined, reportedDone: boolean, today = plannerToday()): AwayImpact | null {
    if (lot.status !== 'open' || reportedDone || !lot.dueDate || !periods?.length) return null;
    const start = istDay(lot.createdAt);
    const workDays = lot.workDays ?? Math.max(0, daysBetween(start, lot.dueDate));
    return awayImpact({ start, workDays, due: lot.dueDate }, today, periods);
  }

  async trips(workshopId: string): Promise<TripRow[]> {
    return this.db.select().from(hallmarkTrips).where(eq(hallmarkTrips.workshopId, workshopId));
  }

  /** Turnaround per centre, busiest first. Spellings that differ only in case or spaces are one centre. */
  centres(trips: readonly TripRow[]): CentreTurnaround[] {
    const groups = new Map<string, TripRow[]>();
    for (const t of trips) groups.set(centreKey(t.centre), [...(groups.get(centreKey(t.centre)) ?? []), t]);
    const out: CentreTurnaround[] = [];
    for (const rows of groups.values()) {
      const latest = [...rows].sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime());
      const ta = turnaround(rows.map((r) => ({ sentAt: r.sentAt.toISOString(), receivedAt: r.receivedAt?.toISOString() ?? null })));
      out.push({
        centre: latest[0]!.centre,
        trips: ta.trips,
        medianMinutes: ta.medianMinutes,
        days: ta.days,
        measured: ta.measured,
        atCentre: rows.filter((r) => r.receivedAt == null).length,
        lastSentAt: latest[0]!.sentAt,
      });
    }
    return out.sort((a, b) => b.trips - a.trips || (b.lastSentAt?.getTime() ?? 0) - (a.lastSentAt?.getTime() ?? 0));
  }

  /** Hallmarking days for a lot: its own centre if it has been sent before, else the usual centre, else the fixed allowance. */
  hallmarkPlan(trips: readonly TripRow[], lotId?: string | null): HallmarkPlan {
    const centres = this.centres(trips);
    const own = lotId ? [...trips].filter((t) => t.lotId === lotId).sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime())[0] : undefined;
    const chosen = own ? centres.find((c) => centreKey(c.centre) === centreKey(own.centre)) : centres.find((c) => c.trips > 0);
    const allowance = hallmarkAllowance(chosen ? { trips: chosen.trips, medianMinutes: chosen.medianMinutes, days: chosen.days, measured: chosen.measured } : null, DEFAULT_PLAN.hallmarkDays);
    return { centre: chosen?.centre ?? null, days: allowance.days, source: allowance.source, trips: chosen?.trips ?? 0, medianMinutes: chosen?.medianMinutes ?? null };
  }

  /** Plan settings with the measured hallmarking days in place of the fixed allowance. */
  settings(hallmark: HallmarkPlan): PlanSettings {
    return { ...DEFAULT_PLAN, hallmarkDays: hallmark.days };
  }

  async settingsFor(workshopId: string, lotId?: string | null): Promise<{ settings: PlanSettings; hallmark: HallmarkPlan }> {
    const hallmark = this.hallmarkPlan(await this.trips(workshopId), lotId);
    return { settings: this.settings(hallmark), hallmark };
  }
}

@Module({ providers: [PlannerService], exports: [PlannerService] })
export class PlannerModule {}
