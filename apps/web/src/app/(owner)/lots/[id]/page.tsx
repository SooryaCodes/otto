import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiProblem } from "@/components/otto/api-problem";
import { Grams } from "@/components/otto/grams";
import { Pill } from "@/components/otto/pill";
import { Replay } from "@/components/otto/replay";
import { ScalePhoto } from "@/components/otto/scale-photo";
import { Simulated } from "@/components/otto/simulated";
import { ApiError, type LotDetail, type Weighing } from "@/lib/api";
import { formatDate, formatDateTime, formatDay, karat, percentFromBp } from "@/lib/format";
import {
  directionLabel,
  kindLabel,
  riskLabel,
  riskTone,
  statusTone,
  verdictLabel,
  verdictTone,
  viaLabel,
  weighingStatusLabel,
} from "@/lib/labels";
import { load } from "@/lib/load";
import { orLogin, ownerApi } from "@/lib/session";

export const metadata: Metadata = { title: "Lot" };

export default async function LotPage({ params }: PageProps<"/lots/[id]">) {
  const { id } = await params;
  const path = `/lots/${id}`;
  const api = await ownerApi(path);
  const res = await load(() => orLogin(path, () => Promise.all([api.getLot(id), api.getLotEvents(id)])));
  if (!res.ok) {
    if (res.error instanceof ApiError && res.error.status === 404) notFound();
    return <ApiProblem error={res.error} />;
  }
  const [lot, chain] = res.data;

  return (
    <div className="mx-auto max-w-4xl space-y-10">
      <div className="space-y-4 text-center">
        <Link href="/board" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Board
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{lot.item}</h1>
        <p className="text-muted-foreground">
          Lot {lot.ref} · {lot.karigar.name} · {karat(lot.purityPpt)} {lot.metal}
          {lot.dueDate ? ` · due ${formatDay(lot.dueDate)}` : ""}
        </p>
        <div className="flex justify-center gap-2">
          <Pill tone={riskTone[lot.risk]}>{riskLabel[lot.risk]}</Pill>
          <Pill>{lot.status === "open" ? "Open" : "Closed"}</Pill>
        </div>
      </div>

      <Totals lot={lot} />

      {lot.plan ? (
        <section aria-labelledby="plan" className="space-y-3">
          <h2 id="plan" className="text-xl font-semibold">
            Plan
          </h2>
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Due from karigar", lot.plan.dueFromKarigar],
              ["Hallmarking from", lot.plan.hallmarkFrom],
              ["Fitting", lot.plan.fitting],
              ["Occasion", lot.plan.occasion],
            ].map(([label, date]) => (
              <li key={label} className="rounded-xl border bg-card p-4">
                <p className="text-sm text-muted-foreground">{label}</p>
                <p className="mt-1 font-medium">{formatDate(date)}</p>
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted-foreground">Worked back from the occasion by the planner in the API.</p>
        </section>
      ) : null}

      <section aria-labelledby="weighings" className="space-y-3">
        <h2 id="weighings" className="text-xl font-semibold">
          Every weighing
        </h2>
        {lot.weighings.length === 0 ? <p className="text-sm text-muted-foreground">No weighings yet.</p> : null}
        <ul className="space-y-3">
          {lot.weighings.map((w) => (
            <WeighingCard key={w.id} w={w} />
          ))}
        </ul>
      </section>

      <Replay events={chain.events} server={chain.verify} />
    </div>
  );
}

function Totals({ lot }: { lot: LotDetail }) {
  const loss = lot.loss;
  return (
    <section aria-label="Totals" className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
      <Stat label="Issued" value={<Grams value={lot.issued} />} />
      <Stat label="Returned" value={<Grams value={lot.returned} />} note={loss?.piece ? <>pieces <Grams value={loss.piece} /></> : null} />
      <Stat label="Scrap" value={loss?.scrap ? <Grams value={loss.scrap} /> : <span className="text-muted-foreground">None yet</span>} />
      {lot.status === "open" ? (
        // While a lot is open, issued minus returned is gold still out, not loss. The verdict comes at close.
        <Stat
          label="Not back yet"
          value={loss ? <Grams value={loss.loss} /> : <Grams value={lot.issued} />}
          note="loss is judged when the lot closes"
        />
      ) : (
        <Stat
          label="Loss"
          value={loss ? <Grams value={loss.loss} /> : <span className="text-base font-normal text-muted-foreground">No piece came back</span>}
          note={
            loss ? (
              <span className="inline-flex flex-wrap items-center gap-2">
                <span className="num">{percentFromBp(loss.lossBp)}</span>
                {loss.verdict ? <Pill tone={verdictTone[loss.verdict]}>{verdictLabel[loss.verdict]}</Pill> : null}
              </span>
            ) : null
          }
        />
      )}
    </section>
  );
}

function Stat({ label, value, note }: { label: string; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="border-t-2 border-foreground/85 pt-3">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
      {note ? <div className="mt-1 text-xs text-muted-foreground">{note}</div> : null}
    </div>
  );
}

function WeighingCard({ w }: { w: Weighing }) {
  const findings = w.check?.findings ?? w.findings ?? [];
  const confirmations = w.confirmations ?? [];
  return (
    <li className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:flex-row">
      <a href={w.photoUrl} target="_blank" rel="noreferrer" className="shrink-0">
        <ScalePhoto src={w.photoUrl} alt={`Scale photo for ${w.id}`} className="h-28 w-full sm:w-40" />
      </a>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-medium">
            {directionLabel[w.direction]} · {kindLabel[w.kind]}
          </p>
          <Pill tone={statusTone[w.status]}>{weighingStatusLabel[w.status]}</Pill>
        </div>
        <p className="text-2xl font-semibold">
          <Grams value={w.weight} empty="No agreed weight" />
        </p>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          <div className="flex gap-2">
            <dt className="text-muted-foreground">Phone read</dt>
            <dd className="num">{w.phoneReading ?? "nothing"}</dd>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <dt className="text-muted-foreground">Cloud read</dt>
            <dd className="num">{w.cloudReading ?? "nothing"}</dd>
            {w.cloud?.simulated ? <Simulated /> : null}
          </div>
        </dl>
        {findings.length > 0 ? (
          <ul className="space-y-1 text-sm">
            {findings.map((f) => (
              <li key={f.code} className={f.severity === "block" ? "text-alert" : "text-gold"}>
                <span className="num text-xs">{f.code}</span> {f.message}
              </li>
            ))}
          </ul>
        ) : null}
        <p className="text-xs text-muted-foreground">
          Weighed {formatDateTime(w.createdAt)}
          {confirmations.length > 0
            ? ` · ${confirmations
                .map((c) => `${c.decision === "ok" ? "OK" : "Problem"} from ${c.name ?? (c.side === "giver" ? "the workshop" : "the karigar")} (${viaLabel[c.via] ?? c.via})`)
                .join(", ")}`
            : ""}
        </p>
      </div>
    </li>
  );
}
