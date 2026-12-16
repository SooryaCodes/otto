"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SiteTop } from "@/components/landing/site-top";
import "@/components/landing/landing.css";
import { isLocale, type Locale } from "@/i18n/locales";
import type en from "@/messages/en.json";

type Oops = (typeof en)["oops"];

/** The language to say it in: the page's ?lang=, then the saved choice, then the phone's own languages, then English. */
function chooseLocale(): Locale {
  const fromUrl = new URLSearchParams(window.location.search).get("lang");
  if (isLocale(fromUrl)) return fromUrl;
  const saved = document.cookie.match(/(?:^|;\s*)otto_locale=([^;]+)/)?.[1];
  if (isLocale(saved)) return saved;
  for (const tag of navigator.languages ?? []) {
    const base = tag.slice(0, 2).toLowerCase();
    if (isLocale(base)) return base;
  }
  return "en";
}

/**
 * When a page breaks: one plain line, set large, and a way to try again.
 * Error boundaries run in the browser, so the words load on demand for the
 * one language needed; no page carries all five for a moment that rarely comes.
 */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  const [text, setText] = useState<{ locale: Locale; t: Oops } | null>(null);

  useEffect(() => {
    let live = true;
    const locale = chooseLocale();
    import(`@/messages/${locale}.json`)
      .then((m: { default: { oops: Oops } }) => live && setText({ locale, t: m.default.oops }))
      .catch(() => import("@/messages/en.json").then((m) => live && setText({ locale: "en", t: m.default.oops })));
    return () => {
      live = false;
    };
  }, []);

  return (
    <div lang={text?.locale} className="lp flex min-h-dvh flex-col">
      <SiteTop />
      <main aria-live="polite" className="lp-frame flex flex-1 flex-col items-center justify-center py-16 text-center">
        {text ? (
          <>
            <h1 className="lp-display max-w-[12ch]">{text.t.errorTitle}</h1>
            <p className="lp-lead mt-6">{text.t.errorBody}</p>
            <button type="button" onClick={() => retry()} className="lp-btn lp-btn-ink mt-10">
              {text.t.retry}
            </button>
            <Link href="/" className="lp-link mt-3">
              {text.t.home}
            </Link>
          </>
        ) : null}
      </main>
    </div>
  );
}
