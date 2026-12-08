import { ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import { ApiProblem } from "@/components/otto/api-problem";
import { HallmarkBackForm, HallmarkTripForm, Receipt, tripGrams } from "@/components/otto/hallmark-trip";
import { Status } from "@/components/otto/status";
import type { CentreTurnaround, HallmarkCentres, HallmarkTrip, Lot } from "@/lib/api";
import { formatDateTime, formatTurnaround } from "@/lib/format";
import { load } from "@/lib/load";
import { orLogin, ownerApi } from "@/lib/session";

export const metadata: Metadata = { title: "Hallmarking" };

const ERRORS: Record<string, string> = {
  BAD_DATA: "Name the centre, and give the lot or the number of pieces. Loose pieces with a weight need a purity.",
  IN_THE_FUTURE: "That time is in the future.",
  BACK_BEFORE_SENT: "It cannot come back before it was sent.",
  ALREADY_BACK: "That trip is already marked as back.",
  WEIGHT_BACK_NEEDED: "Weigh what came back from the centre.",
  BACK_EXCEEDS_SENT: "More came back than was sent. Weigh again.",
  PHOTO_TOO_BIG: "The photo is larger than 8 MB.",
  PHOTO_TYPE: "Send a JPEG, PNG or WebP photo.",
};

/**
 * Hallmarking trips and each centre's real turnaround. The biggest thing is what the Planner now allows
 * for hallmarking, and where that number comes from.
 */
export default async function HallmarkingPage({ searchParams }: PageProps<"/hallmarking">) {
  const sp = await searchParams;
  const lotParam = typeof sp.lot === "string" ? sp.lot : "";
  const error = typeof sp.error === "string" ? sp.error : null;
  const api = await ownerApi("/hallmarking");
  const res = await load(() => orLogin("/hallmarking", () => Promise.all([api.hallmarkCentres(), api.listHallmarkTrips(), api.listLots({ status: "open" })])));
  if (!res.ok) return <ApiProblem error={res.error} title="Hallmarking could not load" />;
  const [centres, trips, openLots] = res.data;
  const atCentre = trips.filter((t) => !t.receivedAt);
  const back = trips.filter((t) => t.receivedAt).slice(0, 12);

  return (
    <div className="space-y-10">
      <header>
        <h1 className="title">Hallmarking</h1>
        <p className="mt-2 text-ink-2">Real times, measured from each centre&apos;s receipts.</p>
      </header>

      {error ? <p className="rounded-[14px] bg-bad/10 p-4 text-bad">{ERRORS[error] ?? "That did not save. Try again."}</p> : null}

      <PlannerAllowance centres={centres} />

      {centres.centres.length > 0 ? (
        <section aria-labelledby="centres" className="space-y-4">
          <h2 id="centres" className="text-lg font-semibold">
            Centres
          </h2>
          <ul className="rounded-[20px] bg-surface p-2 sm:p-3">
            {centres.centres.map((c) => (
              <CentreRow key={c.centre} c={c} minTrips={centres.minTrips} />
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="out" className="space-y-4">
        <h2 id="out" className="text-lg font-semibold">
          At the centre now
        </h2>
        {atCentre.length === 0 ? (
          <p className="rounded-[20px] bg-surface p-6 text-ink-2">Nothing is at a centre.</p>
        ) : (
          <ul className="space-y-3">
            {atCentre.map((t) => (
              <OutTrip key={t.id} t={t} />
            ))}
          </ul>
        )}
      </section>

      <RecordTrip centres={centres.centres} lots={openLots} lotId={lotParam} sp={sp} />

      {back.length > 0 ? (
        <section aria-labelledby="recent" className="space-y-4">
          <h2 id="recent" className="text-lg font-semibold">
            Recent trips
          </h2>
          <ul className="rounded-[20px] bg-surface p-2 sm:p-3">
            {back.map((t) => (
              <TripRow key={t.id} t={t} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function PlannerAllowance({ centres }: { centres: HallmarkCentres }) {
  const p = centres.planner;
  return (
    <section aria-label="What the Planner allows" className="rounded-[20px] bg-surface p-5 sm:p-8">
      <p className="text-ink-2">The Planner allows</p>
      <p className="figure mt-3">
        {p.days}
        <span className="ml-2 text-2xl text-ink-2">{p.days === 1 ? "day" : "days"}</span>
      </p>
      <p className="mt-3 text-[15px] text-ink-2">
        {p.source === "measured"
          ? `Measured at ${p.centre}: the middle of its last ${p.trips} trips, ${formatTurnaround(p.medianMinutes)}.`
          : `The fixed ${centres.fallbackDays} days, until a centre has ${centres.minTrips} trips back.`}
      </p>
    </section>
  );
}

function CentreRow({ c, minTrips }: { c: CentreTurnaround; minTrips: number }) {
  return (
    <li className="flex min-h-16 items-center gap-4 rounded-[14px] px-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="font-medium sm:truncate">{c.centre}</p>
        <p className="text-sm text-ink-2">
          {c.trips === 0
            ? "No trip back yet"
            : c.measured
              ? `${formatTurnaround(c.medianMinutes)} over ${c.trips} trips`
              : `${formatTurnaround(c.medianMinutes)} over ${c.trips} ${c.trips === 1 ? "trip" : "trips"}. Needs ${minTrips} to count.`}
          {c.atCentre ? ` · ${c.atCentre} at the centre` : ""}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="num text-lg font-semibold">{c.days == null ? "" : `${c.days} ${c.days === 1 ? "day" : "days"}`}</p>
        {c.usedByPlanner && c.measured ? <Status tone="good">Planner</Status> : null}
      </div>
    </li>
  );
}

async function what(t: HallmarkTrip): Promise<string> {
  const lot = t.lot ? `${t.lot.ref} ${t.lot.item}` : null;
  const pieces = t.pieces ? `${t.pieces} pieces` : null;
  return [lot, pieces, await tripGrams(t)].filter(Boolean).join(" · ");
}

async function TripRow({ t }: { t: HallmarkTrip }) {
  return (
    <li className="flex min-h-16 items-center gap-4 rounded-[14px] px-3 py-3">
      <Receipt t={t} />
      <div className="min-w-0 flex-1">
        <p className="font-medium sm:truncate">{t.centre}</p>
        <p className="text-sm text-ink-2">
          {await what(t)} · sent {formatDateTime(t.sentAt)}
        </p>
      </div>
      <p className="num shrink-0 font-semibold">{formatTurnaround(t.turnaroundMinutes)}</p>
    </li>
  );
}


async function OutTrip({ t }: { t: HallmarkTrip }) {
  return (
    <li className="rounded-[20px] bg-surface p-5">
      <div className="flex items-center gap-4">
        <Receipt t={t} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{t.centre}</p>
          <p className="text-sm text-ink-2">
            {await what(t)} · sent {formatDateTime(t.sentAt)}
          </p>
        </div>
        <Status tone="watch">At the centre</Status>
      </div>
      <HallmarkBackForm trip={t} back="/hallmarking" />
    </li>
  );
}

function RecordTrip({ centres, lots, lotId, sp }: { centres: CentreTurnaround[]; lots: Lot[]; lotId: string; sp: Record<string, string | string[] | undefined> }) {
  return (
    <details id="record" open={!!lotId || !!sp.ewayCheck} className="group rounded-[20px] bg-surface">
      <summary className="flex min-h-16 cursor-pointer items-center justify-between gap-3 rounded-[20px] px-5 hover:bg-surface-2 sm:px-6">
        <span className="text-lg font-semibold">Record a trip</span>
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-gold-deep">
          <span className="group-open:hidden">Open</span>
          <span className="hidden group-open:inline">Close</span>
          <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <div className="px-5 pb-6 sm:px-6">
        <HallmarkTripForm lots={lots} lotId={lotId} centres={centres} back="/hallmarking" sp={sp} />
      </div>
    </details>
  );
}
