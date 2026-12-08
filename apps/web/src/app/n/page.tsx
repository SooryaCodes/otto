import { CircleCheck, Lock } from "lucide-react";
import type { Metadata } from "next";
import { readNoticeOnAccount } from "@/app/trust-actions";
import { dualInline, DualLabel } from "@/components/otto/dual";
import { LangSwitcher } from "@/components/otto/lang-switcher";
import { Logo } from "@/components/otto/logo";
import { NoticeText } from "@/components/otto/notice-text";
import { isLocale, pickLocale } from "@/i18n/locales";
import { translators } from "@/i18n/server";
import { getApi } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { load } from "@/lib/load";

export const metadata: Metadata = { title: "How your data is used", robots: { index: false } };

/**
 * The privacy notice, on its own. Public in any of the five languages. Opened from a karigar's
 * account link (?t=), it also records that he read it, then takes him back to his account.
 */
export default async function NoticePage({ searchParams }: PageProps<"/n">) {
  const sp = await searchParams;
  const token = typeof sp.t === "string" ? sp.t : "";
  // Without ?lang=, the account's texts come back in his own language.
  const asked = isLocale(sp.lang) ? sp.lang : undefined;
  const privacy = token ? await load(() => getApi().getAccountPrivacy(token, asked)) : null;
  const locale = pickLocale(sp.lang, privacy?.ok ? privacy.data.share.lang : null);
  const tr = await translators(locale);
  const { notice: t, common: c } = tr;
  const en = locale === "en" ? null : tr.en;
  const res = await load(() => getApi().getNotice(locale));
  const keepLang = sp.lang === locale ? locale : "";
  const failed = typeof sp.error === "string" ? sp.error : null;
  const account = token ? `/a?t=${encodeURIComponent(token)}${keepLang ? `&lang=${keepLang}` : ""}` : null;
  const read = privacy?.ok ? privacy.data.notice : null;

  return (
    <main lang={locale} className="mx-auto w-full max-w-xl px-5 pb-16">
      <div className="flex h-16 items-center justify-between gap-3">
        {token ? (
          <p className="flex min-w-0 items-center gap-1.5 text-[13px] leading-tight text-ink-2">
            <Lock className="size-3.5 shrink-0" aria-hidden /> <span className="">{c("secureLink")}</span>
          </p>
        ) : (
          <Logo />
        )}
        <LangSwitcher current={locale} path="/n" query={{ t: token || undefined }} />
      </div>

      {res.ok ? (
        <article className="mt-6 rounded-[20px] bg-surface p-5 sm:p-8">
          <NoticeText lines={res.data.lines} lang={res.data.lang} titleAs="h1" />
        </article>
      ) : (
        <p className="mt-10 rounded-[20px] bg-surface p-6 text-center text-ink-2">{c("tryAgain")}</p>
      )}

      {failed ? <p className="mt-4 rounded-[14px] bg-bad/10 p-4 text-bad">{failed === "TEXT_CHANGED" ? t("changed") : c("tryAgain")}</p> : null}

      {token && res.ok && read ? (
        read.needed ? (
          <form action={readNoticeOnAccount.bind(null, token)} className="mt-6">
            <input type="hidden" name="version" value={res.data.version} />
            <input type="hidden" name="sha256" value={res.data.sha256} />
            <input type="hidden" name="textLang" value={res.data.lang} />
            <input type="hidden" name="lang" value={keepLang} />
            <button className="min-h-14 w-full rounded-full bg-ink px-5 py-3 text-lg leading-snug font-semibold text-ground active:translate-y-px">
              <DualLabel main={t("read")} english={en ? en.notice("read") : null} />
            </button>
          </form>
        ) : (
          <p role="status" className="mt-6 flex items-start gap-3 rounded-[20px] bg-surface p-5">
            <CircleCheck className="mt-0.5 size-6 shrink-0 text-good" aria-hidden />
            <span className="text-lg font-medium">{t("readOn", { date: formatDate(read.at, locale) })}</span>
          </p>
        )
      ) : null}

      {account ? (
        <a href={account} className="mt-4 flex h-12 items-center justify-center font-semibold text-gold-deep">
          {dualInline(t("back"), en ? en.notice("back") : null)}
        </a>
      ) : null}
    </main>
  );
}
