import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { closeDispute, moveDisputeOn, writeAssayTouch } from "@/app/dispute-actions";
import { ApiProblem } from "@/components/otto/api-problem";
import { Avatar } from "@/components/otto/avatar";
import { type DisputeWords, stageTone } from "@/components/otto/dispute";
import { Grams } from "@/components/otto/grams";
import { ScalePhoto } from "@/components/otto/scale-photo";
import { Status } from "@/components/otto/status";
import { pickLocale, type Locale } from "@/i18n/locales";
import { ApiError, type DisputeDetail, type DisputeStage, type DisputeStep } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { load } from "@/lib/load";
import { orLogin, ownerApi } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Dispute" };

/**
 * One dispute: the weighing as read, what each side said and when, the steps with the current one
 * marked, and the one move the API allows next. After a close, the agreed weighing and whether it
 * waits for his OK. The reading itself never changes.
 */
export default async function DisputePage({ params, searchParams }: PageProps<"/disputes/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const path = `/disputes/${id}`;
  const api = await ownerApi(path);
  const res = await load(() => orLogin(path, () => Promise.all([api.getDispute(id), api.me()])));
  if (!res.ok) {
    if (res.error instanceof ApiError && res.error.status === 404) notFound();
    return <ApiProblem error={res.error} />;
  }
  const [d, me] = res.data;
  const locale = pickLocale(me.language);
  const t = await getTranslations({ locale, namespace: "disputes" });
  const done = typeof sp.done === "string" && sp.done in DONE ? (sp.done as keyof typeof DONE) : null;
  const error = typeof sp.error === "string" ? sp.error : null;

  return (
    <div lang={locale} className="space-y-8">
      <div>
        <Link href="/disputes" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-gold-deep hover:underline hover:underline-offset-4">
          <ArrowLeft className="size-4" /> {t("owner.title")}
        </Link>
        <header className="mt-2 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="title">{d.party.name}</h1>
            <p className="mt-2 text-ink-2">
              {d.lot.ref} · {d.lot.item} · {t(`owner.kind.${d.kind}`)}
            </p>
          </div>
          <div className="pt-2">
            <Status tone={stageTone(d.stage, d.correction)}>{t(`stage.${d.stage}`)}</Status>
          </div>
        </header>
      </div>

      {done ? (
        <p role="status" className="text-good">
          {t(`owner.done.${done}`)}
        </p>
      ) : null}

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
        <div className="contents lg:flex lg:flex-col lg:gap-6">
          <AsRead d={d} t={t} />
          <div className="order-3 lg:order-none">
            <Said d={d} t={t} locale={locale} />
          </div>
        </div>
        <div className="contents lg:flex lg:flex-col lg:gap-6">
          <section aria-labelledby="steps" className="order-2 rounded-[20px] bg-surface p-5 sm:p-6 lg:order-none">
            <h2 id="steps" className="text-lg font-semibold">
              {t("owner.steps")}
            </h2>
            <Steps d={d} t={t} locale={locale} />
            {d.stage === "closed" ? <Closed d={d} t={t} /> : <Next d={d} t={t} error={error} />}
          </section>
        </div>
      </div>

      <Link
        href={`/lots/${encodeURIComponent(d.lot.id)}`}
        className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-gold-deep hover:underline hover:underline-offset-4"
      >
        {t("owner.openLot")} <ArrowRight className="size-4" />
      </Link>
    </div>
  );
}

const DONE = { moved: true, assayed: true, closed: true, closedAgreed: true } as const;
const ERRORS = ["BAD_STAGE", "ASSAY_CENTRE", "AGREED_WEIGHT_NEEDED", "CLOSED", "NOT_AT_ASSAY", "BAD_WEIGHT", "BAD_TOUCH", "SHORT"] as const;

function errorText(code: string, t: DisputeWords): string {
  return (ERRORS as readonly string[]).includes(code) ? t(`owner.error.${code as (typeof ERRORS)[number]}`) : t("owner.error.other");
}

/** The weighing as read: the photo, the weight as the screen's biggest figure, the touch on a touch dispute, and the usual gap. */
function AsRead({ d, t }: { d: DisputeDetail; t: DisputeWords }) {
  return (
    <section aria-label={t("owner.asRead")} className="order-1 rounded-[20px] bg-surface p-5 sm:p-6 lg:order-none">
      <p className="text-ink-2">{t("owner.asRead")}</p>
      <div className="mt-4 flex items-center gap-5">
        <a href={w.photoUrl} target="_blank" rel="noreferrer" className="shrink-0">
          <ScalePhoto src={w.photoUrl} alt={`${w.weight ?? ""} g`} className="size-28 sm:size-36" />
        </a>
        <div className="min-w-0">
          <p className="figure max-sm:text-[40px]">
            <Grams value={w.weight} />
          </p>
          {d.kind === "touch" && w.touch ? <p className="mt-1 text-lg font-semibold">{t("owner.touchRead", { touch: w.touch })}</p> : null}
          <p className="mt-2 text-sm text-ink-2">{d.kind === "touch" ? t("owner.usualGapTouch", { gap: d.usualGap }) : t("owner.usualGapWeight", { gap: d.usualGap })}</p>
        </div>
      </div>
      <p className="mt-4 text-sm text-ink-2">{t("owner.readStays")}</p>
    </section>
  );
}

/** What each side said, with when and how: his Problem in his own words. */
function Said({ d, t, locale }: { d: DisputeDetail; t: DisputeWords; locale: Locale }) {
  const said = [...d.weighing.said].sort((a, b) => a.at.localeCompare(b.at));
  return (
    <section aria-labelledby="said" className="rounded-[20px] bg-surface p-5 sm:p-6">
      <h2 id="said" className="text-lg font-semibold">
        {t("owner.said")}
      </h2>
      <ul className="mt-4 space-y-4">
        {said.map((s, i) => {
          const name = s.name ?? (s.side === "receiver" ? d.party.name : t("owner.workshop"));
          return (
            <li key={`${s.side}-${i}`} className="flex items-start gap-3">
              <Avatar name={name} id={s.side === "receiver" ? d.party.id : undefined} />
              <div className="min-w-0">
                <p className="font-medium">
                  <span className={cn("mr-2 inline-block size-2 -translate-y-px rounded-full", s.decision === "ok" ? "bg-good" : "bg-bad")} aria-hidden />
                  {s.decision === "ok" ? t("owner.saidOk", { name }) : t("owner.saidProblem", { name })}
                </p>
                {s.note ? <p className="mt-0.5 text-[15px] break-words">&ldquo;{s.note}&rdquo;</p> : null}
                <p className="text-sm text-ink-2">
                  {viaText(s.via, t)} · {formatDateTime(s.at, locale)}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const VIAS = ["app", "whatsapp", "link", "bench", "demo"] as const;

function viaText(via: string, t: DisputeWords): string {
  return (VIAS as readonly string[]).includes(via) ? t(`owner.via.${via as (typeof VIAS)[number]}`) : via;
}

/**
 * The steps as a simple vertical sequence: each step on this dispute's ladder, then Closed. Steps done
 * carry what was said there; the current one is marked "Now"; steps ahead are quiet.
 */
function Steps({ d, t, locale }: { d: DisputeDetail; t: DisputeWords; locale: Locale }) {
  const order: DisputeStage[] = [...d.ladder, "closed"];
  const at = order.indexOf(d.stage);
  return (
    <ol className="mt-4">
      {order.map((stage, i) => {
        const events = d.steps.filter((s) => s.stage === stage || (stage === "assay" && s.kind === "assayed"));
        const current = stage === d.stage && stage !== "closed";
        const past = i < at || (stage === "closed" && d.stage === "closed");
        const reached = events.length > 0;
        const last = i === order.length - 1;
        return (
          <li key={stage} className="relative flex gap-4 pb-5 last:pb-0">
            {/* The track: a short tone step between dots, not a ruled line. */}
            {!last ? <span aria-hidden className="absolute top-5 bottom-0 left-[5px] w-0.5 rounded-full bg-surface-2" /> : null}
            <span
              aria-hidden
              className={cn("relative mt-1.5 size-3 shrink-0 rounded-full", current ? "bg-gold" : past && reached ? "bg-good" : "bg-surface-3")}
            />
            <div className="min-w-0 flex-1">
              <p className={cn("font-medium", !current && !(past && reached) && "text-ink-3")}>
                {t(`stage.${stage}`)}
                {current ? <span className="ml-2 text-sm font-medium text-gold-deep">{t("owner.now")}</span> : null}
              </p>
              {events.map((e, j) => (
                <div key={j} className="mt-1 text-[15px]">
                  {e.centre && e.kind === "moved" ? <p>{t("owner.atCentre", { centre: e.centre })}</p> : null}
                  {e.kind === "assayed" && e.touch ? <p className="font-semibold">{t("owner.assayTouch", { touch: e.touch })}</p> : null}
                  {e.kind === "closed" && e.weight ? <p className="font-semibold">{t("owner.agreedWeight", { weight: e.weight })}</p> : null}
                  {e.kind === "closed" && e.touch ? <p className="font-semibold">{t("owner.agreedTouch", { touch: e.touch })}</p> : null}
                  {e.note ? <p className="break-words">&ldquo;{e.note}&rdquo;</p> : null}
                  <p className="text-sm text-ink-2">{[e.by, formatDateTime(e.at, locale)].filter(Boolean).join(" · ")}</p>
                </div>
              ))}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const field = "h-12 w-full rounded-[14px] bg-surface-2 px-4 text-base placeholder:text-ink-hint";
const area = "w-full resize-none rounded-[14px] bg-surface-2 p-4 text-base placeholder:text-ink-hint";
const primary =
  "flex min-h-13 w-full items-center justify-center rounded-full bg-ink px-5 py-3 text-center text-base leading-snug font-semibold text-ground hover:bg-ink/90 active:translate-y-px";
const textButton = "inline-flex min-h-11 items-center text-sm font-medium text-gold-deep hover:underline hover:underline-offset-4";

/**
 * What the workshop may do now, as the API's `actions` say: one primary move, opened in place to write
 * its note before it is sent, and the other allowed moves as text buttons under it.
 */
function Next({ d, t, error }: { d: DisputeDetail; t: DisputeWords; error: string | null }) {
  const a = d.actions;
  const assayDone = d.stage === "assay" && !!d.assay?.touch;
  const hint = assayDone ? t("owner.hint.assayDone") : t(`owner.hint.${d.stage as DisputeStep}`);
  const moves: { key: string; primary: boolean; node: React.ReactNode }[] = [];
  if (a.primary === "advance" && a.next) moves.push({ key: "advance", primary: true, node: <MoveForm d={d} t={t} to={a.next} primary /> });
  if (a.primary === "assay") moves.push({ key: "assay", primary: true, node: <AssayForm d={d} t={t} primary /> });
  if (a.close) moves.push({ key: "close", primary: a.primary === "close", node: <CloseForm d={d} t={t} primary={a.primary === "close"} /> });
  if (a.primary !== "advance" && a.next) moves.push({ key: "advance", primary: false, node: <MoveForm d={d} t={t} to={a.next} primary={false} /> });
  moves.sort((x, y) => Number(y.primary) - Number(x.primary));
  return (
    <div id="next" className="mt-6 scroll-mt-6 rounded-[14px] bg-surface-2/60 p-4">
      <p className="text-[15px]">{hint}</p>
      {error ? <p className="mt-3 text-bad">{errorText(error, t)}</p> : null}
      <div className="mt-4 space-y-2">
        {moves.map((m) => (
          <div key={m.key}>{m.node}</div>
        ))}
      </div>
    </div>
  );
}

/** A move that opens in place: a primary button or a text button, then its form with the button that sends it. */
function Move({ label, primary, children }: { label: string; primary: boolean; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className={cn(primary ? primary_summary : textButton, "cursor-pointer list-none")}>{label}</summary>
      <div className="mt-3 space-y-3">{children}</div>
    </details>
  );
}

const primary_summary = cn(primary, "group-open:bg-ink/80");

function MoveForm({ d, t, to, primary: lead }: { d: DisputeDetail; t: DisputeWords; to: DisputeStep; primary: boolean }) {
  const label = t("owner.moveTo", { stage: t(`stage.${to}`) });
  return (
    <Move label={label} primary={lead}>
      <form action={moveDisputeOn.bind(null, d.id)} className="space-y-3">
        <input type="hidden" name="stage" value={to} />
        {to === "assay" ? (
          <div>
            <label htmlFor="assayCentre" className="block text-sm text-ink-2">
              {t("owner.centre")}
            </label>
            <input id="assayCentre" name="assayCentre" required minLength={2} maxLength={120} placeholder={t("owner.centrePlaceholder")} className={cn(field, "mt-1")} />
          </div>
        ) : null}
        <div>
          <label htmlFor={`note-${to}`} className="block text-sm text-ink-2">
            {t("owner.note")}
          </label>
          <textarea id={`note-${to}`} name="note" rows={2} maxLength={500} placeholder={t("owner.notePlaceholder")} className={cn(area, "mt-1")} />
        </div>
        <button className={lead ? primary : "flex min-h-12 w-full items-center justify-center rounded-full bg-surface-3 px-5 font-semibold hover:bg-surface-3/80"}>{label}</button>
      </form>
    </Move>
  );
}

function AssayForm({ d, t, primary: lead }: { d: DisputeDetail; t: DisputeWords; primary: boolean }) {
  return (
    <Move label={t("owner.assay")} primary={lead}>
      <form action={writeAssayTouch.bind(null, d.id)} className="space-y-3">
        <div>
          <label htmlFor="touch" className="block text-sm text-ink-2">
            {t("owner.assayLabel")}
          </label>
          <input id="touch" name="touch" required inputMode="decimal" pattern="\d{1,3}(\.\d{1,2})?" placeholder="91.60" className={cn(field, "mt-1 num")} />
        </div>
        <div>
          <label htmlFor="assayNote" className="block text-sm text-ink-2">
            {t("owner.assayNote")}
          </label>
          <input id="assayNote" name="note" maxLength={500} className={cn(field, "mt-1")} />
        </div>
        <p className="text-sm text-ink-2">{t("owner.assayHint")}</p>
        <button className={primary}>{t("owner.assayButton")}</button>
      </form>
    </Move>
  );
}

function CloseForm({ d, t, primary: lead }: { d: DisputeDetail; t: DisputeWords; primary: boolean }) {
  const touch = d.kind === "touch";
  return (
    <Move label={t("owner.close")} primary={lead}>
      <form action={closeDispute.bind(null, d.id)} className="space-y-3">
        <div>
          <label htmlFor="outcome" className="block text-sm text-ink-2">
            {t("owner.outcome")}
          </label>
          <textarea id="outcome" name="outcome" required minLength={3} rows={2} maxLength={500} placeholder={t("owner.outcomePlaceholder")} className={cn(area, "mt-1")} />
        </div>
        {touch ? (
          <div>
            <label htmlFor="agreedTouch" className="block text-sm text-ink-2">
              {t("owner.agreedTouchLabel")}
            </label>
            <input
              id="agreedTouch"
              name="agreedTouch"
              inputMode="decimal"
              pattern="\d{1,3}(\.\d{1,2})?"
              defaultValue={d.assay?.touch ?? ""}
              placeholder={d.weighing.touch ?? "91.60"}
              className={cn(field, "mt-1 num")}
            />
          </div>
        ) : (
          <div>
            <label htmlFor="agreedWeight" className="block text-sm text-ink-2">
              {t("owner.agreedWeightLabel")}
            </label>
            <input id="agreedWeight" name="agreedWeight" inputMode="decimal" pattern="\d{1,5}\.\d{3}" placeholder={d.weighing.weight ?? "12.000"} className={cn(field, "mt-1 num")} />
          </div>
        )}
        <p className="text-sm text-ink-2">{t("owner.closeHint")}</p>
        <button className={primary}>{t("owner.closeButton")}</button>
      </form>
    </Move>
  );
}

/** After the close: how it ended, and the agreed weighing with its status. The reading as it was stays above. */
function Closed({ d, t }: { d: DisputeDetail; t: DisputeWords }) {
  const c = d.correction;
  return (
    <div className="mt-6 space-y-4">
      {d.outcome ? <p className="text-[15px] break-words">{t("owner.outcomeLine", { outcome: d.outcome })}</p> : null}
      {c ? (
        <div className="rounded-[14px] bg-gold-wash p-4">
          <p className="text-sm text-ink-2">{t("owner.agreed")}</p>
          <p className="mt-1 text-3xl font-semibold">
            <Grams value={c.weight} />
          </p>
          {d.kind === "touch" && c.touch ? <p className="mt-0.5 font-semibold">{t("owner.touchRead", { touch: c.touch })}</p> : null}
          <Status tone={stageTone("closed", c)} className="mt-2 whitespace-normal">
            {t(`owner.agreedStatus.${c.status}`)}
          </Status>
        </div>
      ) : null}
    </div>
  );
}
