import { FileDown } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { addHuids } from "@/app/papers-actions";
import { Grams } from "@/components/otto/grams";
import { Status } from "@/components/otto/status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { LotDetail } from "@/lib/api";
import { type HuidStatus, getPapersApi } from "@/lib/api/papers-api";
import type { Tone } from "@/lib/labels";
import { load } from "@/lib/load";
import { getSessionToken } from "@/lib/session";

type Sp = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const huidTone: Record<HuidStatus, Tone> = { in_stock: "good", sold: "quiet", melted: "quiet", returned: "watch" };
const field = "block space-y-2 text-sm font-medium";
export const HUID_ERRORS = ["BAD_HUID", "HUID_TAKEN", "PHOTO_MISSING", "PHOTO_TYPE", "PHOTO_TOO_BIG"];

/**
 * The lot's HUIDs, from the hallmarking centre's receipt. Trips are in the one hallmarking card
 * (hallmark-trip.tsx). Loads on its own so the lot page still shows if the papers endpoints are down.
 */
export async function LotPapers({ lot, sp }: { lot: LotDetail; sp: Sp }) {
  const t = await getTranslations("papers");
  const papers = getPapersApi(await getSessionToken());
  const res = await load(() => papers.listHuids({ lotId: lot.id }));
  if (!res.ok) return null;
  const huids = res.data;
  // Only the HUID form's own errors here; the hallmarking card shows the rest.
  const error = HUID_ERRORS.includes(one(sp.error)) ? one(sp.error) : "";
  const errorText = t.has(`errors.${error}`) ? t(`errors.${error}`) : t("errors.generic");

  return (
    <section id="huids" aria-labelledby="huids-title" className="rounded-[20px] bg-surface p-5 sm:p-6">
      {error ? <p className="mb-3 text-bad">{errorText}</p> : null}
      {one(sp.saved) === "huids" ? <p className="mb-3 text-good">{t("saved")}</p> : null}
      <div>
        <h2 id="huids-title" className="text-lg font-semibold">
          {t("huid.title")}
        </h2>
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
        <form action={addHuids.bind(null, lot.id)} className="mt-5 space-y-4 rounded-[14px] bg-surface-2 p-5">
          <p className="font-semibold">{t("huid.add")}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={field}>
              <span>{t("huid.receiptPhoto")}</span>
              <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" capture="environment" required className="block w-full text-sm" />
            </label>
            <label className={field}>
              <span>{t("huid.centre")}</span>
              <Input name="centre" className="bg-surface" />
            </label>
          </div>
          <label className={field}>
            <span>{t("huid.lines")}</span>
            <textarea name="lines" rows={4} required placeholder={t("huid.linesPlaceholder")} className="num w-full rounded-[14px] bg-surface p-4 text-base" />
          </label>
          <Button type="submit">{t("huid.save")}</Button>
        </form>
      </div>
    </section>
  );
}

/** The lot's evidence as a PDF: the hash report, the record and Part A of the certificate. */
export async function EvidencePdfLink({ lotId }: { lotId: string }) {
  const t = await getTranslations("papers");
  return (
    <a
      href={`/papers/download?kind=lot-evidence-pdf&id=${encodeURIComponent(lotId)}`}
      download
      className="flex items-center gap-4 rounded-[20px] bg-surface p-5 hover:bg-surface-2 sm:p-6"
    >
      <FileDown className="size-5 shrink-0 text-gold-deep" aria-hidden />
      <span className="min-w-0">
        <span className="block font-semibold">{t("evidencePdf")}</span>
        <span className="block text-sm text-ink-2">{t("evidencePdfWhy")}</span>
      </span>
    </a>
  );
}
