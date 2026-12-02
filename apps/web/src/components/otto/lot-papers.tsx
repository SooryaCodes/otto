import { ChevronDown, FileDown } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { addHuids, sendTrip, tripBack } from "@/app/papers-actions";
import { Grams } from "@/components/otto/grams";
import { Status } from "@/components/otto/status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { LotDetail } from "@/lib/api";
import { type EwayLevel, type HuidStatus, getPapersApi } from "@/lib/api/papers-api";
import { formatDate } from "@/lib/format";
import type { Tone } from "@/lib/labels";
import { load } from "@/lib/load";
import { getSessionToken } from "@/lib/session";

type Sp = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const huidTone: Record<HuidStatus, Tone> = { in_stock: "good", sold: "quiet", melted: "quiet", returned: "watch" };
const levelTone: Record<EwayLevel, Tone> = { below: "good", near: "watch", required: "bad", no_rate: "watch", not_kerala: "quiet" };
const field = "block space-y-1.5 text-sm text-ink-2";
const fileLink = "inline-flex h-10 items-center gap-2 rounded-full bg-surface-2 px-4 text-sm font-medium text-ink hover:bg-surface-3";

/**
 * The lot's hallmarking trips and HUIDs, with the e-way warning before a big trip is saved.
 * Loads on its own so the lot page still shows if the papers endpoints are down.
 */
export async function LotPapers({ lot, sp }: { lot: LotDetail; sp: Sp }) {
  const t = await getTranslations("papers");
  const papers = getPapersApi(await getSessionToken());
  const res = await load(() => Promise.all([papers.listHuids({ lotId: lot.id }), papers.listTrips()]));
  if (!res.ok) return null;
  const [huids, allTrips] = res.data;
  const trips = allTrips.filter((x) => x.lotId === lot.id);
  const error = one(sp.error);
  const check = one(sp.tripCheck) as EwayLevel | "";
  const errorText = t.has(`errors.${error}`) ? t(`errors.${error}`) : t("errors.generic");
  const sheet = `/papers/download?${new URLSearchParams({ kind: "eway", format: "pdf", purpose: "hallmarking", lotId: lot.id, weight: one(sp.w) }).toString()}`;
  const defaultWeight = lot.returned && lot.returned !== "0.000" ? lot.returned : "";

  return (
    <section id="hallmarking" aria-labelledby="hallmarking-title" className="rounded-[20px] bg-surface p-5 sm:p-6">
      <h2 id="hallmarking-title" className="text-lg font-semibold">
        {t("trip.title")}
      </h2>
      {error ? <p className="mt-3 text-bad">{errorText}</p> : null}
      {one(sp.saved) ? <p className="mt-3 text-good">{t("saved")}</p> : null}

      {trips.length ? (
        <ul className="mt-4 space-y-1">
          {trips.map((trip) => (
            <li key={trip.id} className="rounded-[14px] bg-surface-2/60 px-4 py-4">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                <div className="min-w-0">
                  <p className="font-semibold">{trip.centre}</p>
                  <p className="text-sm text-ink-2">
                    {t("trip.sent", { weight: trip.sent, date: formatDate(trip.sentOn) })}
                    {trip.back ? ` · ${t("trip.backDone", { weight: trip.back, kept: trip.kept ?? "0.000" })}` : ""}
                  </p>
                </div>
                {trip.status === "sent" ? <Status tone="watch">{t("trip.atCentre")}</Status> : <Status tone="good">{t("trip.back")}</Status>}
              </div>
              {trip.status === "sent" ? (
                <form action={tripBack.bind(null, trip.id, lot.id)} className="mt-4 grid gap-3 sm:grid-cols-[180px_auto] sm:items-end sm:justify-start">
                  <label className={field}>
                    <span>{t("trip.backWeight")}</span>
                    <Input name="weight" inputMode="decimal" pattern="\d{1,5}\.\d{3}" required className="num bg-surface" defaultValue={trip.sent} />
                  </label>
                  <Button type="submit" variant="secondary" className="bg-surface hover:bg-surface-3">
                    {t("trip.back")}
                  </Button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {check ? (
        <div className="mt-5 rounded-[14px] bg-surface-2 p-5">
          <Status tone={levelTone[check]}>{t(`eway.level.${check}`)}</Status>
          <p className="mt-2 text-sm text-ink-2">{t("eway.partANote")}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <a className={fileLink} href={sheet}>
              <FileDown className="size-4" aria-hidden /> {t("eway.sheet")}
            </a>
            <form action={sendTrip.bind(null, lot.id)}>
              <input type="hidden" name="confirm" value="1" />
              <input type="hidden" name="centre" value={one(sp.c)} />
              <input type="hidden" name="pieces" value={one(sp.p)} />
              <input type="hidden" name="weight" value={one(sp.w)} />
              <Button type="submit">{t("eway.saveAnyway")}</Button>
            </form>
          </div>
        </div>
      ) : null}

      <form action={sendTrip.bind(null, lot.id)} className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_110px_150px_auto] sm:items-end">
        <label className={field}>
          <span>{t("huid.centre")}</span>
          <Input name="centre" required minLength={2} />
        </label>
        <label className={field}>
          <span>{t("trip.pieces")}</span>
          <Input name="pieces" type="number" min={1} defaultValue={1} required />
        </label>
        <label className={field}>
          <span>{t("eway.weight")}</span>
          <Input name="weight" inputMode="decimal" pattern="\d{1,5}\.\d{3}" required defaultValue={defaultWeight} className="num" />
        </label>
        <Button type="submit" variant="secondary">
          {t("trip.send")}
        </Button>
      </form>

      <div id="huids" className="mt-8">
        <h3 className="font-semibold">{t("huid.title")}</h3>
        <p className="text-sm text-ink-2">{t("huid.subtitle")}</p>
        {huids.length ? (
          <ul className="mt-3 space-y-1">
            {huids.map((h) => (
              <li key={h.id} className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 rounded-[14px] px-3 py-2 hover:bg-surface-2">
                <p className="num min-w-24 text-lg font-semibold tracking-wide">{h.huid}</p>
                <p className="min-w-0 flex-1 text-sm text-ink-2">
                  {h.article} · {h.purity}
                  {h.receiptUrl ? (
                    <>
                      {" · "}
                      <a href={h.receiptUrl} target="_blank" rel="noreferrer" className="font-medium text-gold-deep hover:underline">
                        {t("huid.receipt")}
                      </a>
                    </>
                  ) : null}
                </p>
                <span>{h.weight ? <Grams value={h.weight} /> : null}</span>
                <Status tone={huidTone[h.status]}>{t(`huid.status.${h.status}`)}</Status>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-ink-2">{t("huid.none")}</p>
        )}
        <details className="group mt-4">
          <summary className="inline-flex min-h-11 items-center gap-1.5 font-medium text-gold-deep hover:underline hover:underline-offset-4">
            {t("huid.add")}
            <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
          </summary>
          <form action={addHuids.bind(null, lot.id)} className="mt-3 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={field}>
                <span>{t("huid.receiptPhoto")}</span>
                <input
                  type="file"
                  name="photo"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  required
                  className="block h-12 w-full rounded-[14px] bg-surface-2 pr-3 text-sm text-ink-2 file:mr-3 file:h-12 file:rounded-[14px] file:border-0 file:bg-surface-3 file:px-4 file:font-medium file:text-ink"
                />
              </label>
              <label className={field}>
                <span>{t("huid.centre")}</span>
                <Input name="centre" />
              </label>
            </div>
            <label className={field}>
              <span>{t("huid.lines")}</span>
              <textarea name="lines" rows={4} required placeholder={t("huid.linesPlaceholder")} className="num w-full rounded-[14px] bg-surface-2 p-4 text-base text-ink placeholder:text-ink-3" />
            </label>
            <Button type="submit">{t("huid.save")}</Button>
          </form>
        </details>
      </div>
    </section>
  );
}

/** The lot's evidence as a PDF: the hash report, the record and Part A of the certificate. A button in the evidence card. */
export async function EvidencePdfLink({ lotId, className }: { lotId: string; className?: string }) {
  const t = await getTranslations("papers");
  return (
    <a href={`/papers/download?kind=lot-evidence-pdf&id=${encodeURIComponent(lotId)}`} download title={t("evidencePdfWhy")} className={className}>
      <FileDown className="size-4 shrink-0" aria-hidden />
      {t("evidencePdf")}
    </a>
  );
}
