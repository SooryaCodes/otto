import { Inject, Injectable } from '@nestjs/common';
import { type ChainedEvent, GENESIS_HASH, type VerifyResult, eventHash, verifyChain } from '@otto/domain';
import { asc, desc, eq, sql } from 'drizzle-orm';
import { DB, type Db, type DbOrTx } from '../db/db.module.js';
import { events } from '../db/schema.js';

export interface NewEvent {
  type: string;
  lotId?: string | null;
  data: Record<string, unknown>;
}

export interface StoredEvent extends ChainedEvent {
  type: string;
  lotId: string | null;
  createdAt: Date;
}

/**
 * Appends events to the workshop's hash chain. Must run inside a transaction:
 * an advisory lock per workshop keeps seq gapless when two requests race.
 */
@Injectable()
export class EventsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async append(tx: DbOrTx, workshopId: string, event: NewEvent): Promise<StoredEvent> {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${workshopId}))`);
    const [last] = await tx
      .select({ seq: events.seq, hash: events.hash })
      .from(events)
      .where(eq(events.workshopId, workshopId))
      .orderBy(desc(events.seq))
      .limit(1);
    const seq = (last?.seq ?? 0) + 1;
    const prevHash = last?.hash ?? GENESIS_HASH;
    const payload = { type: event.type, lotId: event.lotId ?? null, data: event.data, at: new Date().toISOString() };
    const hash = eventHash(prevHash, seq, payload);
    const [row] = await tx
      .insert(events)
      .values({ workshopId, seq, type: event.type, lotId: event.lotId ?? null, payload, prevHash, hash })
      .returning();
    return toStored(row!);
  }

  async chain(workshopId: string): Promise<StoredEvent[]> {
    const rows = await this.db.select().from(events).where(eq(events.workshopId, workshopId)).orderBy(asc(events.seq));
    return rows.map(toStored);
  }

  async verify(workshopId: string): Promise<VerifyResult> {
    return verifyChain(await this.chain(workshopId));
  }

  /** A lot's events plus the result of verifying the whole workshop chain they belong to. */
  async forLot(workshopId: string, lotId: string): Promise<{ events: StoredEvent[]; verify: VerifyResult }> {
    const all = await this.chain(workshopId);
    return { events: all.filter((e) => e.lotId === lotId), verify: verifyChain(all) };
  }
}

function toStored(row: typeof events.$inferSelect): StoredEvent {
  return {
    seq: row.seq,
    prevHash: row.prevHash,
    hash: row.hash,
    payload: row.payload,
    type: row.type,
    lotId: row.lotId,
    createdAt: row.createdAt,
  };
}
