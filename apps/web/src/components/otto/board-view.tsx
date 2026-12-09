import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { AgentAction, BenchWaiting, Board, BoardRow } from "@/lib/api";
import { localeEnglishNames } from "@/i18n/locales";
import { formatDay, goldTone, gramsNumber } from "@/lib/format";
import { agentKindLabel, riskLabel, riskTone, verdictLabel } from "@/lib/labels";
import { waitingTotal } from "@/lib/waiting";
import { Avatar } from "./avatar";
import { Disclosure } from "./disclosure";
import { EmptyState } from "./empty-state";
import { Grams } from "./grams";
import { Money } from "./money";
import { Simulated } from "./simulated";
import { Status } from "./status";

/**
 * Today: how much gold is out, and what needs the owner. Shows only what GET /board returns;
 * the bar's split is drawn from the API's own weights.
 */
export function BoardView({ board, drafts = [], waiting = [], today }: { board: Board; drafts?: AgentAction[]; waiting?: BenchWaiting[]; today: string }) {
  const { totals } = board;
  const rows = [...board.karigars].sort((a, b) => gramsNumber(b.heldFine) - gramsNumber(a.heldFine));
  const holders = rows.filter((r) => gramsNumber(r.heldFine) > 0);
  const tone = new Map(holders.map((r, i) => [r.party.id, goldTone(i)]));
  // Needs you: the board's alerts first, then Otto AI's drafts waiting for approval. Three at most.
  const needs: Need[] = [
    ...board.alerts.map((a, i) => ({
      key: a.id ?? `${a.kind}-${i}`,
      title: a.title ?? a.text ?? "",
      body: a.title ? a.body : undefined,
      href: a.disputeId ? `/disputes/${encodeURIComponent(a.disputeId)}` : a.lotId ? `/lots/${a.lotId}` : "/approvals",
      action: a.disputeId ? "Open dispute" : a.lotId ? "Open lot" : "Open Otto AI",
      simulated: a.simulated,
    })),
    ...drafts.map((d) => ({
      key: d.id,
      title: d.title,
      body: `${agentKindLabel[d.kind] ?? d.kind} drafted by Otto AI. Nothing goes out until you approve.`,
      href: `/approvals?d=${encodeURIComponent(d.id)}`,
      action: "Review",
      simulated: d.data?.simulated,
    })),
  ].slice(0, 3);
  const needsYou = totals.needsYou ?? drafts.length;

  return (
    <div className="space-y-12">
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="title">Today</h1>
        <p className="text-ink-2">{formatDay(today)}</p>
      </header>

      <section aria-label="Gold out" className="rounded-[20px] bg-surface p-5 sm:p-8">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-ink-2">Gold out with karigars</p>
            <p className="figure mt-3">
              <Grams value={totals.heldFine} />
            </p>
            <p className="mt-3 text-sm text-ink-2">
              Pure gold, with {holders.length} of {rows.length} karigars
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:flex sm:flex-wrap sm:gap-x-10">
            <Figure label="Open lots" value={<span className="num">{totals.openLots}</span>} />
            <Figure label="At risk" value={<span className={totals.atRisk > 0 ? "num text-bad" : "num"}>{totals.atRisk}</span>} />
            <Figure label="Owed to karigars" value={<Money paise={totals.owedPaise} />} />
            {totals.heldFineSilver ? <Figure label="Silver out" value={<Grams value={totals.heldFineSilver} />} /> : null}
          </dl>
        </div>
        {holders.length > 0 ? (
          <div className="mt-8 flex h-3 gap-[3px] overflow-hidden rounded-full" role="img" aria-label="Gold out, split by karigar">
            {holders.map((r) => (
              <span
                key={r.party.id}
                title={`${r.party.name}: ${r.heldFine}\u202Fg`}
                className="h-full min-w-1 basis-0"
                style={{ flexGrow: gramsNumber(r.heldFine), backgroundColor: tone.get(r.party.id) }}
              />
            ))}
          </div>
        ) : null}
        <Disclosure label="Why pure gold?" className="mt-4">
          Pure gold is weight times touch, worked out by Otto for each weighing at its own touch. Every gram here was confirmed by both sides. Silver is kept apart and never added in.
        </Disclosure>
      </section>

      <section aria-labelledby="needs-you" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="needs-you" className="text-lg font-semibold">
            Needs you
          </h2>
          <Link href="/approvals" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-gold-deep hover:underline hover:underline-offset-4">
            {needsYou ? `${needsYou} drafts waiting` : "Otto AI"} <ArrowRight className="size-4" />
          </Link>
        </div>
        {needs.length === 0 ? (
          <EmptyState art={rows.length > 0 ? "chai" : undefined} compact>
            Nothing needs you right now.
          </EmptyState>
        ) : (
          <ul className={needs.length === 1 ? "grid gap-4" : needs.length === 2 ? "grid gap-4 md:grid-cols-2" : "grid gap-4 md:grid-cols-3"}>
            {needs.map((n) => (
              <li key={n.key} className="flex flex-col rounded-[20px] bg-surface p-5">
                <p className="font-semibold">{n.title}</p>
                {n.body ? <p className="mt-1.5 text-sm text-ink-2">{n.body}</p> : null}
                <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                  <Link href={n.href} className="inline-flex min-h-10 items-center gap-1 text-sm font-medium text-gold-deep hover:underline hover:underline-offset-4">
                    {n.action} <ArrowRight className="size-4" />
                  </Link>
                  {n.simulated ? <Simulated /> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="karigars" className="space-y-4">
        <h2 id="karigars" className="text-lg font-semibold">
          Karigars
        </h2>
        <div className="rounded-[20px] bg-surface p-2 sm:p-3">
          {rows.length === 0 ? (
            <EmptyState art="scale-rest" bare>
              No gold is out yet. Karigars show here once gold is given.
            </EmptyState>
          ) : null}
          <div className={rows.length === 0 ? "hidden" : "hidden grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,0.9fr)] gap-4 px-3 pt-2 pb-1 text-sm text-ink-2 md:grid"}>
            <span>Karigar</span>
            <span className="text-right">Gold held</span>
            <span>Next due</span>
            <span>Status</span>
            <span className="text-right">Owed</span>
          </div>
          <ul>
            {rows.map((row) => (
              <KarigarRow key={row.party.id} row={row} tone={tone.get(row.party.id)} waiting={waiting.filter((w) => w.party.id === row.party.id)} />
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

interface Need {
  key: string;
  title: string;
  body?: string;
  href: string;
  action: string;
  simulated?: boolean;
}

function Figure({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold">{value}</dd>
    </div>
  );
}

/** "35.000 g waits for OK": metal that moved but is not in the ledger until he says OK. */
function WaitingNote({ waiting, className }: { waiting: BenchWaiting[]; className?: string }) {
  if (waiting.length === 0) return null;
  const total = waitingTotal(waiting);
  return (
    <p className={className}>
      {waiting.length === 1 && total ? (
        <>
          <Grams value={total} /> waits for OK
        </>
      ) : (
        `${waiting.length} weights wait for OK`
      )}
    </p>
  );
}

function KarigarRow({ row, tone, waiting }: { row: BoardRow; tone?: string; waiting: BenchWaiting[] }) {
  const due = row.nextDue ? formatDay(row.nextDue) : null;
  const flagged = row.lossVerdict === "over_terms" || row.lossVerdict === "near_limit";
  // Under the "Karigar" column the word says nothing again: his language, and "Specialist" only for one.
  const language = localeEnglishNames[row.party.language] ?? row.party.language;
  const role = row.party.type === "specialist" ? `Specialist · ${language}` : language;
  return (
    <li>
      <Link href={`/people/${row.party.id}`} className="block rounded-[14px] px-3 py-3 transition-colors hover:bg-surface-2">
      {/* Wide screens: aligned columns. */}
      <div className="hidden min-h-12 grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,0.9fr)] items-center gap-4 md:grid">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={row.party.name} id={row.party.id} />
          <div className="min-w-0">
            <p className="truncate font-medium">{row.party.name}</p>
            <p className="truncate text-sm text-ink-2">{role}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="flex items-center justify-end gap-2 font-semibold">
            {tone ? <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: tone }} /> : null}
            <Grams value={row.heldFine} />
          </p>
          {row.heldFineSilver && row.heldFineSilver !== "0.000" ? (
            <p className="text-sm text-ink-2">
              silver <Grams value={row.heldFineSilver} />
            </p>
          ) : null}
          <WaitingNote waiting={waiting} className="text-sm text-ink-2" />
        </div>
        <div className="text-[15px]">
          {due ?? <span className="text-ink-2">None</span>}
          <p className="text-sm text-ink-2">{row.openLots === 1 ? "1 open lot" : `${row.openLots} open lots`}</p>
        </div>
        <div>
          <Status tone={riskTone[row.risk]}>{riskLabel[row.risk]}</Status>
          {flagged && row.lossVerdict ? <p className="mt-0.5 text-sm text-ink-2">{verdictLabel[row.lossVerdict]}</p> : null}
        </div>
        <p className="text-right">{row.owedPaise > 0 ? <Money paise={row.owedPaise} /> : <span className="text-ink-2">Nil</span>}</p>
      </div>

      {/* Phones: one main line and one note line. */}
      <div className="flex items-center gap-3 md:hidden">
        <Avatar name={row.party.name} id={row.party.id} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{row.party.name}</p>
          <p className="text-sm text-ink-2">{due ? `Due ${due}` : "Nothing due"}</p>
          {row.owedPaise > 0 ? (
            <p className="text-sm text-ink-2">
              Owed <Money paise={row.owedPaise} />
            </p>
          ) : null}
          <WaitingNote waiting={waiting} className="text-sm text-ink-2" />
        </div>
        <div className="text-right">
          <p className="font-semibold">
            <Grams value={row.heldFine} />
          </p>
          {row.heldFineSilver && row.heldFineSilver !== "0.000" ? (
            <p className="text-sm text-ink-2">
              silver <Grams value={row.heldFineSilver} />
            </p>
          ) : null}
          <Status tone={riskTone[row.risk]} className="mt-0.5">
            {riskLabel[row.risk]}
          </Status>
        </div>
      </div>
      </Link>
    </li>
  );
}
