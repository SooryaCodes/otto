"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { startDemo } from "@/app/actions";

/**
 * The landing page's top bar. It takes the ground and ink of the chapter passing under it, so it
 * always sits on its chapter's colour; with no script it keeps the first chapter's.
 */
export function ChapterBar() {
  const bar = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = bar.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const chapters = Array.from(document.querySelectorAll<HTMLElement>("[data-ground]"));
    // A one-pixel line across the bar's middle: the chapter crossing it gives the bar its colours.
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const t = e.target as HTMLElement;
          el.style.setProperty("--bar-ground", t.dataset.ground ?? "");
          el.style.setProperty("--bar-ink", t.dataset.ink ?? "");
        }
      },
      { rootMargin: `-32px 0px -${Math.max(0, window.innerHeight - 33)}px 0px`, threshold: 0 },
    );
    chapters.forEach((c) => io.observe(c));
    return () => io.disconnect();
  }, []);

  return (
    <header ref={bar} className="lp-bar">
      <div className="lp-frame flex h-full items-center justify-between gap-4">
        <Link href="/" aria-label="Otto, home" className="flex min-h-11 items-center gap-2.5">
          <Image src="/otto.png" alt="" width={36} height={33} priority className="h-auto w-9" />
          <span className="display text-[21px] leading-none">Otto</span>
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-7 text-[15px] font-medium md:flex">
          <a href="#how">How it works</a>
          <a href="#sides">Both sides</a>
          <a href="#questions">Questions</a>
          <Link href="/login">Sign in</Link>
        </nav>
        {/* Straight into the sample workshop, one tap, as the hero's button does. */}
        <form action={startDemo}>
          <button type="submit" className="lp-btn">
            Try the sample
          </button>
        </form>
      </div>
    </header>
  );
}
