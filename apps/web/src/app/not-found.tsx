import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Art } from "@/components/otto/art";

export const metadata: Metadata = { title: "Not found", robots: { index: false } };

/** A missing page: one gold bead on its own, a plain line, and the way back. In the saved language, else English. */
export default async function NotFound() {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("oops")]);
  return (
    <main lang={locale} className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-5 py-16 text-center">
      <Art name="bead" size="moment" preload />
      <h1 className="title mt-2">{t("notFoundTitle")}</h1>
      <p className="mt-3 text-ink-2">{t("notFoundBody")}</p>
      <Link href="/" className="mt-8 inline-flex min-h-12 items-center justify-center rounded-full bg-ink px-7 font-semibold text-ground">
        {t("home")}
      </Link>
    </main>
  );
}
