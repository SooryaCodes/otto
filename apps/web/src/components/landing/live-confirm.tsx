"use client";

import { type ReactNode, useState } from "react";
import { ConfirmCard, type ConfirmWords } from "./confirm-card";

export interface LiveLanguage {
  code: string;
  /** The language named in its own script. */
  name: string;
  english: string;
  words: ConfirmWords;
}

/**
 * The page a karigar opens from WhatsApp, in the language the visitor picks. The weight never changes
 * with the language; OK locks it and Problem asks what is wrong. Nothing is sent anywhere.
 */
export function LiveConfirm({ intro, languages, weight, initial }: { intro: ReactNode; languages: LiveLanguage[]; weight: string; initial: string }) {
  const [code, setCode] = useState(initial);
  const current = languages.find((l) => l.code === code) ?? languages[0]!;

  return (
    <div className="lp-live">
      <div>
        {intro}
        <div className="lp-live-pick" role="radiogroup" aria-label="His language" data-reveal style={{ "--i": 2 } as React.CSSProperties}>
          {languages.map((l) => (
            <label key={l.code} className="lp-live-lang" data-on={l.code === current.code ? "" : undefined}>
              <input type="radio" name="live-lang" value={l.code} checked={l.code === current.code} onChange={() => setCode(l.code)} className="sr-only" />
              <span lang={l.code} className="lp-live-name" aria-label={l.name === l.english ? undefined : `${l.name}, ${l.english}`}>
                {l.name}
              </span>
            </label>
          ))}
        </div>
      </div>
      <div className="lp-live-card" data-reveal style={{ "--i": 1 } as React.CSSProperties}>
        <ConfirmCard key={current.code} words={current.words} weight={weight} />
      </div>
    </div>
  );
}
