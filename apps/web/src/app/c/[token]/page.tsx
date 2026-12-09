import { CircleCheck, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { confirmWeighing } from "@/app/actions";
import { readNoticeOnConfirm } from "@/app/trust-actions";
import { LinkBar } from "@/components/otto/link-bar";
import { accountErrorText } from "@/components/otto/account-trust";
import { Art } from "@/components/otto/art";
import { KarigarDisputeNote } from "@/components/otto/dispute";
import { Dual, dualInline, DualLabel } from "@/components/otto/dual";
import { Grams } from "@/components/otto/grams";
import { LangSwitcher } from "@/components/otto/lang-switcher";
import { NoticeText } from "@/components/otto/notice-text";
import { MoneyConfirm } from "@/components/otto/money-confirm";
import { HelpButton } from "@/components/otto/help-button";
import { helpCopy } from "@/i18n/help";
import { ScalePhoto } from "@/components/otto/scale-photo";
import { WeighingFacts } from "@/components/otto/weighing-facts";
import { touchWords } from "@/i18n/touch";
import { pickLocale } from "@/i18n/locales";
import { translators } from "@/i18n/server";
import { ApiError, getApi } from "@/lib/api";
import { formatDay } from "@/lib/format";
import { load } from "@/lib/load";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Check this weight", robots: { index: false } };

export default async function ConfirmPage({ params, searchParams }: PageProps<"/c/[token]">) {
  const { token } = await params;
  const sp = await searchParams;
  const res = await load(() => getApi().getConfirm(token));
  const locale = pickLocale(sp.lang, res.ok ? res.data.party.language : null);
  const tr = await translators(locale);
  const { confirm: t, common: c } = tr;
  const en = locale === "en" ? null : tr.en;
  const touch = await touchWords(locale);

  if (!res.ok) {
    const invalid = res.error instanceof ApiError && res.error.status < 500 && res.error.code !== "NETWORK";
    return (
      <main lang={locale} className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-4 px-5 text-center">
        <Art name="bead" preload />
        <p className="text-lg font-medium">{invalid ? c("linkInvalid") : c("tryAgain")}</p>
      </main>
    );
  }

  const failedAny = typeof sp.error === "string";
  const langAny = sp.lang === locale ? locale : "";
  if (res.data.subject === "money") return <MoneyConfirm view={res.data} token={token} locale={locale} failed={failedAny} lang={langAny} />;

  const view = res.data;
  const w = view.weighing;
  const from = view.from?.name ?? c("channel.owner");
  const failed = typeof sp.error === "string" ? sp.error : null;
  // The gate: a guardian's OK for someone under 18, then the privacy notice, before any OK.
  const guardianShut = view.gate?.guardian === "pending" || view.gate?.guardian === "refused";
  const noticeNeeded = !guardianShut && view.gate?.notice === "needed";
  const notice = w.status === "pending" && noticeNeeded ? await load(() => getApi().getNotice(locale)) : null;
  const action = confirmWeighing.bind(null, token);
  const lang = sp.lang === locale ? locale : "";
  const dw = await getTranslations({ locale, namespace: "disputes" });
  const dwEn = en ? await getTranslations({ locale: "en", namespace: "disputes" }) : null;
  const lotParts = [c("lot", { ref: view.lot.ref }), view.lot.item, view.lot.metal === "silver" ? touch.t("silver") : view.lot.purity, view.lot.dueDate ? c("due", { date: formatDay(view.lot.dueDate, locale) }) : null].filter(
    (x): x is string => !!x,
  );

  return (
    <main lang={locale} className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-6">
      <LinkBar secure={c("secureLink")}>
        <HelpButton copy={await helpCopy(locale, "confirm")} lang={locale} />
        <LangSwitcher current={locale} path={`/c/${encodeURIComponent(token)}`} />
      </LinkBar>

      <h1 className="title mt-3">
        <Dual main={t("title")} gloss={en?.confirm("title")} />
      </h1>
      <p className="mt-2 text-ink-2">{t("subtitle", { from })}</p>

      {/* The photo and the weight. On a short phone they sit side by side, so OK and Problem are on the first screen. */}
      <div className="mt-5 short:grid short:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] short:items-center short:gap-4">
        <ScalePhoto src={w.photoUrl} alt={t("photoAlt")} className="aspect-[4/3] w-full rounded-[20px] short:rounded-[14px]" />
        <div className="mt-6 short:mt-0">
          <p className="text-ink-2 short:text-sm">
            {c(`direction.${w.direction}`)} · {c(`kind.${w.kind}`)}
          </p>
          <p className="figure mt-2 short:mt-1 short:text-[34px]">
            <Grams value={w.weight} empty={c("notRead")} />
          </p>
          {w.stones && w.direction === "return" ? <p className="mt-1 text-sm text-ink-2">{touch.t("gross")}</p> : null}
        </div>
      </div>

      <div>
        {view.correctionOf ? (
          // An agreed weighing after a dispute: say what it stands in for.
          <p className="mt-3 text-[15px] font-medium">
            {dw("karigar.correctionOf", { value: view.correctionOf.weight ? `${view.correctionOf.weight}\u202Fg` : (view.correctionOf.touch ?? "") })}
          </p>
        ) : null}
        <WeighingFacts w={w} labels={touch.labels} className="mt-3 text-[15px]" />
        <p className="mt-3 text-sm text-ink-2">
          {lotParts.map((part, i) => (
            <span key={i}>
              <span className="whitespace-nowrap">
                {part}
                {i < lotParts.length - 1 ? " ·" : ""}
              </span>{" "}
            </span>
          ))}
        </p>
      </div>

      {failed ? <p className="mt-5 rounded-[14px] bg-bad/10 p-4 text-bad">{accountErrorText(failed, tr)}</p> : null}

      <div className="mt-auto pt-8">
        {w.status === "pending" && guardianShut ? (
          <div role="status" className="rounded-[20px] bg-surface p-5">
            <TriangleAlert className={cn("size-6", view.gate?.guardian === "refused" ? "text-bad" : "text-watch")} aria-hidden />
            <p className="mt-3 text-lg font-medium">
              {view.gate?.guardian === "refused" ? tr.privacy("guardianRefused") : tr.privacy("guardianPending")}
            </p>
          </div>
        ) : w.status === "pending" && noticeNeeded ? (
          <div className="space-y-4">
            <p className="text-lg font-medium">{tr.notice("beforeOk")}</p>
            {notice?.ok ? (
              <>
                <article className="rounded-[20px] bg-surface p-5">
                  <NoticeText lines={notice.data.lines} lang={notice.data.lang} />
                </article>
                <form action={readNoticeOnConfirm.bind(null, token)}>
                  <input type="hidden" name="version" value={notice.data.version} />
                  <input type="hidden" name="sha256" value={notice.data.sha256} />
                  <input type="hidden" name="textLang" value={notice.data.lang} />
                  <input type="hidden" name="lang" value={lang} />
                  <button className="min-h-14 w-full rounded-full bg-ink px-5 py-3 text-lg leading-snug font-semibold text-ground active:translate-y-px">
                    <DualLabel main={tr.notice("read")} english={en ? en.notice("read") : null} />
                  </button>
                </form>
              </>
            ) : (
              <p className="rounded-[14px] bg-bad/10 p-4 text-bad">{c("tryAgain")}</p>
            )}
          </div>
        ) : w.status === "pending" ? (
          <div className="space-y-3">
            <form action={action}>
              <input type="hidden" name="decision" value="ok" />
              <input type="hidden" name="lang" value={lang} />
              <button className="min-h-14 w-full rounded-full bg-ink px-5 py-3 text-lg leading-snug font-semibold text-ground active:translate-y-px">
                <DualLabel main={t("okButton")} english={en ? en.common("ok") : null} />
              </button>
            </form>
            <details className="group">
              <summary className="flex min-h-14 items-center justify-center rounded-full bg-surface-2 px-5 py-3 text-center text-lg leading-snug font-semibold hover:bg-surface-3 group-open:bg-surface-3">
                <DualLabel main={t("problemButton")} english={en ? en.common("problem") : null} />
              </summary>
              <form action={action} className="mt-3 space-y-3 rounded-[20px] bg-surface p-4">
                <input type="hidden" name="decision" value="problem" />
                <input type="hidden" name="lang" value={lang} />
                <label htmlFor="note" className="block font-semibold">
                  {t("problemTitle")}
                </label>
                <textarea
                  id="note"
                  name="note"
                  rows={3}
                  maxLength={500}
                  placeholder={t("notePlaceholder")}
                  className="w-full resize-none rounded-[14px] bg-surface-2 p-4 text-base placeholder:text-ink-hint"
                />
                <button className="h-13 w-full rounded-full bg-surface-2 font-semibold text-bad hover:bg-surface-3">{t("sendProblem")}</button>
              </form>
            </details>
          </div>
        ) : w.status === "disputed" && view.dispute ? (
          // In dispute: the step it is at, and the agreed weighing's button once one waits for him.
          <div role="status" className="rounded-[20px] bg-surface p-5">
            <TriangleAlert className="size-6 text-bad" aria-hidden />
            <KarigarDisputeNote
              d={view.dispute}
              t={dw}
              check={<DualLabel main={dw("karigar.check")} english={dwEn ? dwEn("karigar.check") : null} />}
              className="mt-3 [&>p:first-child]:text-lg"
            />
          </div>
        ) : (
          <Outcome status={w.status} text={{ locked: t("doneLocked"), disputed: t("doneProblem"), blocked: t("blocked") }} />
        )}

        {view.accountUrl ? (
          <a href={view.accountUrl} className="mt-4 flex h-12 items-center justify-center font-semibold text-gold-deep">
            {dualInline(tr.account("title"), en ? en.account("title") : null)}
          </a>
        ) : null}
        <a href={`/n?lang=${locale}`} className="mt-1 flex min-h-10 items-center justify-center text-sm text-ink-2 hover:underline hover:underline-offset-4">
          {tr.notice("link")}
        </a>
      </div>
    </main>
  );
}

function Outcome({ status, text }: { status: "locked" | "disputed" | "blocked"; text: Record<"locked" | "disputed" | "blocked", string> }) {
  const ok = status === "locked";
  const Icon = ok ? CircleCheck : TriangleAlert;
  if (ok) {
    // The handover: both sides said OK, so the gold has changed hands for good.
    return (
      <div role="status" className="flex flex-col items-center rounded-[20px] bg-surface px-5 pt-5 pb-6 text-center">
        <Art name="handover" delay={80} />
        <p className="mt-3 max-w-[30ch] text-lg leading-snug font-medium">
          <Icon className="mr-1.5 inline size-5 -translate-y-px align-middle text-good" aria-hidden />
          {text.locked}
        </p>
      </div>
    );
  }
  return (
    <div role="status" className="flex items-start gap-3 rounded-[20px] bg-surface p-5">
      <Icon className={cn("mt-0.5 size-6 shrink-0", ok ? "text-good" : "text-bad")} aria-hidden />
      <p className="text-lg font-medium">{text[status]}</p>
    </div>
  );
}
