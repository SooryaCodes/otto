import { CircleCheck, TriangleAlert } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { confirmWeighing } from "@/app/actions";
import { LinkBar } from "@/components/otto/link-bar";
import { Dual, dualInline, DualLabel } from "@/components/otto/dual";
import { LangSwitcher } from "@/components/otto/lang-switcher";
import { Money } from "@/components/otto/money";
import type { Locale } from "@/i18n/locales";
import { translators } from "@/i18n/server";
import type { MoneyConfirmView } from "@/lib/api";
import { formatDate } from "@/lib/format";

/**
 * The confirm page for money he was given: the amount is the biggest thing, then OK and Problem.
 * The same signed link page as a weighing; the API decides what the tap signs.
 */
export async function MoneyConfirm({ view, token, locale, failed, lang }: { view: MoneyConfirmView; token: string; locale: Locale; failed: boolean; lang: string }) {
  const tr = await translators(locale);
  const { confirm: t, common: c } = tr;
  const m = await getTranslations({ locale, namespace: "money" });
  const mEn = locale === "en" ? null : await getTranslations({ locale: "en", namespace: "money" });
  const en = locale === "en" ? null : tr.en;
  const action = confirmWeighing.bind(null, token);
  const e = view.money;
  // A payment against his settlement reads as one: how it was paid, the reference, and TDS paid for him.
  const isPayment = e.kind === "payment";
  const title = isPayment ? "confirm.paymentTitle" : "confirm.title";

  return (
    <main lang={locale} className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-6">
      <LinkBar secure={c("secureLink")}>
        <LangSwitcher current={locale} path={`/c/${encodeURIComponent(token)}`} />
      </LinkBar>

      <h1 className="title mt-3">
        <Dual main={m(title)} gloss={mEn?.(title)} />
      </h1>
      <p className="mt-2 text-ink-2">{m(isPayment ? "confirm.paymentSubtitle" : "confirm.subtitle", { from: view.workshop.name })}</p>

      <section className="mt-6 rounded-[20px] bg-gold-wash p-5">
        <p className="text-ink-2">{m(`kind.${e.kind}`)}</p>
        <p className="figure mt-2">
          <Money paise={e.amountPaise} text={e.amountText} />
        </p>
        <p className="mt-3 text-sm text-ink-2">{m("confirm.givenOn", { date: formatDate(e.date, locale) })}</p>
        {isPayment && e.mode ? <p className="mt-1 text-sm text-ink-2">{m("confirm.paidBy", { mode: m(`mode.${e.mode}`) })}</p> : null}
        {isPayment && e.reference ? <p className="num mt-1 text-sm break-words text-ink-2">{m("confirm.reference", { ref: e.reference })}</p> : null}
        {isPayment && e.tdsText ? <p className="mt-1 text-sm text-ink-2">{m("confirm.tds", { amount: e.tdsText })}</p> : null}
        {e.note ? <p className="mt-1 text-sm break-words text-ink-2">&ldquo;{e.note}&rdquo;</p> : null}
      </section>

      {failed ? <p className="mt-5 rounded-[14px] bg-bad/10 p-4 text-bad">{c("tryAgain")}</p> : null}

      <div className="mt-auto pt-8">
        {e.status === "pending" ? (
          <div className="space-y-3">
            <form action={action}>
              <input type="hidden" name="decision" value="ok" />
              <input type="hidden" name="lang" value={lang} />
              <button className="min-h-14 w-full rounded-full bg-ink px-5 py-3 text-lg leading-snug font-semibold text-ground active:translate-y-px">
                <DualLabel main={m("confirm.okButton")} english={mEn ? mEn("confirm.okButton") : null} />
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
        ) : (
          <div role="status" className="flex items-start gap-3 rounded-[20px] bg-surface p-5">
            {e.status === "locked" ? <CircleCheck className="mt-0.5 size-6 shrink-0 text-good" aria-hidden /> : <TriangleAlert className="mt-0.5 size-6 shrink-0 text-bad" aria-hidden />}
            <p className="text-lg font-medium">
              {e.status === "locked" ? m(isPayment ? "confirm.paymentDoneLocked" : "confirm.doneLocked") : m(isPayment ? "confirm.paymentDoneProblem" : "confirm.doneProblem")}
            </p>
          </div>
        )}

        {view.accountUrl ? (
          <a href={view.accountUrl} className="mt-4 flex h-12 items-center justify-center font-semibold text-gold-deep">
            {dualInline(tr.account("title"), en ? en.account("title") : null)}
          </a>
        ) : null}
      </div>
    </main>
  );
}
