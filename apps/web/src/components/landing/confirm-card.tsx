"use client";

import { CircleCheck, Lock, RotateCcw, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Art } from "@/components/otto/art";

/** The confirm page's words in one language, and in English for the line under each. */
export interface ConfirmWords {
  lang: string;
  secureLink: string;
  title: string;
  subtitle: string;
  given: string;
  lot: string;
  ok: string;
  problem: string;
  problemTitle: string;
  notePlaceholder: string;
  sendProblem: string;
  doneLocked: string;
  doneProblem: string;
  photoAlt: string;
  en: { title: string; ok: string; problem: string };
}

/**
 * The confirm page a karigar opens from WhatsApp, at true size and in his language, as /c/[token]
 * shows it. It works: OK locks the weight, Problem asks what is wrong. Nothing is sent anywhere.
 */
export function ConfirmCard({ words: w, weight }: { words: ConfirmWords; weight: string }) {
  const [state, setState] = useState<"ask" | "problem" | "locked" | "sent">("ask");
  const both = (main: string, en: string) => (main === en ? main : `${main} · ${en}`);

  return (
    <div data-ui lang={w.lang} className="lp-card">
      <p className="flex items-center gap-1.5 text-[13px] text-ink-2">
        <Lock aria-hidden className="size-3.5 shrink-0" /> {w.secureLink}
      </p>
      <p className="display mt-3 text-[26px] leading-tight">{w.title}</p>
      <p lang="en" className="text-sm text-ink-2">
        {w.en.title}
      </p>

      <div className="mt-4 grid grid-cols-[112px_minmax(0,1fr)] items-center gap-4 sm:grid-cols-[132px_minmax(0,1fr)]">
        {/* The drawn stand-in for a scale photo that fixtures mode uses, showing this weight. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/sample-photo?reading=${weight}`}
          alt={w.photoAlt}
          width={400}
          height={300}
          className="aspect-[4/3] w-full rounded-[14px] bg-surface-2 object-cover"
        />
        <div className="min-w-0">
          <p className="text-sm text-ink-2">{w.given}</p>
          <p className="display num mt-1 text-[40px] leading-none tracking-[-0.02em] sm:text-[46px]">
            {weight}
            <span className="unit"> g</span>
          </p>
          <p className="mt-2 text-sm text-pretty text-ink-2">{w.lot}</p>
        </div>
      </div>

      <div aria-live="polite" className="mt-5">
        {state === "ask" ? (
          <div className="grid gap-2.5">
            <button type="button" onClick={() => setState("locked")} className="lp-btn lp-btn-ink w-full whitespace-normal">
              {both(w.ok, w.en.ok)}
            </button>
            <button type="button" onClick={() => setState("problem")} className="lp-btn lp-btn-soft w-full whitespace-normal">
              {both(w.problem, w.en.problem)}
            </button>
          </div>
        ) : null}

        {state === "problem" ? (
          <div className="grid gap-2.5">
            <label className="block">
              <span className="font-medium">{w.problemTitle}</span>
              <textarea
                rows={2}
                placeholder={w.notePlaceholder}
                className="mt-2 w-full resize-none rounded-[14px] bg-surface-2 p-3 text-[15px] placeholder:text-ink-hint"
              />
            </label>
            <button type="button" onClick={() => setState("sent")} className="lp-btn lp-btn-soft w-full whitespace-normal">
              {w.sendProblem}
            </button>
          </div>
        ) : null}

        {state === "locked" || state === "sent" ? (
          <div role="status" className="lp-lock-in flex items-center gap-4 rounded-[18px] bg-surface-2 p-4">
            {state === "locked" ? (
              <Art name="handover" size="spot" enter={false} className="-my-2 shrink-0" />
            ) : (
              <TriangleAlert aria-hidden className="size-6 shrink-0 text-watch" />
            )}
            <div className="min-w-0">
              <p className="flex items-start gap-2 font-medium">
                {state === "locked" ? <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-good" /> : null}
                {state === "locked" ? w.doneLocked : w.doneProblem}
              </p>
              <button type="button" onClick={() => setState("ask")} lang="en" className="lp-link -mb-2 text-sm">
                <RotateCcw aria-hidden className="size-3.5" /> Try it again
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
