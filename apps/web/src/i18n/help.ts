import { getTranslations } from "next-intl/server";
import type { HelpCopy } from "@/components/otto/help-button";
import type { Locale } from "./locales";

export type HelpScreen = "board" | "lots" | "lot" | "approvals" | "hallmarking" | "demo" | "account" | "confirm" | "bench";

/** The "?" copy for one screen in one language. */
export async function helpCopy(locale: Locale, screen: HelpScreen): Promise<HelpCopy> {
  const t = await getTranslations({ locale, namespace: "help" });
  return { text: t(screen), label: t("label"), noVoice: t("noVoice"), close: t("close") };
}

/** The owner screens' copy, keyed by screen, so the shell can show the one for the page it is on. */
export async function ownerHelpCopy(locale: Locale): Promise<Record<"board" | "lots" | "lot" | "approvals" | "hallmarking" | "demo", HelpCopy>> {
  const screens = ["board", "lots", "lot", "approvals", "hallmarking", "demo"] as const;
  const entries = await Promise.all(screens.map(async (s) => [s, await helpCopy(locale, s)] as const));
  return Object.fromEntries(entries) as Record<(typeof screens)[number], HelpCopy>;
}
