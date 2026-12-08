import type { Metadata } from "next";
import Link from "next/link";
import { ApiProblem } from "@/components/otto/api-problem";
import { EmptyState } from "@/components/otto/empty-state";
import { Grams } from "@/components/otto/grams";
import { Status } from "@/components/otto/status";
import type { BenchWaiting, Lot } from "@/lib/api";
import { formatDay, karat } from "@/lib/format";
import { riskLabel, riskTone, verdictLabel, verdictTone } from "@/lib/labels";
import { load } from "@/lib/load";
import { orLogin, ownerApi } from "@/lib/session";
import { cn } from "@/lib/utils";
import { waitingForOk, waitingTotal } from "@/lib/waiting";

export const metadata: Metadata = { title: "Lots" };

const COLS = "md:grid md:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] md:items-center md:gap-4";

export default async function LotsPage({ searchParams }: PageProps<"/lots">) {
  const sp = await searchParams;
  const status = sp.status === "closed" ? "closed" : "open";
  const path = status === "closed" ? "/lots?status=closed" : "/lots";
  const api = await ownerApi(path);
  const [res, waiting] = await Promise.all([load(() => orLogin(path, () => api.listLots({ status }))), status === "open" ? waitingForOk(api) : []]);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="title">Lots</h1>
        <nav aria-label="Which lots" className="inline-flex rounded-full bg-surface-2 p-1">
          {(["open", "closed"] as const).map((s) => (
            <Link
              key={s}
              href={s === "open" ? "/lots" : "/lots?status=closed"}
              aria-current={s === status ? "page" : undefined}
              className={cn(
                "inline-flex h-10 items-center rounded-full px-5 text-[15px] transition-colors",
                s === status ? "bg-surface font-medium" : "text-ink-2 hover:text-ink",
              )}
            >
              {s === "open" ? "Open" : "Closed"}
            </Link>
          ))}
        </nav>
      </header>

      {!res.ok ? (
        <ApiProblem error={res.error} title="The lots could not load" />
      ) : res.data.length === 0 ? (
        <EmptyState art="pouches">{status === "open" ? "No open lots. A lot opens when gold is given to a karigar." : "No closed lots yet."}</EmptyState>
      ) : (
        <div className="rounded-[20px] bg-surface p-2 sm:p-3">
          <div className={cn("hidden px-3 pt-2 pb-1 text-sm text-ink-2", COLS)}>
            <span>Lot</span>
            <span className="text-right">Given</span>
            <span className="text-right">Back</span>
            <span className="pl-4">Status</span>
          </div>
          <ul>
            {res.data.map((lot) => (
              <LotRow key={lot.id} lot={lot} waiting={waiting.filter((w) => w.lot.ref === lot.ref)} />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function LotRow({ lot, waiting }: { lot: Lot; waiting: BenchWaiting[] }) {
  const note = [lot.ref, lot.karigar.name, karat(lot.purityPpt), lot.dueDate ? `due ${formatDay(lot.dueDate)}` : null].filter(Boolean).join(" · ");
  // Gold given but not yet OK'd by the karigar: the ledger says 0.000 g, so say what is really waiting.
  const givenWaiting = waiting.filter((w) => w.direction === "issue");
  const unconfirmed = lot.status === "open" && lot.issued === "0.000" && givenWaiting.length > 0;
  const given = unconfirmed ? <Grams value={waitingTotal(givenWaiting)} className="text-ink-2" /> : <Grams value={lot.issued} />;
  // A piece back but not yet OK'd keeps its lot's own status, with a note under it.
  const backWaiting = lot.status === "open" && !unconfirmed && waiting.some((w) => w.direction === "return");
  const status = unconfirmed ? (
    <Status tone="watch">Waits for OK</Status>
  ) : lot.status === "open" ? (
    <>
      <Status tone={riskTone[lot.risk]}>{riskLabel[lot.risk]}</Status>
      {backWaiting ? <p className="text-sm text-ink-2">Back, waits for OK</p> : null}
    </>
  ) : lot.loss?.verdict ? (
    <Status tone={verdictTone[lot.loss.verdict]}>{verdictLabel[lot.loss.verdict]}</Status>
  ) : (
    <Status>Closed</Status>
  );
  return (
    <li>
      <Link href={`/lots/${lot.id}`} className={cn("flex min-h-16 items-center gap-4 rounded-[14px] px-3 py-3 transition-colors hover:bg-surface-2", COLS)}>
        <div className="min-w-0 flex-1">
          <p className="font-medium md:truncate">{lot.item}</p>
          <p className="text-sm text-ink-2 md:truncate">{note}</p>
        </div>
        <p className="hidden text-right font-semibold md:block">{given}</p>
        <p className="hidden text-right md:block">
          <Grams value={lot.returned} />
        </p>
        <div className="hidden pl-4 md:block">{status}</div>
        <div className="text-right md:hidden">
          <p className="font-semibold">{given}</p>
          <div className="mt-0.5">{status}</div>
        </div>
      </Link>
    </li>
  );
}
