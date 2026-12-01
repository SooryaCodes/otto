"use client";

import { X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { intlLocale, type Locale } from "@/i18n/locales";
import { cn } from "@/lib/utils";

export interface HelpCopy {
  /** One or two short sentences about this screen, in the user's language. */
  text: string;
  label: string;
  noVoice: string;
  close: string;
}

/** The device's voice for a language: an exact match (ml-IN) first, then any voice of that language. */
async function voiceFor(lang: Locale): Promise<SpeechSynthesisVoice | null> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const synth = window.speechSynthesis;
  let voices = synth.getVoices();
  if (voices.length === 0) {
    // Chrome loads the list late; wait for it, but not for long.
    voices = await new Promise<SpeechSynthesisVoice[]>((resolve) => {
      const done = () => resolve(synth.getVoices());
      const timer = window.setTimeout(done, 1200);
      synth.addEventListener(
        "voiceschanged",
        () => {
          window.clearTimeout(timer);
          done();
        },
        { once: true },
      );
    });
  }
  const tag = intlLocale[lang].toLowerCase();
  const norm = (v: SpeechSynthesisVoice) => v.lang.replace("_", "-").toLowerCase();
  return voices.find((v) => norm(v) === tag) ?? voices.find((v) => norm(v).split("-")[0] === lang) ?? null;
}

/**
 * The one "?" on every main screen. A tap speaks a short explanation of the screen in the user's
 * language (Web Speech API) and shows the same words. When the device has no voice for that
 * language, the words are shown with a note saying so.
 */
export function HelpButton({ copy, lang, align = "end", className }: { copy: HelpCopy; lang: Locale; align?: "start" | "end"; className?: string }) {
  const [open, setOpen] = useState(false);
  const [voice, setVoice] = useState<"idle" | "speaking" | "none">("idle");
  const box = useRef<HTMLDivElement>(null);
  const id = useId();

  const stop = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  const close = useCallback(() => {
    stop();
    setOpen(false);
    setVoice("idle");
  }, [stop]);

  async function speak() {
    setOpen(true);
    stop();
    const v = await voiceFor(lang);
    if (!v) {
      setVoice("none");
      return;
    }
    const u = new SpeechSynthesisUtterance(copy.text);
    u.voice = v;
    u.lang = v.lang;
    u.rate = 0.95;
    u.onend = () => setVoice("idle");
    u.onerror = () => setVoice("none");
    window.speechSynthesis.speak(u);
    setVoice("speaking");
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open, close]);

  // Never keep talking after the screen is gone.
  useEffect(() => stop, [stop]);

  return (
    <div ref={box} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => (open ? close() : void speak())}
        aria-label={copy.label}
        aria-expanded={open}
        aria-controls={id}
        className={cn(
          "flex size-12 items-center justify-center rounded-full bg-surface-2 text-lg font-semibold text-ink hover:bg-surface-3",
          voice === "speaking" && "bg-gold-wash text-gold-deep",
        )}
      >
        ?
      </button>
      {open ? (
        <div
          id={id}
          role="status"
          lang={lang}
          className={cn("absolute top-full z-30 mt-2 w-72 max-w-[calc(100vw-40px)] rounded-[20px] bg-surface p-5 shadow-float", align === "end" ? "right-0" : "left-0")}
        >
          <div className="flex items-start gap-3">
            <p className="flex-1 text-[17px] leading-snug">{copy.text}</p>
            <button type="button" onClick={close} aria-label={copy.close} className="-mt-1 -mr-1 flex size-9 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-surface-2">
              <X className="size-4" aria-hidden />
            </button>
          </div>
          {voice === "none" ? <p className="mt-3 text-sm text-ink-2">{copy.noVoice}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
