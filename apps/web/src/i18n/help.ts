import { getTranslations } from "next-intl/server";
import type { HelpCopy } from "@/components/otto/help-button";
import type { Locale } from "./locales";

export type HelpScreen =
  | "board"
  | "lots"
  | "lot"
  | "people"
  | "person"
  | "approvals"
  | "hallmarking"
  | "papers"
  | "grievances"
  | "demo"
  | "account"
  | "confirm"
  | "bench";

/** The owner screens that have a "?". */
export const OWNER_SCREENS = ["board", "lots", "lot", "people", "person", "approvals", "hallmarking", "papers", "grievances", "demo"] as const;
export type OwnerScreen = (typeof OWNER_SCREENS)[number];

/** The "?" copy for one screen in one language. */
export async function helpCopy(locale: Locale, screen: HelpScreen): Promise<HelpCopy> {
  const t = await getTranslations({ locale, namespace: "help" });
  return { text: t(screen), label: t("label"), noVoice: t("noVoice"), close: t("close") };
}

/** The owner screens' copy, keyed by screen, so the shell can show the one for the page it is on. */
export async function ownerHelpCopy(locale: Locale): Promise<Record<OwnerScreen, HelpCopy>> {
  const entries = await Promise.all(OWNER_SCREENS.map(async (s) => [s, await helpCopy(locale, s)] as const));
  return Object.fromEntries(entries) as Record<OwnerScreen, HelpCopy>;
}
