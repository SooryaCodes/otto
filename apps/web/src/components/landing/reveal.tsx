"use client";

import { useEffect } from "react";

/**
 * Entrances for the landing page. Parts marked `data-reveal` rise into place once,
 * as their section enters. Anything already on screen is shown at once, and nothing
 * is hidden until this has run, so the page reads fully without JavaScript.
 */
export function Reveal({ rootId }: { rootId: string }) {
  useEffect(() => {
    const root = document.getElementById(rootId);
    if (!root || !("IntersectionObserver" in window)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Phones get every section at once: no hidden state to wait for on a slow device.
    if (!window.matchMedia("(min-width: 768px)").matches) return;

    const parts = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
    const pending: HTMLElement[] = [];
    for (const el of parts) {
      if (el.getBoundingClientRect().top < window.innerHeight * 0.92) el.dataset.in = "";
      else pending.push(el);
    }
    root.dataset.motion = "";

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          (e.target as HTMLElement).dataset.in = "";
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.05 },
    );
    pending.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [rootId]);

  return null;
}
