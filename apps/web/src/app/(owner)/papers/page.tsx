import { FileDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { makeSaleBill, moveHuid, saveRates } from "@/app/papers-actions";
import { ApiProblem } from "@/components/otto/api-problem";
import { Grams } from "@/components/otto/grams";
import { Status } from "@/components/otto/status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Lot, Party } from "@/lib/api";
import { type EwayLevel, type EwayResult, type HoldingsLine, type Huid, type HuidStatus, type PaperSettings, type TripPurpose, getPapersApi } from "@/lib/api/papers-api";
import { formatDate, ratePurity, rupees } from "@/lib/format";
import type { Tone } from "@/lib/labels";
import { load } from "@/lib/load";
import { getSessionToken, orLogin, ownerApi } from "@/lib/session";

export const metadata: Metadata = { title: "Papers" };

type Sp = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

function todayIst(): string {
  return new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
}

/** 1 April of the financial year today falls in. */
function fyStart(today: string): string {
  const y = Number(today.slice(0, 4));
  return Number(today.slice(5, 7)) >= 4 ? `${y}-04-01` : `${y - 1}-04-01`;
}

const levelTone: Record<EwayLevel, Tone> = { below: "good", near: "watch", required: "bad", no_rate: "watch", not_kerala: "quiet" };
const huidTone: Record<HuidStatus, Tone> = { in_stock: "good", sold: "quiet", melted: "quiet", returned: "watch" };

const card = "rounded-[20px] bg-surface p-5 sm:p-6";
const field = "block space-y-1.5 text-sm text-ink-2";
const select = "h-12 w-full rounded-[14px] bg-surface-2 px-4 text-base text-ink";
// Same height as the fields beside them, so a row of field and buttons lines up.
const download = "inline-flex h-12 items-center gap-2 rounded-full bg-surface-2 px-5 text-sm font-medium text-ink hover:bg-surface-3";

export default async function PapersPage({ searchParams }: PageProps<"/papers">) {
  const sp: Sp = await searchParams;
  const api = await ownerApi("/papers");
  const papers = getPapersApi(await getSessionToken());
  const t = await getTranslations("papers");
  const res = await load(() =>
    orLogin("/papers", () => Promise.all([papers.getSettings(), papers.listHuids(), papers.holdings(), api.listLots(), api.listParties(), api.me()])),
  );
  if (!res.ok) return <ApiProblem error={res.error} title="Papers could not load" />;
  const [settings, huids, holdings, lots, parties, me] = res.data;

  const purpose = one(sp.purpose) as TripPurpose | "";
  const lotId = one(sp.lotId);
  const weight = one(sp.weight);
  let eway: EwayResult | null = null;
  let ewayError: string | null = null;
  if (purpose && lotId) {
    const r = await load(() => papers.checkEway(weight ? { purpose, items: [{ lotId, weight }] } : { purpose, lotIds: [lotId] }));
    if (r.ok) eway = r.data;
    else ewayError = (r.error as { code?: string }).code ?? "generic";
  }

  const error = one(sp.error);
  const bill = one(sp.bill);
  const errorText = (code: string) => (t.has(`errors.${code}`) ? t(`errors.${code}`) : t("errors.generic"));

  return (
    <div className="space-y-10">
      <header>
        <h1 className="title">{t("title")}</h1>
        <p className="mt-2 text-ink-2">{t("subtitle")}</p>
      </header>

      {error ? <p className="rounded-[20px] bg-surface p-5 text-bad">{errorText(error)}</p> : null}
      {one(sp.saved) ? <p className="rounded-[20px] bg-surface p-5 text-good">{t("saved")}</p> : null}

      <Rates settings={settings} owner={me.role === "owner"} t={t} />

      <section id="eway" aria-labelledby="eway-title" className={card}>
        <h2 id="eway-title" className="text-lg font-semibold">
          {t("eway.title")}
        </h2>
        <p className="mt-1 text-sm text-ink-2">{t("eway.subtitle", { limit: settings.eway.thresholdText })}</p>
        <form method="get" action="/papers#eway" className="mt-5 grid gap-4 sm:grid-cols-[1fr_1fr_160px_auto] sm:items-end">
          <label className={field}>
            <span>{t("eway.purpose")}</span>
            <select name="purpose" defaultValue={purpose || "issue"} className={select}>
              <option value="issue">{t("eway.purposeIssue")}</option>
              <option value="hallmarking">{t("eway.purposeHallmarking")}</option>
              <option value="delivery">{t("eway.purposeDelivery")}</option>
            </select>
          </label>
          <label className={field}>
            <span>{t("eway.lot")}</span>
            <select name="lotId" defaultValue={lotId} className={select} required>
              {lots.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.ref} · {l.item}
                </option>
              ))}
            </select>
          </label>
          <label className={field}>
            <span>{t("eway.weight")}</span>
            <Input name="weight" inputMode="decimal" pattern="\d{1,5}\.\d{3}" placeholder="90.000" defaultValue={weight} />
          </label>
          <Button type="submit" variant="secondary">
            {t("eway.check")}
          </Button>
        </form>
        <p className="mt-2 text-sm text-ink-2">{t("eway.weightHint")}</p>
        {ewayError ? <p className="mt-4 text-bad">{errorText(ewayError)}</p> : null}
        {eway ? <EwayAnswer eway={eway} lotId={lotId} weight={weight} t={t} /> : null}
      </section>

      <Holdings lines={holdings.lines} needsOpening={holdings.needsOpening} t={t} />

      <section aria-labelledby="ca-title" className={card}>
        <h2 id="ca-title" className="text-lg font-semibold">
          {t("ca.title")}
        </h2>
        <p className="mt-1 text-sm text-ink-2">
          <Status tone="watch">{t("caCheck")}</Status>
        </p>
        <div className="mt-6 space-y-8">
          <CaFiles parties={parties} t={t} />
        </div>
      </section>

      <section id="huids" aria-labelledby="huids-title" className={card}>
        <h2 id="huids-title" className="text-lg font-semibold">
          {t("huid.title")}
        </h2>
        <p className="mt-1 text-sm text-ink-2">{t("huid.subtitle")}</p>
        {bill ? <p className="mt-4 font-medium text-good">{t("huid.billMade", { number: bill, total: one(sp.total) })}</p> : null}
        <HuidTable huids={huids} owner={me.role === "owner"} lots={lots} t={t} />
      </section>
    </div>
  );
}

type T = Awaited<ReturnType<typeof getTranslations<"papers">>>;

function Rates({ settings, owner, t }: { settings: PaperSettings; owner: boolean; t: T }) {
  const r = settings.rates;
  // Each rate is labelled from the purity it was saved for (24K for 999, 22K for 916). The form sends the
  // amount only, so the purity, and so the label, stays; with no rate yet it is the API's default.
  const goldLabel = t("rate.gold", { purity: ratePurity("gold", r.gold?.purityPpt ?? 916) });
  const silverLabel = t("rate.silver", { purity: ratePurity("silver", r.silver?.purityPpt ?? 999) });
  return (
    <section id="rate" aria-labelledby="rate-title" className={card}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="rate-title" className="text-lg font-semibold">
          {t("rate.title")}
        </h2>
        <p className="text-sm text-ink-2">{r.date ? t("rate.setOn", { date: formatDate(r.date) }) : t("rate.none")}</p>
      </div>
      <div className="mt-4 grid gap-6 sm:grid-cols-2">
        <div>
          <p className="text-ink-2">{goldLabel}</p>
          <p className="display num mt-2 text-3xl sm:text-4xl">{r.gold ? r.gold.text : t("rate.none")}</p>
        </div>
        <div>
          <p className="text-ink-2">{silverLabel}</p>
          <p className="display num mt-2 text-3xl sm:text-4xl">{r.silver ? r.silver.text : t("rate.none")}</p>
        </div>
      </div>
      {!r.isToday ? <p className="mt-4 text-watch">{t("rate.old")}</p> : null}
      <p className="mt-2 text-sm text-ink-2">{t("rate.why")}</p>
      {owner ? (
        <form action={saveRates} className="mt-5 grid gap-4 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
          <label className={field}>
            <span>{goldLabel}</span>
            <Input name="gold" inputMode="decimal" placeholder={r.gold ? String(r.gold.paisePerGram / 100) : "11250"} />
          </label>
          <label className={field}>
            <span>{silverLabel}</span>
            <Input name="silver" inputMode="decimal" placeholder={r.silver ? String(r.silver.paisePerGram / 100) : "150"} />
          </label>
          <label className={field}>
            <span>{t("rate.pin")}</span>
            <Input name="pin" inputMode="numeric" pattern="[1-9][0-9]{5}" defaultValue={settings.pinCode ?? ""} />
          </label>
          <Button type="submit" variant="secondary">
            {t("rate.save")}
          </Button>
        </form>
      ) : (
        <p className="mt-4 text-sm text-ink-2">{t("rate.ownerOnly")}</p>
      )}
    </section>
  );
}

function EwayAnswer({ eway, lotId, weight, t }: { eway: EwayResult; lotId: string; weight: string; t: T }) {
  const q = (format: "pdf" | "json") => `/papers/download?${new URLSearchParams({ kind: "eway", format, purpose: eway.purpose, lotId, ...(weight ? { weight } : {}) }).toString()}`;
  return (
    <div className="mt-6 rounded-[14px] bg-surface-2 p-5">
      <Status tone={levelTone[eway.level]}>{t(`eway.level.${eway.level}`)}</Status>
      <p className="figure mt-3">{eway.totalText}</p>
      <p className="mt-1 text-sm text-ink-2">{t("eway.total", { total: eway.totalText, limit: rupees(eway.thresholdPaise) })}</p>
      {eway.level === "required" || eway.level === "near" ? (
        <>
          <h3 className="mt-5 font-semibold">{t("eway.partA")}</h3>
          <p className="text-sm text-ink-2">{t("eway.partANote")}</p>
          <dl className="mt-3 space-y-2 text-[15px]">
            {eway.partA.fields.map((f) => (
              <div key={f.code} className="flex flex-wrap justify-between gap-x-4">
                <dt className="text-ink-2">
                  {f.code} {f.label}
                </dt>
                <dd className={f.toFill ? "text-watch" : "num"}>{f.toFill ? t("eway.toFill") : f.value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex flex-wrap gap-3">
            <a className={download} href={q("pdf")}>
              <FileDown className="size-4" aria-hidden /> {t("eway.sheet")}
            </a>
            <a className={download} href={q("json")}>
              <FileDown className="size-4" aria-hidden /> {t("eway.json")}
            </a>
          </div>
        </>
      ) : null}
    </div>
  );
}

function Holdings({ lines, needsOpening, t }: { lines: HoldingsLine[]; needsOpening: boolean; t: T }) {
  const today = todayIst();
  return (
    <section aria-labelledby="held-title" className={card}>
      <h2 id="held-title" className="text-lg font-semibold">
        {t("ca.holdings")}
      </h2>
      <p className="mt-1 text-sm text-ink-2">{t("ca.holdingsWhy")}</p>
      <div className="mt-5 grid gap-6 sm:grid-cols-2">
        {lines.map((l) => (
          <div key={l.metal} className="rounded-[14px] bg-surface-2 p-4">
            <p className="font-semibold">{t(`held.${l.metal}`)}</p>
            <dl className="mt-3 space-y-2 text-[15px]">
              {/* Held and in hand are worked out from the opening stock; without it they read as minus grams, so they wait for it. */}
              {(
                [
                  ["held.held", l.held],
                  ["held.jobWork", l.entrustedJobWork],
                  ["held.hallmarking", l.entrustedHallmarking],
                  ["held.inHand", l.inHand],
                ] as const
              )
                .filter(([k]) => !needsOpening || (k !== "held.held" && k !== "held.inHand"))
                .map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="text-ink-2">{t(k)}</dt>
                  <dd>
                    <Grams value={v} />
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
      {needsOpening ? (
        <p className="mt-4 text-[15px]">
          <Status tone="watch" className="whitespace-normal">
            {t("held.needsOpening")}
          </Status>
        </p>
      ) : null}
      <form method="get" action="/papers/download" className="mt-5 grid gap-4 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
        <input type="hidden" name="kind" value="holdings" />
        <label className={field}>
          <span>{t("ca.on")}</span>
          <Input type="date" name="on" defaultValue={today} />
        </label>
        <label className={field}>
          <span>{t("ca.openingGold")}</span>
          <Input name="openingGold" inputMode="decimal" pattern="\d{1,6}\.\d{3}" placeholder="0.000" />
        </label>
        <label className={field}>
          <span>{t("ca.openingSilver")}</span>
          <Input name="openingSilver" inputMode="decimal" pattern="\d{1,6}\.\d{3}" placeholder="0.000" />
        </label>
        <div className="flex gap-2">
          <button type="submit" name="format" value="pdf" className={download}>
            {t("ca.pdf")}
          </button>
          <button type="submit" name="format" value="csv" className={download}>
            {t("ca.csv")}
          </button>
        </div>
      </form>
    </section>
  );
}

function CaFiles({ parties, t }: { parties: Party[]; t: T }) {
  const today = todayIst();
  const from = fyStart(today);
  const period = (
    <>
      <label className={field}>
        <span>{t("ca.from")}</span>
        <Input type="date" name="from" defaultValue={from} />
      </label>
      <label className={field}>
        <span>{t("ca.to")}</span>
        <Input type="date" name="to" defaultValue={today} />
      </label>
    </>
  );
  return (
    <>
      <form method="get" action="/papers/download" className="space-y-3">
        <input type="hidden" name="kind" value="itc04" />
        <h3 className="font-semibold">{t("ca.itc04")}</h3>
        <p className="text-sm text-ink-2">{t("ca.itc04Why")}</p>
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          {period}
          <div className="flex gap-2">
            <button type="submit" name="table" value="4" className={download}>
              {t("ca.table4")}
            </button>
            <button type="submit" name="table" value="5A" className={download}>
              {t("ca.table5a")}
            </button>
          </div>
        </div>
      </form>
      <form method="get" action="/papers/download" className="space-y-3">
        <input type="hidden" name="kind" value="tally" />
        <h3 className="font-semibold">{t("ca.tally")}</h3>
        <p className="text-sm text-ink-2">{t("ca.tallyWhy")}</p>
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          {period}
          <button type="submit" className={download}>
            {t("ca.xml")}
          </button>
        </div>
      </form>
      <form method="get" action="/papers/download" className="space-y-3">
        <input type="hidden" name="kind" value="party-evidence" />
        <h3 className="font-semibold">{t("ca.evidence")}</h3>
        <p className="text-sm text-ink-2">{t("ca.evidenceWhy")}</p>
        <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className={field}>
            <span>{t("ca.karigar")}</span>
            <select name="id" className={select}>
              {parties
                .filter((p) => p.type !== "shop")
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
          <div className="flex gap-2">
            <button type="submit" name="format" value="pdf" className={download}>
              {t("ca.pdf")}
            </button>
            <button type="submit" name="format" value="json" className={download}>
              {t("ca.json")}
            </button>
          </div>
        </div>
      </form>
    </>
  );
}

function HuidTable({ huids, owner, lots, t }: { huids: Huid[]; owner: boolean; lots: Lot[]; t: T }) {
  if (huids.length === 0) return <p className="mt-4 text-ink-2">{t("huid.none")}</p>;
  const sellable = huids.some((h) => h.status === "in_stock" || h.status === "returned");
  const lotRef = (id: string) => lots.find((l) => l.id === id)?.ref;
  return (
    <form action={makeSaleBill} className="mt-4">
      <input type="hidden" name="back" value="/papers#huids" />
      <ul className="space-y-1">
        {huids.map((h) => (
          <li
            key={h.id}
            className="grid min-h-16 grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-[14px] px-1 py-2 hover:bg-surface-2 md:grid-cols-[44px_minmax(0,1fr)_96px_112px_minmax(0,220px)] md:gap-x-4"
          >
            {owner && (h.status === "in_stock" || h.status === "returned") ? (
              <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
                <input type="checkbox" name="huid" value={h.id} aria-label={h.huid} className="size-5 accent-[var(--gold)]" />
              </label>
            ) : (
              <span className="size-11 shrink-0" aria-hidden />
            )}
            <div className="min-w-0 flex-1">
              <p className="num text-lg font-semibold tracking-wide">{h.huid}</p>
              <p className="text-sm text-ink-2">
                {h.article} · {h.purity} ·{" "}
                <Link href={`/lots/${encodeURIComponent(h.lotId)}#huids`} className="font-medium text-gold-deep hover:underline">
                  {h.lotRef ?? lotRef(h.lotId) ?? h.lotId}
                </Link>
              </p>
            </div>
            {/* Phones: weight over status at the right. Wide screens: each in its own column. */}
            <span className="flex flex-col items-end gap-0.5 md:contents">
              <span className="num md:text-right">{h.weight ? <Grams value={h.weight} /> : null}</span>
              <Status tone={huidTone[h.status]}>{t(`huid.status.${h.status}`)}</Status>
            </span>
            <span className="col-span-3 flex flex-wrap justify-end gap-1 md:col-span-1">
              {owner
                ? h.next.map((n) => (
                    <Button key={n} type="submit" size="sm" variant="ghost" className="h-11" formAction={moveHuid.bind(null, h.id, n)}>
                      {t(`huid.move.${n}`)}
                    </Button>
                  ))
                : null}
            </span>
          </li>
        ))}
      </ul>
      {owner && sellable ? (
        <div className="mt-8">
          <h3 className="font-semibold">{t("huid.saleBill")}</h3>
          <p className="mt-1 text-sm text-ink-2">{t("huid.saleBillWhy")}</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,320px)_auto] sm:items-end sm:justify-start">
            <label className={field}>
              <span>{t("huid.hallmarking")}</span>
              <Input name="hallmarking" inputMode="decimal" placeholder="0" className="num" />
            </label>
            <Button type="submit">{t("huid.makeBill")}</Button>
          </div>
        </div>
      ) : null}
    </form>
  );
}
