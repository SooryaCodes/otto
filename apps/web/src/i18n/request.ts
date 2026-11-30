import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { isLocale, type Locale } from "./locales";

/**
 * No locale in the URL path. Karigar pages pass their locale explicitly
 * (from ?lang= or the party's language); everything else falls back to a
 * cookie, then English.
 */
export default getRequestConfig(async ({ locale }) => {
  let resolved: Locale = "en";
  if (isLocale(locale)) {
    resolved = locale;
  } else {
    const fromCookie = (await cookies()).get("otto_locale")?.value;
    if (isLocale(fromCookie)) resolved = fromCookie;
  }
  return {
    locale: resolved,
    messages: (await import(`../messages/${resolved}.json`)).default,
    timeZone: "Asia/Kolkata",
  };
});
