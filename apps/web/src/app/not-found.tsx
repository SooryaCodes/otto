import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { SiteTop } from "@/components/landing/site-top";
import "@/components/landing/landing.css";

export const metadata: Metadata = { title: "Not found", robots: { index: false } };

/** A missing page: one plain line, set large, and the way back. In the saved language, else English. */
export default async function NotFound() {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("oops")]);
  return (
    <div lang={locale} className="lp flex min-h-dvh flex-col">
      <SiteTop>
        <Link href="/login">Sign in</Link>
      </SiteTop>
      <main className="lp-frame flex flex-1 flex-col items-center justify-center py-16 text-center">
        <h1 className="lp-display max-w-[12ch]">{t("notFoundTitle")}</h1>
        <p className="lp-lead mt-6">{t("notFoundBody")}</p>
        <Link href="/" className="lp-btn lp-btn-ink mt-10">
          {t("home")}
        </Link>
      </main>
    </div>
  );
}
