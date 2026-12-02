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
  // Trust batch: the privacy notice, a guardian's OK, WhatsApp opt-in and complaints.
  const [notice, guardian, privacy, grievance, noticeEn, guardianEn, privacyEn, grievanceEn] = await Promise.all([
    getTranslations({ locale, namespace: "notice" }),
    getTranslations({ locale, namespace: "guardian" }),
    getTranslations({ locale, namespace: "privacy" }),
    getTranslations({ locale, namespace: "grievance" }),
    getTranslations({ locale: "en", namespace: "notice" }),
    getTranslations({ locale: "en", namespace: "guardian" }),
    getTranslations({ locale: "en", namespace: "privacy" }),
    getTranslations({ locale: "en", namespace: "grievance" }),
  ]);
  return {
    account,
    common,
    confirm,
    bench,
    notice,
    guardian,
    privacy,
    grievance,
    en: {
      account: accountEn,
      common: commonEn,
      confirm: confirmEn,
      bench: benchEn,
      notice: noticeEn,
      guardian: guardianEn,
      privacy: privacyEn,
      grievance: grievanceEn,
    },
  };
}

export type Translators = Awaited<ReturnType<typeof translators>>;
