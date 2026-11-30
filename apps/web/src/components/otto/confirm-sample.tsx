"use client";

import { CircleCheck, Lock, TriangleAlert } from "lucide-react";
import { useState } from "react";

/**
 * The karigar's confirm card, built in HTML for the landing page. It works:
 * OK or Problem shows what the karigar would see next. Nothing is sent.
 */
export function ConfirmSample() {
  const [answer, setAnswer] = useState<"ok" | "problem" | null>(null);
  return (
    <div data-ui className="w-full max-w-[360px] rounded-[28px] bg-surface p-5">
      <p className="flex items-center gap-1.5 text-xs text-ink-2">
        <Lock aria-hidden className="size-3" /> Secure link from WhatsApp
      </p>
      <p className="mt-3 font-serif text-[26px] leading-tight">Check this weight</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/sample-photo?reading=35.000" alt="Scale photo showing 35.000" className="mt-4 aspect-[16/10] w-full rounded-[16px] bg-surface-2 object-cover" />
      <p className="mt-4 text-sm text-ink-2">Gold given to you · Piece</p>
      <p className="mt-1 font-serif text-[48px] leading-none">
        35.000<span className="unit">{" "}g</span>
      </p>
      <div className="mt-5 min-h-[108px]">
        {answer ? (
          <div role="status" className="flex items-start gap-3 rounded-[16px] bg-surface-2 p-4">
            {answer === "ok" ? <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-good" /> : <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-bad" />}
            <div>
              <p className="font-medium">{answer === "ok" ? "Locked, signed by both of you." : "Problem sent. Nothing is locked."}</p>
              <button type="button" onClick={() => setAnswer(null)} className="mt-1 text-sm font-medium text-gold-deep hover:underline hover:underline-offset-4">
                Try again
              </button>
            </div>
          </div>
        ) : (
          <div className="grid gap-2">
            <button type="button" onClick={() => setAnswer("ok")} className="h-12 rounded-full bg-ink text-base font-semibold text-ground active:translate-y-px">
              OK, this is right
            </button>
            <button type="button" onClick={() => setAnswer("problem")} className="h-12 rounded-full bg-surface-2 text-base font-semibold hover:bg-surface-3">
              Problem
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
