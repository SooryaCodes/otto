/**
 * Display helpers only. No rules live here: every number shown comes from the API.
 */
import { formatRupees, purityMark } from "@otto/domain";
import { intlLocale, type Locale } from "@/i18n/locales";

export function rupees(paise: number): string {
  return formatRupees(paise);
}

const KARAT: Record<number, string> = { 999: "24K", 958: "23K", 916: "22K", 833: "20K", 750: "18K", 585: "14K" };

/** 916 -> "22K". Unknown purities show as parts per thousand. */
export function karat(purityPpt: number): string {
  return KARAT[purityPpt] ?? `${purityPpt}`;
}

/**
 * The purity a rate was saved for, as its label reads: gold 999 is "24K 999", 916 is "22K 916";
 * silver 925 is "925". From the saved purity, never a fixed 22K (purityMark in @otto/domain).
 */
export function ratePurity(metal: "gold" | "silver", purityPpt: number): string {
  return metal === "silver" ? String(purityPpt) : purityMark("gold", purityPpt);
}

/** 340 basis points -> "3.4%". */
export function percentFromBp(bp: number): string {
  return `${(bp / 100).toFixed(1)}%`;
}

/** "2026-12-10" -> "Thu 10 Dec". Date-only values are read as calendar days. */
export function formatDay(date: string | null | undefined, locale: Locale = "en"): string {
  if (!date) return "";
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  const fmt = new Intl.DateTimeFormat(intlLocale[locale], { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  if (locale !== "en") return fmt.format(d);
  // English: "Thu 10 Dec", without the comma Intl adds.
  const part = (type: string) => fmt.formatToParts(d).find((p) => p.type === type)?.value ?? "";
  return `${part("weekday")} ${part("day")} ${part("month")}`;
}

/** "2026-12-10" -> "10 Dec 2026". */
export function formatDate(date: string | null | undefined, locale: Locale = "en"): string {
  if (!date) return "";
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  return new Intl.DateTimeFormat(intlLocale[locale], { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}

/** ISO time -> "30 Nov, 10:15" in India time. */
export function formatDateTime(iso: string | null | undefined, locale: Locale = "en"): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat(intlLocale[locale], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

/** ISO time -> "10:15" in India time. */
export function formatTime(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date(iso));
}

/** "62.000" -> 62. For drawing shares in a bar only; every shown number stays the API's text. */
export function gramsNumber(weight: string | null | undefined): number {
  const n = Number.parseFloat(weight ?? "");
  return Number.isFinite(n) ? n : 0;
}

/** A single-hue gold ramp for parts of a whole: darkest first. */
export function goldTone(index: number): string {
  const steps = ["var(--gold-deep)", "var(--gold)", "color-mix(in oklab, var(--gold) 72%, var(--gold-wash))", "color-mix(in oklab, var(--gold) 50%, var(--gold-wash))", "color-mix(in oklab, var(--gold) 32%, var(--gold-wash))", "color-mix(in oklab, var(--gold) 18%, var(--gold-wash))"];
  return steps[Math.min(index, steps.length - 1)]!;
}

/** Whole minutes of a hallmarking trip -> "1 day 3 h", "5 h", "4 days". */
export function formatTurnaround(minutes: number | null | undefined): string {
  if (minutes == null) return "";
  const hours = Math.round(minutes / 60);
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  if (days === 0) return `${Math.max(1, hours)} h`;
  const d = `${days} ${days === 1 ? "day" : "days"}`;
  return rest ? `${d} ${rest} h` : d;
}

/** Today in India as YYYY-MM-DD, for the earliest date a form allows. */
export function todayInIndia(): string {
  return new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

/** The day in India for a moment from the API ("2026-12-09T18:33:52Z" is 10 Dec in India). */
export function dayInIndia(iso: string): string {
  return new Date(new Date(iso).getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}
