export const locales = ["en", "ml", "bn", "hi", "ta"] as const;
export type Locale = (typeof locales)[number];

/** Each language named in its own script, for the switcher. */
export const localeNames: Record<Locale, string> = {
  ml: "മലയാളം",
  bn: "বাংলা",
  hi: "हिन्दी",
  ta: "தமிழ்",
  en: "English",
};

/**
 * Each language named in English, for the owner's pages: an owner in Kerala may not read Tamil or Bengali
 * script, and one name in each script cost a font download of its own (about 90 KB each) on Today.
 */
export const localeEnglishNames: Record<Locale, string> = {
  ml: "Malayalam",
  bn: "Bengali",
  hi: "Hindi",
  ta: "Tamil",
  en: "English",
};

/** Order shown in the switcher, as in WEB-SPEC.md. */
export const switcherOrder: Locale[] = ["ml", "bn", "hi", "ta", "en"];

/** Intl locale codes used for dates. */
export const intlLocale: Record<Locale, string> = {
  en: "en-IN",
  ml: "ml-IN",
  bn: "bn-IN",
  hi: "hi-IN",
  ta: "ta-IN",
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

/** An explicit ?lang= wins, then the party's own language, then English. */
export function pickLocale(...candidates: Array<string | string[] | null | undefined>): Locale {
  for (const c of candidates) {
    const v = Array.isArray(c) ? c[0] : c;
    if (isLocale(v)) return v;
  }
  return "en";
}
