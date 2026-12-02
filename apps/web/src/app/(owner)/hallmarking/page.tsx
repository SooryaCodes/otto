import { Camera, ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import { markHallmarkBack, recordHallmarkTrip } from "@/app/actions";
import { ApiProblem } from "@/components/otto/api-problem";
import { Status } from "@/components/otto/status";
import type { CentreTurnaround, HallmarkCentres, HallmarkTrip, Lot } from "@/lib/api";
import { formatDateTime, formatTurnaround } from "@/lib/format";
import { load } from "@/lib/load";
import { orLogin, ownerApi } from "@/lib/session";

export const metadata: Metadata = { title: "Hallmarking" };

const ERRORS: Record<string, string> = {
  BAD_DATA: "Name the centre, and give the lot or the number of pieces.",
  IN_THE_FUTURE: "That time is in the future.",
  BACK_BEFORE_SENT: "It cannot come back before it was sent.",
  ALREADY_BACK: "That trip is already marked as back.",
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

      <RecordTrip centres={centres.centres} lots={openLots} lotId={lotParam} />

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
        <p className="truncate font-medium">{c.centre}</p>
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

function Receipt({ t }: { t: HallmarkTrip }) {
  return t.receiptPhotoUrl ? (
    <a href={t.receiptPhotoUrl} target="_blank" rel="noreferrer" className="shrink-0" aria-label="Open the receipt photo">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={t.receiptPhotoUrl} alt="Receipt photo" className="size-14 rounded-[14px] bg-surface-2 object-cover" />
    </a>
  ) : (
    <span aria-hidden className="flex size-14 shrink-0 items-center justify-center rounded-[14px] bg-surface-2 text-ink-3">
      <Camera className="size-5" />
    </span>
  );
}

function what(t: HallmarkTrip): string {
  const lot = t.lot ? `${t.lot.ref} ${t.lot.item}` : null;
  const pieces = t.pieces ? `${t.pieces} pieces` : null;
  return [lot, pieces].filter(Boolean).join(" · ");
}

function TripRow({ t }: { t: HallmarkTrip }) {
  return (
    <li className="flex min-h-16 items-center gap-4 rounded-[14px] px-3 py-3">
      <Receipt t={t} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{t.centre}</p>
        <p className="text-sm text-ink-2">
          {what(t)} · sent {formatDateTime(t.sentAt)}
        </p>
      </div>
      <p className="num shrink-0 font-semibold">{formatTurnaround(t.turnaroundMinutes)}</p>
    </li>
  );
}

const field = "mt-1.5 h-12 w-full rounded-[14px] bg-surface-2 px-4 text-base placeholder:text-ink-3";

function OutTrip({ t }: { t: HallmarkTrip }) {
  return (
    <li className="rounded-[20px] bg-surface p-5">
      <div className="flex items-center gap-4">
        <Receipt t={t} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{t.centre}</p>
          <p className="text-sm text-ink-2">
            {what(t)} · sent {formatDateTime(t.sentAt)}
          </p>
        </div>
        <Status tone="watch">At the centre</Status>
      </div>
      <details className="group mt-3">
        <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 font-medium text-gold-deep hover:underline hover:underline-offset-4">
          Back from hallmarking
          <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
        </summary>
        <form action={markHallmarkBack.bind(null, t.id)} className="mt-3 grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="back" value="/hallmarking" />
          <label className="block">
            <span className="text-sm text-ink-2">Came back (leave empty for now)</span>
            <input type="datetime-local" name="receivedAt" className={field} />
          </label>
          <label className="block">
            <span className="text-sm text-ink-2">Photo of the centre&apos;s receipt</span>
            <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" capture="environment" className="mt-1.5 block h-12 w-full rounded-[14px] bg-surface-2 pr-3 text-sm text-ink-2 file:mr-3 file:h-12 file:rounded-[14px] file:border-0 file:bg-surface-3 file:px-4 file:font-medium file:text-ink" />
          </label>
          <button className="h-12 rounded-full bg-ink px-6 font-semibold text-ground sm:col-span-2 sm:justify-self-start">Mark as back</button>
        </form>
      </details>
    </li>
  );
}

function RecordTrip({ centres, lots, lotId }: { centres: CentreTurnaround[]; lots: Lot[]; lotId: string }) {
  return (
    <details id="record" open={!!lotId} className="group rounded-[20px] bg-surface">
      <summary className="flex min-h-16 cursor-pointer items-center justify-between gap-3 rounded-[20px] px-5 hover:bg-surface-2 sm:px-6">
        <span className="text-lg font-semibold">Record a trip</span>
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-gold-deep">
          <span className="group-open:hidden">Open</span>
          <span className="hidden group-open:inline">Close</span>
          <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <form action={recordHallmarkTrip} className="grid gap-4 px-5 pb-6 sm:grid-cols-2 sm:px-6">
        <input type="hidden" name="back" value="/hallmarking" />
        <label className="block">
          <span className="text-sm text-ink-2">Centre</span>
          <input name="centre" required minLength={2} maxLength={120} list="centre-names" autoComplete="off" placeholder="Hallmarking centre" className={field} />
          <datalist id="centre-names">
            {centres.map((c) => (
              <option key={c.centre} value={c.centre} />
            ))}
          </datalist>
        </label>
        <label className="block">
          <span className="text-sm text-ink-2">Lot</span>
          <select name="lotId" defaultValue={lotId} className={field}>
            <option value="">Pieces only, no lot</option>
            {lots.map((l) => (
              <option key={l.id} value={l.id}>
                {l.ref} · {l.item} · {l.karigar.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm text-ink-2">Pieces</span>
          <input name="pieces" type="number" inputMode="numeric" min={1} max={10000} placeholder="If not the whole lot" className={field} />
        </label>
        <label className="block">
          <span className="text-sm text-ink-2">Sent (leave empty for now)</span>
          <input type="datetime-local" name="sentAt" className={field} />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-sm text-ink-2">Photo of the centre&apos;s receipt</span>
          <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" capture="environment" className="mt-1.5 block h-12 w-full rounded-[14px] bg-surface-2 pr-3 text-sm text-ink-2 file:mr-3 file:h-12 file:rounded-[14px] file:border-0 file:bg-surface-3 file:px-4 file:font-medium file:text-ink" />
        </label>
        <button className="h-12 rounded-full bg-ink px-6 font-semibold text-ground sm:justify-self-start">Record trip</button>
      </form>
    </details>
  );
}
