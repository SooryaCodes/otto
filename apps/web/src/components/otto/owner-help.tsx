"use client";

import { usePathname } from "next/navigation";
import type { Locale } from "@/i18n/locales";
import { HelpButton, type HelpCopy } from "./help-button";

type OwnerScreen = "board" | "lots" | "lot" | "approvals" | "hallmarking" | "demo";

function screenFor(pathname: string): OwnerScreen | null {
  if (pathname === "/board") return "board";
  if (pathname === "/lots") return "lots";
  if (pathname.startsWith("/lots/")) return "lot";
  if (pathname.startsWith("/approvals")) return "approvals";
  if (pathname.startsWith("/hallmarking")) return "hallmarking";
  if (pathname.startsWith("/demo")) return "demo";
  return null;
}

/** The owner shell's "?": same place on every owner screen, with that screen's words. */
export function OwnerHelp({ copy, lang, align }: { copy: Record<OwnerScreen, HelpCopy>; lang: Locale; align?: "start" | "end" }) {
  const screen = screenFor(usePathname());
  if (!screen) return null;
  // Keyed by screen so an open explanation closes when the page changes.
  return <HelpButton key={screen} copy={copy[screen]} lang={lang} align={align} />;
}
