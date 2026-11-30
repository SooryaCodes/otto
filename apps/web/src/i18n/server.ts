import { getTranslations } from "next-intl/server";
import type { Locale } from "./locales";

/** Translators for one locale, plus English for the gloss lines under native text. */
export async function translators(locale: Locale) {
  const [account, common, confirm, bench, accountEn, commonEn, confirmEn, benchEn] = await Promise.all([
    getTranslations({ locale, namespace: "account" }),
    getTranslations({ locale, namespace: "common" }),
    getTranslations({ locale, namespace: "confirm" }),
    getTranslations({ locale, namespace: "bench" }),
    getTranslations({ locale: "en", namespace: "account" }),
    getTranslations({ locale: "en", namespace: "common" }),
    getTranslations({ locale: "en", namespace: "confirm" }),
    getTranslations({ locale: "en", namespace: "bench" }),
  ]);
  return { account, common, confirm, bench, en: { account: accountEn, common: commonEn, confirm: confirmEn, bench: benchEn } };
}

export type Translators = Awaited<ReturnType<typeof translators>>;
