import { type MoneyEntryForNetting, type MoneyLine, formatRupees, moneyLineText } from '@otto/domain';
import { and, desc, eq, inArray, ne } from 'drizzle-orm';
import type { DbOrTx } from '../db/db.module.js';
import { confirmations, moneyEntries, parties, settlements } from '../db/schema.js';

type MoneyRow = typeof moneyEntries.$inferSelect;
type ConfirmationRow = typeof confirmations.$inferSelect;

/** One money entry as the apps see it. Amounts are integer paise with a ready rupee string. */
export function moneyView(e: MoneyRow, party?: { id: string; name: string } | null, cs: ConfirmationRow[] = []) {
  return {
    id: e.id,
    partyId: e.partyId,
    party: party ? { id: party.id, name: party.name } : undefined,
    kind: e.kind,
    amountPaise: e.amountPaise,
    amountText: formatRupees(e.amountPaise),
    date: e.date,
    note: e.note,
    status: e.status,
    disputeNote: e.disputeNote,
    confirmations: cs.map((c) => ({ side: c.side, via: c.via, decision: c.decision, at: c.createdAt })),
    createdAt: e.createdAt,
    lockedAt: e.lockedAt,
  };
}

export type MoneyView = ReturnType<typeof moneyView>;

/** A netted or flagged line inside a settlement, with its rupee text. */
export function moneyLineView(l: MoneyLine) {
  return { id: l.id, kind: l.kind, date: l.date, amountPaise: l.amountPaise, amountText: formatRupees(-l.amountPaise), label: moneyLineText(l) };
}

/** Money entries with their party and signatures, newest first. */
export async function moneyWithConfirmations(db: DbOrTx, workshopId: string, filter: { partyId?: string; status?: MoneyRow['status']; ids?: string[] } = {}) {
  const conds = [eq(moneyEntries.workshopId, workshopId)];
  if (filter.partyId) conds.push(eq(moneyEntries.partyId, filter.partyId));
  if (filter.status) conds.push(eq(moneyEntries.status, filter.status));
  if (filter.ids) conds.push(inArray(moneyEntries.id, filter.ids.length ? filter.ids : ['']));
  const rows = await db
    .select({ e: moneyEntries, party: { id: parties.id, name: parties.name } })
    .from(moneyEntries)
    .innerJoin(parties, eq(parties.id, moneyEntries.partyId))
    .where(and(...conds))
    .orderBy(desc(moneyEntries.date), desc(moneyEntries.createdAt))
    .limit(200);
  const ids = rows.map((r) => r.e.id);
  const cs = ids.length ? await db.select().from(confirmations).where(inArray(confirmations.moneyEntryId, ids)) : [];
  return rows.map((r) => moneyView(r.e, r.party, cs.filter((c) => c.moneyEntryId === r.e.id)));
}

/** Entries already taken off in a settlement that stands (a questioned one is redone, so its entries are free again). */
export async function settledMoneyIds(db: DbOrTx, partyId: string): Promise<Set<string>> {
  const rows = await db.select({ data: settlements.data }).from(settlements).where(and(eq(settlements.partyId, partyId), ne(settlements.status, 'questioned')));
  return new Set(rows.flatMap((r) => ((r.data as { money?: { lines?: { id: string }[] } }).money?.lines ?? []).map((l) => l.id)));
}

/** Everything given to this person that no settlement has taken off yet: locked, waiting and disputed. */
export async function unsettledMoney(db: DbOrTx, workshopId: string, partyId: string): Promise<MoneyEntryForNetting[]> {
  const settled = await settledMoneyIds(db, partyId);
  const rows = await db.select().from(moneyEntries).where(and(eq(moneyEntries.workshopId, workshopId), eq(moneyEntries.partyId, partyId)));
  return rows.filter((r) => !settled.has(r.id)).map((r) => ({ id: r.id, kind: r.kind, amountPaise: r.amountPaise, date: r.date, status: r.status }));
}
