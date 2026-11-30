/**
 * Fixtures mode, money and numbers: advances and part payments the karigar signs, and WhatsApp
 * number changes. Kept apart from fixtures.ts so the sample workshop stays readable.
 *
 * Every name, phone and amount here is a placeholder. Like fixtures.ts this plays the API's part,
 * so it uses the @otto/domain rules (checkMoneyEntry, confirmStep, netMoney, decideNumberChange).
 */
import { checkMoneyEntry, confirmStep, decideNumberChange, formatRupees, moneyLineText, netMoney, planNumberChange, type MoneyNetting } from "@otto/domain";
import { ApiError } from "./client";
import type { BenchMoney, BenchNumber, MoneyEntry, MoneyKind, MoneyLine, MoneyStatus, NewMoneyEntry, NumberChange, Party, SettlementLine } from "./types";

export interface MoneyStore {
  entries: MoneyEntry[];
  changes: NumberChange[];
  /** Signed confirm links for money: token to entry id. */
  tokens: Record<string, string>;
  /** Entries already taken off in a settlement. */
  settled: string[];
  /** Lots already in a settlement, so the preview does not pay them twice. */
  settledLots: string[];
  clock: number;
}

const at = (date: string, time: string) => `${date}T${time}:00+05:30`;

function entry(id: string, party: { id: string; name: string }, kind: MoneyKind, amountPaise: number, date: string, status: MoneyStatus, note: string | null): MoneyEntry {
  const given = { side: "giver" as const, via: "app", decision: "ok" as const, at: at(date, "18:00"), name: "Owner" };
  const signed = { side: "receiver" as const, via: "whatsapp", decision: "ok" as const, at: at(date, "18:20"), name: party.name };
  return {
    id,
    partyId: party.id,
    party,
    kind,
    amountPaise,
    amountText: formatRupees(amountPaise),
    date,
    note,
    status,
    disputeNote: null,
    confirmations: status === "locked" ? [given, signed] : [given],
    createdAt: at(date, "18:00"),
    lockedAt: status === "locked" ? at(date, "18:20") : null,
  };
}

export function seedMoney(): MoneyStore {
  return {
    entries: [
      entry("m-biswajit-1", { id: "k-biswajit", name: "Biswajit" }, "advance", 200_000, "2026-11-30", "pending", "Weekly advance"),
      entry("m-manoj-2", { id: "k-manoj", name: "Manoj" }, "advance", 150_000, "2026-11-26", "locked", "Weekly advance"),
      entry("m-ravi-1", { id: "k-ravi", name: "Ravi" }, "part_payment", 300_000, "2026-11-20", "locked", null),
      entry("m-manoj-1", { id: "k-manoj", name: "Manoj" }, "advance", 500_000, "2026-11-12", "locked", "Weekly advance"),
    ],
    changes: [
      { id: "n-shafeeq-1", partyId: "k-shafeeq", from: "+911000000004", to: "+911000000014", status: "pending", via: null, reason: null, createdAt: at("2026-11-29", "17:10"), decidedAt: null },
    ],
    tokens: { "demo-m-biswajit": "m-biswajit-1" },
    settled: ["m-manoj-1"],
    settledLots: ["lot-12"],
    clock: 0,
  };
}

// The store survives hot reloads in dev, like the main fixtures store.
const g = globalThis as unknown as { __ottoFakeMoney?: MoneyStore };

export function moneyStore(): MoneyStore {
  g.__ottoFakeMoney ??= seedMoney();
  return g.__ottoFakeMoney;
}

export function resetMoney(): void {
  g.__ottoFakeMoney = seedMoney();
}

function now(m: MoneyStore): string {
  m.clock += 1;
  const d = new Date(new Date(at("2026-11-30", "12:00")).getTime() + m.clock * 60_000 + 330 * 60_000);
  return `${d.toISOString().slice(0, 16)}:00+05:30`;
}

export function moneyLineOf(e: MoneyEntry): MoneyLine {
  const line = { id: e.id, kind: e.kind, date: e.date, amountPaise: e.amountPaise };
  return { ...line, amountText: formatRupees(-e.amountPaise), label: moneyLineText(line) };
}

/** A money entry as a line of the sample settlements: taken off, named by its kind. */
export function settlementLineOf(id: string): SettlementLine {
  const e = seedMoney().entries.find((x) => x.id === id)!;
  return { label: moneyLineText(e), amountPaise: -e.amountPaise, amountText: formatRupees(-e.amountPaise), moneyKind: e.kind, date: e.date };
}

/** Labour less every entry he signed for, line by line; waiting and disputed ones are listed only. */
export function netFor(partyId: string, labourPaise: number): MoneyNetting {
  const m = moneyStore();
  return netMoney(
    labourPaise,
    m.entries.filter((e) => e.partyId === partyId && !m.settled.includes(e.id)),
  );
}

export function listMoney(query?: { partyId?: string; status?: MoneyStatus }): MoneyEntry[] {
  return moneyStore()
    .entries.filter((e) => !query?.partyId || e.partyId === query.partyId)
    .filter((e) => !query?.status || e.status === query.status)
    .sort((a, b) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)));
}

export function recordMoney(party: Party, body: NewMoneyEntry, today: string): MoneyEntry {
  const m = moneyStore();
  const again = body.clientId ? m.entries.find((e) => e.id === `m-${body.clientId}`) : undefined;
  if (again) return { ...again, replayed: true };
  if (party.type === "shop") throw new ApiError(400, "NOT_A_WORKER", "Advances and part payments are recorded for karigars and specialists");
  const date = body.date ?? today;
  const findings = checkMoneyEntry({ kind: body.kind, amountPaise: body.amountPaise, date }, today);
  if (findings.length) throw new ApiError(400, "MONEY_INVALID", `This entry cannot be recorded: ${findings.join(", ")}`, { findings });
  const id = body.clientId ? `m-${body.clientId}` : `m-${Math.random().toString(36).slice(2, 10)}`;
  const e = entry(id, { id: party.id, name: party.name }, body.kind, body.amountPaise, date, "pending", body.note?.trim() || null);
  e.createdAt = now(m);
  e.confirmations = [{ ...e.confirmations[0]!, at: e.createdAt }];
  m.entries.unshift(e);
  m.tokens[`demo-${id}`] = id;
  return { ...e, replayed: false };
}

export function decideMoney(id: string, decision: "ok" | "problem", via: string, note?: string): { id: string; status: MoneyStatus; simulated?: boolean } {
  const m = moneyStore();
  const e = m.entries.find((x) => x.id === id);
  if (!e) throw new ApiError(404, "NOT_FOUND", "Money entry not found");
  const step = confirmStep(e.status, decision);
  if (step.changed) {
    const when = now(m);
    e.status = step.status;
    e.confirmations = [...e.confirmations, { side: "receiver", via, decision, at: when, name: e.party?.name, note: note ?? null }];
    if (step.status === "locked") e.lockedAt = when;
    else e.disputeNote = note ?? "Marked as a problem";
  }
  return { id: e.id, status: e.status, simulated: via === "demo" || undefined };
}

export function moneyForToken(token: string): MoneyEntry | null {
  const m = moneyStore();
  const id = m.tokens[token];
  return id ? (m.entries.find((e) => e.id === id) ?? null) : null;
}

export function benchMoney(parties: Party[]): BenchMoney[] {
  return moneyStore()
    .entries.filter((e) => e.status === "pending")
    .map((e) => {
      const p = parties.find((x) => x.id === e.partyId)!;
      return { moneyId: e.id, party: { id: p.id, name: p.name, hasPin: true }, kind: e.kind, amountPaise: e.amountPaise, amountText: e.amountText, date: e.date };
    });
}

// Number changes

const mask = (n: string | null) => (n ? `****${n.replace(/[^0-9]/g, "").slice(-4)}` : "none");

export function pendingNumber(partyId: string): NumberChange | null {
  return moneyStore().changes.find((c) => c.partyId === partyId && c.status === "pending") ?? null;
}

/** Proposes a number. The party's number changes here only for a first number; otherwise it waits for him. */
export function proposeNumber(party: Party, to: string): { plan: "same" | "first" | "confirm"; change: NumberChange | null } {
  const m = moneyStore();
  const plan = planNumberChange(party.whatsapp || null, to);
  if (plan === "same") return { plan, change: pendingNumber(party.id) };
  for (const c of m.changes) if (c.partyId === party.id && c.status === "pending") c.status = "cancelled";
  const when = now(m);
  const change: NumberChange = { id: `n-${Math.random().toString(36).slice(2, 10)}`, partyId: party.id, from: party.whatsapp || null, to, status: plan === "first" ? "confirmed" : "pending", via: plan === "first" ? "first" : null, reason: null, createdAt: when, decidedAt: plan === "first" ? when : null };
  if (plan === "first") party.whatsapp = to;
  m.changes.unshift(change);
  return { plan, change };
}

const NUMBER_ERRORS: Record<string, [number, string]> = {
  NOT_PENDING: [409, "This number change is not waiting any more"],
  WRONG_NUMBER: [403, "Only a tap from the old number can confirm a number change"],
  BAD_PIN: [401, "Wrong PIN"],
  REASON_TOO_SHORT: [400, "Write why the number is changed without his confirmation (at least 10 letters)"],
};

function settleNumber(party: Party, change: NumberChange, answer: Parameters<typeof decideNumberChange>[1], via: string): NumberChange {
  const outcome = decideNumberChange({ status: change.status, fromNumber: change.from }, answer);
  if (!outcome.ok) {
    const [status, message] = NUMBER_ERRORS[outcome.code]!;
    throw new ApiError(status, outcome.code, message);
  }
  change.status = outcome.status;
  change.via = via;
  change.reason = answer.via === "forced" ? answer.reason.trim() : null;
  change.decidedAt = now(moneyStore());
  if (outcome.applies) party.whatsapp = change.to ?? "";
  return change;
}

export function forceNumber(party: Party, reason: string): NumberChange {
  const change = pendingNumber(party.id);
  if (!change) throw new ApiError(404, "NOTHING_WAITING", "No number change is waiting for this person. Propose the new number first.");
  return settleNumber(party, change, { via: "forced", reason }, "forced");
}

export function benchNumber(party: Party, changeId: string, decision: "ok" | "problem", pinOk: boolean): NumberChange {
  const change = moneyStore().changes.find((c) => c.id === changeId && c.partyId === party.id);
  if (!change) throw new ApiError(400, "WRONG_PERSON", "This number change is for someone else");
  return settleNumber(party, change, { via: "bench", decision, pinOk }, "bench");
}

export function benchNumbers(parties: Party[]): BenchNumber[] {
  return moneyStore()
    .changes.filter((c) => c.status === "pending")
    .map((c) => {
      const p = parties.find((x) => x.id === c.partyId)!;
      return { numberChangeId: c.id, party: { id: p.id, name: p.name, hasPin: true }, from: mask(c.from), to: mask(c.to), createdAt: c.createdAt };
    });
}
