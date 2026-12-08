import { Camera, ChevronDown, FileDown } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { markHallmarkBack, recordHallmarkTrip } from "@/app/actions";
import { HUID_ERRORS } from "@/components/otto/lot-papers";
import { Status } from "@/components/otto/status";
import type { CentreTurnaround, HallmarkTrip, Lot } from "@/lib/api";
import { formatDateTime, formatTurnaround } from "@/lib/format";

/**
 * One hallmarking trip record, shared by the lot page and the Hallmarking page: where it went, when it
 * left and came back (the Planner's turnaround), the grams sent and back (the Trade Circular record),
 * and the receipt photo. One form records it, with Kerala's e-way warning before it is saved.
 */

type Sp = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const field = "mt-1.5 h-12 w-full rounded-[14px] bg-surface-2 px-4 text-base placeholder:text-ink-hint";
const fileField =
  "mt-1.5 block h-12 w-full rounded-[14px] bg-surface-2 pr-3 text-sm text-ink-2 file:mr-3 file:h-12 file:rounded-[14px] file:border-0 file:bg-surface-3 file:px-4 file:font-medium file:text-ink";

export function Receipt({ t }: { t: HallmarkTrip }) {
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

/** "61.800 g sent · 61.795 g back, the centre kept 0.005 g", or nothing for a trip without grams. */
export async function tripGrams(t: HallmarkTrip): Promise<string | null> {
  if (!t.sent) return null;
  const tr = await getTranslations("papers.tripForm");
  const parts = [tr("sentLine", { weight: t.sent })];
  if (t.back) parts.push(tr("backLine", { weight: t.back, kept: t.kept ?? "0.000" }));
  return parts.join(" · ");
}

/** The form that records a trip. A trip at Kerala's e-way limit comes back here first with the warning. */
export async function HallmarkTripForm({ lots, lotId, fixedLot, centres, back, sp }: { lots: Lot[]; lotId?: string; fixedLot?: boolean; centres: CentreTurnaround[]; back: string; sp: Sp }) {
  const t = await getTranslations("papers");
  const check = one(sp.ewayCheck);
  const value = (k: string) => one(sp[k]);
  const chosenLot = value("lotId") || lotId || "";
  const sheet = `/papers/download?${new URLSearchParams({ kind: "eway", format: "pdf", purpose: "hallmarking", lotId: chosenLot, weight: value("weight") }).toString()}`;
  return (
    <form action={recordHallmarkTrip} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="back" value={back} />
      {check ? (
        <div className="rounded-[14px] bg-surface-2 p-5 sm:col-span-2">
          <Status tone={check === "required" ? "bad" : "watch"}>{t(`eway.level.${check as "required"}`)}</Status>
          <p className="figure mt-3">{value("ewayTotal")}</p>
          <p className="mt-2 text-sm text-ink-2">{t("eway.partANote")}</p>
          <a className="mt-3 inline-flex h-11 items-center gap-2 rounded-full bg-surface px-4 text-sm font-medium hover:bg-surface-3" href={sheet}>
            <FileDown className="size-4" aria-hidden /> {t("eway.sheet")}
          </a>
          <p className="mt-3 text-sm text-ink-2">{t("tripForm.photoAgain")}</p>
          <input type="hidden" name="confirm" value="1" />
        </div>
      ) : null}
      <label className="block">
        <span className="text-sm text-ink-2">{t("tripForm.centre")}</span>
        <input name="centre" required minLength={2} maxLength={120} list="centre-names" autoComplete="off" placeholder={t("tripForm.centrePlaceholder")} defaultValue={value("centre")} className={field} />
        <datalist id="centre-names">
          {centres.map((c) => (
            <option key={c.centre} value={c.centre} />
          ))}
        </datalist>
      </label>
      {fixedLot ? (
        <input type="hidden" name="lotId" value={lotId} />
      ) : (
        <label className="block">
          <span className="text-sm text-ink-2">{t("tripForm.lot")}</span>
          <select name="lotId" defaultValue={chosenLot} className={field}>
            <option value="">{t("tripForm.noLot")}</option>
            {lots.map((l) => (
              <option key={l.id} value={l.id}>
                {l.ref} · {l.item} · {l.karigar.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="block">
        <span className="text-sm text-ink-2">{t("tripForm.pieces")}</span>
        <input name="pieces" type="number" inputMode="numeric" min={1} max={10000} placeholder={t("tripForm.piecesPlaceholder")} defaultValue={value("pieces")} className={field} />
      </label>
      <label className="block">
        <span className="text-sm text-ink-2">{t("tripForm.weight")}</span>
        <input name="weight" inputMode="decimal" pattern="\d{1,5}\.\d{3}" placeholder="57.300" defaultValue={value("weight")} className={field} />
      </label>
      {fixedLot ? null : (
        <label className="block">
          <span className="text-sm text-ink-2">{t("tripForm.purity")}</span>
          <select name="purity" defaultValue={value("purity")} className={field}>
            <option value="">{t("tripForm.fromLot")}</option>
            <option value="gold:916">22K 916</option>
            <option value="gold:750">18K 750</option>
            <option value="silver:925">Silver 925</option>
          </select>
        </label>
      )}
      <label className="block">
        <span className="text-sm text-ink-2">{t("tripForm.sentAt")}</span>
        <input type="datetime-local" name="sentAt" defaultValue={value("sentAt")} className={field} />
      </label>
      <label className="block sm:col-span-2">
        <span className="text-sm text-ink-2">{t("tripForm.photo")}</span>
        <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" capture="environment" className={fileField} />
      </label>
      <p className="text-sm text-ink-2 sm:col-span-2">{t("tripForm.weightHint")}</p>
      <button className="h-12 rounded-full bg-ink px-6 font-semibold text-ground sm:justify-self-start">{check ? t("eway.saveAnyway") : t("tripForm.save")}</button>
    </form>
  );
}

/** Marking a trip back: when, the weight back (needed when it went with a weight) and the receipt photo. */
export async function HallmarkBackForm({ trip, back }: { trip: HallmarkTrip; back: string }) {
  const t = await getTranslations("papers.tripForm");
  return (
    <details className="group mt-3">
      <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 font-medium text-gold-deep hover:underline hover:underline-offset-4">
        {t("back")}
        <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
      </summary>
      <form action={markHallmarkBack.bind(null, trip.id)} className="mt-3 grid gap-4 sm:grid-cols-2">
        <input type="hidden" name="back" value={back} />
        {trip.sent ? (
          <label className="block">
            <span className="text-sm text-ink-2">{t("weightBack")}</span>
            <input name="weight" inputMode="decimal" pattern="\d{1,5}\.\d{3}" required defaultValue={trip.sent} className={field} />
          </label>
        ) : null}
        <label className="block">
          <span className="text-sm text-ink-2">{t("receivedAt")}</span>
          <input type="datetime-local" name="receivedAt" className={field} />
        </label>
        <label className="block">
          <span className="text-sm text-ink-2">{t("photo")}</span>
          <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" capture="environment" className={fileField} />
        </label>
        <button className="h-12 rounded-full bg-ink px-6 font-semibold text-ground sm:col-span-2 sm:justify-self-start">{t("markBack")}</button>
      </form>
    </details>
  );
}

/** The lot's one hallmarking card: its trips with times and grams, and the form to record the next one. */
export async function LotHallmarking({ lot, trips, sp }: { lot: Lot; trips: HallmarkTrip[]; sp: Sp }) {
  const t = await getTranslations("papers");
  const path = `/lots/${encodeURIComponent(lot.id)}`;
  const error = HUID_ERRORS.includes(one(sp.error)) ? "" : one(sp.error);
  const errorText = error ? (t.has(`errors.${error}`) ? t(`errors.${error}`) : t("errors.generic")) : null;
  const rows = await Promise.all(trips.map(async (trip) => ({ trip, grams: await tripGrams(trip) })));
  const back = lot.returned && lot.returned !== "0.000" ? lot.returned : "";
  return (
    <section id="hallmarking" aria-labelledby="hallmarking-title" className="rounded-[20px] bg-surface p-5 sm:p-6">
      <h2 id="hallmarking-title" className="text-lg font-semibold">
        {t("trip.title")}
      </h2>
      {errorText ? <p className="mt-3 text-bad">{errorText}</p> : null}
      {rows.length === 0 ? <p className="mt-2 text-ink-2">{t("tripForm.none")}</p> : null}
      <ul className="mt-3 space-y-1">
        {rows.map(({ trip, grams }) => (
          <li key={trip.id} className="rounded-[14px] px-3 py-3 hover:bg-surface-2">
            <div className="flex min-h-14 items-center gap-4">
              <Receipt t={trip} />
              <div className="min-w-0 flex-1">
                <p className="font-medium sm:truncate">{trip.centre}</p>
                <p className="text-sm text-ink-2">
                  {formatDateTime(trip.sentAt)}
                  {grams ? ` · ${grams}` : ""}
                </p>
              </div>
              {trip.receivedAt ? <p className="num shrink-0 font-semibold">{formatTurnaround(trip.turnaroundMinutes)}</p> : <Status tone="watch">{t("trip.atCentre")}</Status>}
            </div>
            {trip.receivedAt ? null : <HallmarkBackForm trip={trip} back={`${path}#hallmarking`} />}
          </li>
        ))}
      </ul>
      <details className="group mt-4" open={!!one(sp.ewayCheck)}>
        <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 font-medium text-gold-deep hover:underline hover:underline-offset-4">
          {t("trip.send")}
          <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-3">
          <HallmarkTripForm lots={[]} lotId={lot.id} fixedLot centres={[]} back={`${path}#hallmarking`} sp={{ weight: back, ...sp }} />
        </div>
      </details>
    </section>
  );
}
