import { ArrowLeft, ChevronDown, FileDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiProblem } from "@/components/otto/api-problem";
import { Art } from "@/components/otto/art";
import { EvidencePdfLink, LotPapers } from "@/components/otto/lot-papers";
import { Grams } from "@/components/otto/grams";
import { MessageMeterCard, VoiceNotes } from "@/components/otto/lot-messages";
import { Replay } from "@/components/otto/replay";
import { ScalePhoto } from "@/components/otto/scale-photo";
import { Simulated } from "@/components/otto/simulated";
import { Status } from "@/components/otto/status";
import { WeighingFacts, ownerFactLabels } from "@/components/otto/weighing-facts";
import { ApiError, type HallmarkTrip, type LotDetail, type Weighing } from "@/lib/api";
import { formatDate, formatDateTime, formatDay, formatTurnaround, gramsNumber, karat, percentFromBp } from "@/lib/format";
import { directionLabel, kindLabel, riskLabel, riskTone, statusTone, verdictLabel, verdictTone, viaLabel, weighingStatusLabel } from "@/lib/labels";
import { load } from "@/lib/load";
import { orLogin, ownerApi } from "@/lib/session";

export const metadata: Metadata = { title: "Lot" };

export default async function LotPage({ params, searchParams }: PageProps<"/lots/[id]">) {
  const { id } = await params;
  const path = `/lots/${id}`;
  const api = await ownerApi(path);
  const res = await load(() => orLogin(path, () => Promise.all([api.getLot(id), api.getLotEvents(id)])));
  if (!res.ok) {
    if (res.error instanceof ApiError && res.error.status === 404) notFound();
    return <ApiProblem error={res.error} />;
  }
  const [lot, chain] = res.data;
  // Messages and voice notes: their own call, so the lot still shows if it fails.
  const messages = await load(() => api.getLotMessages(id));
  // Trips load on their own, so an older API without them still shows the lot.
  const trips = await load(() => api.listHallmarkTrips({ lotId: id }));
  const note = [
    lot.ref,
    lot.karigar.name,
    lot.metal === "silver" ? `silver ${lot.purityPpt}` : `${karat(lot.purityPpt)} gold`,
    lot.touch ? `touch ${lot.touch}` : null,
    lot.itemType && lot.itemType !== "plain" ? itemTypeLabel[lot.itemType] : null,
    lot.creditTouch ? `credited at ${lot.creditTouch}` : null,
    lot.dueDate ? `due ${formatDay(lot.dueDate)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-10">
      <div>
        <Link href="/lots" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-gold-deep hover:underline hover:underline-offset-4">
          <ArrowLeft className="size-4" /> Lots
        </Link>
        <header className="mt-2 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="title">{lot.item}</h1>
            <p className="mt-2 text-ink-2">{note}</p>
          </div>
          <div className="pt-2">
            {lot.status === "open" ? <Status tone={riskTone[lot.risk]}>{riskLabel[lot.risk]}</Status> : <Status>Closed</Status>}
          </div>
        </header>
        {lot.away ? (
          // Only "away" and the dates; nobody records why.
          <p className="mt-3 text-[15px] text-bad">
            {lot.karigar.name} is away {formatDay(lot.away.from)} to {formatDay(lot.away.to)}. Done about {formatDay(lot.away.projected)}, {lot.away.lateByDays} {lot.away.lateByDays === 1 ? "day" : "days"} late.
          </p>
        ) : null}
      </div>

      <Totals lot={lot} />

      {lot.touchCheck?.returned ? <TouchCheckLine check={lot.touchCheck} /> : null}

      <div className={lot.plan ? "grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]" : ""}>
        <section aria-labelledby="weighings" className="rounded-[20px] bg-surface p-2 sm:p-3">
          <h2 id="weighings" className="px-3 pt-3 pb-2 text-lg font-semibold">
            Weighings
          </h2>
          {lot.weighings.length === 0 ? <p className="px-3 pb-4 text-ink-2">Nothing weighed yet.</p> : null}
          <ul>
            {lot.weighings.map((w) => (
              <WeighingRow key={w.id} w={w} />
            ))}
          </ul>
        </section>

        {lot.plan ? (
          <section aria-labelledby="plan" className="rounded-[20px] bg-surface p-5 sm:p-6">
            <h2 id="plan" className="text-lg font-semibold">
              Plan
            </h2>
            <dl className="mt-4 space-y-4">
              {(
                [
                  ["Due from karigar", lot.plan.dueFromKarigar],
                  ["Hallmarking from", lot.plan.hallmarkFrom],
                  ["Fitting", lot.plan.fitting],
                  ["Occasion", lot.plan.occasion],
                ] as const
              ).map(([label, date]) => (
                <div key={label} className="flex items-baseline justify-between gap-3">
                  <dt className="text-ink-2">{label}</dt>
                  <dd className="font-medium whitespace-nowrap">{formatDate(date)}</dd>
                </div>
              ))}
            </dl>
            {lot.plan.hallmark ? (
              <p className="mt-4 text-sm text-ink-2">
                {lot.plan.hallmark.source === "measured"
                  ? `Hallmarking ${lot.plan.hallmark.days} days, measured at ${lot.plan.hallmark.centre} over ${lot.plan.hallmark.trips} trips.`
                  : `Hallmarking ${lot.plan.hallmark.days} days, the fixed allowance until a centre has 3 trips back.`}
              </p>
            ) : null}
          </section>
        ) : null}
      </div>

      {messages.ok ? <VoiceNotes notes={messages.data.voiceNotes} /> : null}
      {trips.ok ? <LotTrips lotId={lot.id} trips={trips.data} /> : null}
      <LotPapers lot={lot} sp={await searchParams} />

      <Replay events={chain.events} server={chain.verify} />

      {messages.ok ? <MessageMeterCard meter={messages.data.meter} /> : null}

      <section aria-labelledby="evidence" className="flex items-center gap-5 rounded-[20px] bg-surface p-5 sm:p-6">
        <Art name="touchstone" size="spot" className="-my-2 hidden shrink-0 sm:block" />
        <div className="min-w-0">
          <h2 id="evidence" className="text-lg font-semibold">
            Evidence
          </h2>
          <p className="mt-1 text-sm text-ink-2">The lot, its photos and its chain, each with a fingerprint anyone can check. The PDF is a draft for a lawyer.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <a href={`/lots/${encodeURIComponent(lot.id)}/evidence`} download className={fileButton}>
              <FileDown className="size-4 shrink-0" aria-hidden />
              Download evidence file
            </a>
            <EvidencePdfLink lotId={lot.id} className={fileButton} />
          </div>
        </div>
      </section>
    </div>
  );
}

const fileButton = "inline-flex h-11 items-center gap-2 rounded-full bg-surface-2 px-4 text-sm font-medium text-ink hover:bg-surface-3";

function LotTrips({ lotId, trips }: { lotId: string; trips: HallmarkTrip[] }) {
  return (
    <section aria-labelledby="hallmark-trips" className="rounded-[20px] bg-surface p-2 sm:p-3">
      <div className="flex items-center justify-between gap-3 px-3 pt-3 pb-2">
        <h2 id="hallmark-trips" className="text-lg font-semibold">
          Time at hallmarking
        </h2>
        <Link href={`/hallmarking?lot=${encodeURIComponent(lotId)}#record`} className="inline-flex min-h-10 items-center rounded-full px-3 text-sm font-medium text-gold-deep hover:bg-surface-2">
          Record a trip
        </Link>
      </div>
      {trips.length === 0 ? <p className="px-3 pb-4 text-ink-2">No trip timed for this lot yet.</p> : null}
      <ul>
        {trips.map((t) => (
          <li key={t.id} className="flex min-h-16 items-center gap-4 rounded-[14px] px-3 py-3">
            {t.receiptPhotoUrl ? (
              <a href={t.receiptPhotoUrl} target="_blank" rel="noreferrer" className="shrink-0" aria-label="Open the receipt photo">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={t.receiptPhotoUrl} alt="Receipt photo" className="size-14 rounded-[14px] bg-surface-2 object-cover" />
              </a>
            ) : null}
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{t.centre}</p>
              <p className="text-sm text-ink-2">Sent {formatDateTime(t.sentAt)}</p>
            </div>
            {t.receivedAt ? <p className="num shrink-0 font-semibold">{formatTurnaround(t.turnaroundMinutes)}</p> : <Status tone="watch">At the centre</Status>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Totals({ lot }: { lot: LotDetail }) {
  const loss = lot.loss;
  const issued = gramsNumber(lot.issued);
  const share = issued > 0 ? Math.min(100, (gramsNumber(lot.returned) / issued) * 100) : 0;
  return (
    <section aria-label="Weights" className="rounded-[20px] bg-surface p-5 sm:p-8">
      <div className="grid gap-8 sm:grid-cols-2">
        <div>
          <p className="text-ink-2">Given</p>
          <p className="figure mt-3">
            <Grams value={lot.issued} />
          </p>
        </div>
        <div>
          <p className="text-ink-2">Back</p>
          <p className="figure mt-3">
            <Grams value={lot.returned} />
          </p>
        </div>
      </div>
      <div className="mt-8 h-2 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={`${Math.round(share)}% back`}>
        <div className="h-full rounded-full bg-gold" style={{ width: `${share}%` }} />
      </div>
      {/* The facts under the two figures: aligned rows (what is out, the stones, the pure weights), label over value. */}
      <dl className={factRow}>
        <Fact label="Scrap">{loss?.scrap ? <Grams value={loss.scrap} /> : <span className="text-ink-2">None yet</span>}</Fact>
        {lot.status === "open" ? (
          // While a lot is open, given minus back is gold still out, not loss. The verdict comes at close.
          <Fact label="Not back yet">{loss ? <Grams value={loss.loss} /> : <Grams value={lot.issued} />}</Fact>
        ) : loss ? (
          <Fact label="Loss">
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Grams value={loss.loss} />
              <span className="num text-ink-2">{percentFromBp(loss.lossBp)}</span>
              {loss.verdict ? <Status tone={verdictTone[loss.verdict]}>{verdictLabel[loss.verdict]}</Status> : null}
            </span>
          </Fact>
        ) : (
          <Fact label="Loss">
            <span className="text-ink-2">No piece came back</span>
          </Fact>
        )}
      </dl>
      {lot.stones ? (
        // Stone-set work: the pieces weigh more than their gold. Net gold is what counts.
        <dl className={factRow}>
            <Fact label="Gross back">
              <Grams value={lot.stones.gross} />
            </Fact>
            <Fact label="Stones">
              <Grams value={lot.stones.stones} />
            </Fact>
            <Fact label="Net gold" strong>
              <Grams value={lot.stones.net} />
            </Fact>
        </dl>
      ) : null}
      {lot.fine ? (
        <dl className={factRow}>
            <Fact label={`Pure ${lot.metal === "silver" ? "silver" : "gold"} given`}>
              <Grams value={lot.fine.issued} />
            </Fact>
            <Fact label="Pure back">
              <Grams value={lot.fine.returned} />
            </Fact>
            <Fact label="Pure still out" strong>
              <Grams value={lot.fine.out} />
            </Fact>
        </dl>
      ) : null}
    </section>
  );
}

const factRow = "mt-5 grid grid-cols-2 gap-x-6 gap-y-4 text-[15px] sm:grid-cols-3";

function Fact({ label, strong = false, children }: { label: string; strong?: boolean; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className={strong ? "mt-0.5 font-semibold" : "mt-0.5"}>{children}</dd>
    </div>
  );
}

/** One line for the touch check: what was given, what came back, and whether it is inside the agreed tolerance. */
function TouchCheckLine({ check }: { check: NonNullable<LotDetail["touchCheck"]> }) {
  const short = check.verdict === "below_tolerance";
  return (
    <section aria-label="Touch check" className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-surface p-5 sm:px-8">
      <p className="text-[15px]">
        <span className="text-ink-2">Touch given</span> <span className="num font-semibold">{check.issued}</span>
        <span className="text-ink-2">, back</span> <span className="num font-semibold">{check.returned}</span>
        <span className="text-ink-2">. Agreed gap {check.tolerance}.</span>
      </p>
      <Status tone={short ? "bad" : "good"}>{short ? "Touch short" : "Touch within terms"}</Status>
      {short ? (
        <p className="w-full text-sm text-ink-2">Ask for a second test. If you still differ, send a sample for melt and fire assay at the centre you both named.</p>
      ) : null}
    </section>
  );
}

const itemTypeLabel = { plain: "Plain", stone_set: "Stone-set", kundan: "Kundan", enamel: "Enamel" } as const;

function WeighingRow({ w }: { w: Weighing }) {
  const findings = w.check?.findings ?? w.findings ?? [];
  const confirmations = w.confirmations ?? [];
  return (
    <li>
      <details className="group rounded-[14px] transition-colors open:bg-surface-2/60 hover:bg-surface-2">
        <summary className="flex min-h-16 items-center gap-4 px-3 py-3">
          <ScalePhoto src={w.photoUrl} alt={`Scale photo, ${w.weight ?? "not read"}`} className="size-14 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-lg font-semibold">
              <Grams value={w.weight} empty="No agreed weight" />
            </p>
            <p className="text-sm text-ink-2">
              {directionLabel[w.direction]} · {kindLabel[w.kind]}
              {w.touch?.measured ? ` · touch ${w.touch.value}` : ""}
              {w.stones && w.direction === "return" && w.net ? ` · net ${w.net} g` : ""} · {formatDateTime(w.createdAt)}
            </p>
          </div>
          <Status tone={statusTone[w.status]} className="hidden sm:inline-flex">
            {weighingStatusLabel[w.status]}
          </Status>
          <span aria-hidden className={`size-2 shrink-0 rounded-full sm:hidden ${dotClass[statusTone[w.status]]}`} />
          <ChevronDown aria-hidden className="size-4 shrink-0 text-ink-2 transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-2 px-3 pb-4 text-sm text-ink-2 sm:pl-[88px]">
          <WeighingFacts w={w} labels={ownerFactLabels} showLotTouch />
          <p className="sm:hidden">
            <Status tone={statusTone[w.status]}>{weighingStatusLabel[w.status]}</Status>
          </p>
          <p>
            Phone read <span className="num text-ink">{w.phoneReading ?? "nothing"}</span>, cloud read{" "}
            <span className="num text-ink">{w.cloudReading ?? "nothing"}</span>
            {w.cloud?.simulated ? <Simulated className="ml-2" /> : null}
          </p>
          {findings.map((f) => (
            <p key={f.code} className={f.severity === "block" ? "text-bad" : "text-watch"}>
              {f.message}
            </p>
          ))}
          {confirmations.length > 0 ? (
            <p>
              {confirmations
                .map((c) => `${c.decision === "ok" ? "OK" : "Problem"} from ${c.name ?? (c.side === "giver" ? "the workshop" : "the karigar")} on ${viaLabel[c.via] ?? c.via}`)
                .join(". ")}
              .
            </p>
          ) : null}
          <a href={w.photoUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-medium text-gold-deep hover:underline hover:underline-offset-4">
            Open the photo
          </a>
        </div>
      </details>
    </li>
  );
}

const dotClass = { good: "bg-good", watch: "bg-watch", bad: "bg-bad", quiet: "bg-ink-3" } as const;
