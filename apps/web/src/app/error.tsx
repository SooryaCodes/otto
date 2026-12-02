"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Art } from "@/components/otto/art";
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
 * When a page breaks: the gold bead, one plain line, and a way to try again.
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
    <main lang={text?.locale} className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-5 py-16 text-center">
      <Art name="bead" size="moment" preload />
      <div aria-live="polite" className="flex min-h-48 flex-col items-center">
        {text ? (
          <>
            <h1 className="title mt-2">{text.t.errorTitle}</h1>
            <p className="mt-3 text-ink-2">{text.t.errorBody}</p>
            <button
              type="button"
              onClick={() => retry()}
              className="mt-8 inline-flex min-h-12 items-center justify-center rounded-full bg-ink px-7 font-semibold text-ground active:translate-y-px"
            >
              {text.t.retry}
            </button>
            <Link href="/" className="mt-2 inline-flex min-h-12 items-center font-medium text-gold-deep hover:underline hover:underline-offset-4">
              {text.t.home}
            </Link>
          </>
        ) : null}
      </div>
    </main>
  );
}
