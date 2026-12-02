import { ChevronDown, CircleCheck, Lock, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { answerAsGuardian } from "@/app/trust-actions";
import { Avatar } from "@/components/otto/avatar";
import { Dual, dualInline } from "@/components/otto/dual";
import { LangSwitcher } from "@/components/otto/lang-switcher";
import { NoticeText } from "@/components/otto/notice-text";
import { isLocale, pickLocale } from "@/i18n/locales";
import { translators } from "@/i18n/server";
import { ApiError, getApi } from "@/lib/api";
import { load } from "@/lib/load";

export const metadata: Metadata = { title: "A parent's OK", robots: { index: false } };

/**
 * Sent to a parent or guardian's own WhatsApp number when the person is under 18: who is asking,
 * the exact words they agree to, the privacy notice behind a disclosure, then Agree or Refuse.
 * Nothing can be given to or confirmed by the minor until they agree.
 */
export default async function GuardianPage({ params, searchParams }: PageProps<"/g/[token]">) {
  const { token } = await params;
  const sp = await searchParams;
  const asked = isLocale(sp.lang) ? sp.lang : undefined;
  const res = await load(() => getApi().getGuardian(token, asked));
  const locale = pickLocale(sp.lang, res.ok ? res.data.words.lang : null);
  const tr = await translators(locale);
  const { guardian: t, common: c } = tr;
  const en = locale === "en" ? null : tr.en;

  if (!res.ok) {
    const invalid = res.error instanceof ApiError && res.error.status < 500 && res.error.code !== "NETWORK";
    return (
      <main lang={locale} className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-4 px-5 text-center">
        <Lock className="size-7 text-gold" aria-hidden />
        <p className="text-lg font-medium">{invalid ? c("linkInvalid") : c("tryAgain")}</p>
      </main>
    );
  }

  const view = res.data;
  const minor = view.minor.name;
  const workshop = view.workshop.name;
  const status = view.guardian.status;
  const keepLang = sp.lang === locale ? locale : "";
  const failed = typeof sp.error === "string" ? sp.error : null;
  const action = answerAsGuardian.bind(null, token);
  const hidden = (decision: "agree" | "refuse") => (
    <>
      <input type="hidden" name="decision" value={decision} />
      <input type="hidden" name="version" value={view.words.version} />
      <input type="hidden" name="sha256" value={view.words.sha256} />
      <input type="hidden" name="textLang" value={view.words.lang} />
      <input type="hidden" name="lang" value={keepLang} />
    </>
  );

  return (
    <main lang={locale} className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-8">
      <div className="flex h-16 items-center justify-between gap-3">
        <p className="flex min-w-0 items-center gap-1.5 text-[13px] leading-tight text-ink-2">
          <Lock className="size-3.5 shrink-0" aria-hidden /> <span className="line-clamp-2">{c("secureLink")}</span>
        </p>
        <LangSwitcher current={locale} path={`/g/${encodeURIComponent(token)}`} />
      </div>

      <h1 className="title mt-3">
        <Dual main={t("title", { name: minor })} gloss={en?.guardian("title", { name: minor })} />
      </h1>
      <p className="mt-2 text-ink-2">{t("subtitle", { name: minor, workshop })}</p>

      <section aria-label={minor} className="mt-6 flex items-center gap-4 rounded-[20px] bg-surface p-5">
        <Avatar name={minor} id={view.minor.id} className="size-12 text-lg" />
        <div className="min-w-0">
          <p className="text-lg font-semibold">{minor}</p>
          <p className="text-sm text-ink-2">
            {t("under18")} · {workshop}
          </p>
        </div>
      </section>

      <section aria-labelledby="words" className="mt-4 rounded-[20px] bg-surface p-5">
        <h2 id="words" className="text-sm text-ink-2">
          {t("words")}
        </h2>
        <p lang={view.words.lang} className="mt-2 text-lg leading-relaxed">
          {view.words.text}
        </p>
      </section>

      <details className="group mt-3 rounded-[20px] bg-surface">
        <summary className="flex min-h-14 items-center justify-between gap-3 rounded-[20px] px-5 font-semibold text-gold-deep hover:bg-surface-2">
          {dualInline(t("readNotice"), en ? en.guardian("readNotice") : null)}
          <ChevronDown aria-hidden className="size-5 shrink-0 transition-transform group-open:rotate-180" />
        </summary>
        <div className="px-5 pb-5">
          <NoticeText lines={view.notice.lines} lang={view.notice.lang} />
        </div>
      </details>

      {failed ? (
        <p className="mt-5 rounded-[14px] bg-bad/10 p-4 text-bad">
          {failed === "TEXT_CHANGED" ? tr.notice("changed") : failed === "ALREADY_DECIDED" ? t("already") : c("tryAgain")}
        </p>
      ) : null}

      <div className="mt-auto pt-8">
        {status === "pending" ? (
          <div className="space-y-3">
            <form action={action}>
              {hidden("agree")}
              <button className="min-h-14 w-full rounded-full bg-ink px-5 py-3 text-lg leading-snug font-semibold text-ground active:translate-y-px">
                {dualInline(t("agree"), en ? en.guardian("agree") : null)}
              </button>
            </form>
            <form action={action}>
              {hidden("refuse")}
              <button className="min-h-14 w-full rounded-full bg-surface-2 px-5 py-3 text-lg leading-snug font-semibold hover:bg-surface-3">
                {dualInline(t("refuse"), en ? en.guardian("refuse") : null)}
              </button>
            </form>
          </div>
        ) : (
          <div role="status" className="flex items-start gap-3 rounded-[20px] bg-surface p-5">
            {status === "confirmed" ? (
              <CircleCheck className="mt-0.5 size-6 shrink-0 text-good" aria-hidden />
            ) : (
              <TriangleAlert className="mt-0.5 size-6 shrink-0 text-bad" aria-hidden />
            )}
            <div>
              <p className="text-lg font-medium">{status === "confirmed" ? t("agreed", { name: minor }) : t("refused", { name: minor, workshop })}</p>
              <p className="mt-1 text-ink-2">{t("change", { workshop })}</p>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
