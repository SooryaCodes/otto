/** English labels for owner pages. Karigar pages use the message files instead. */
import type { AgentActionKind, Direction, LossVerdict, Risk, WeighingKind, WeighingStatus } from "@/lib/api";

export const weighingStatusLabel: Record<WeighingStatus, string> = {
  blocked: "Blocked",
  pending: "Waiting for OK",
  locked: "Confirmed",
  disputed: "Problem",
};

export const riskLabel: Record<Risk, string> = { on_track: "On track", watch: "Watch", late: "Late" };

export const verdictLabel: Record<LossVerdict, string> = {
  within_terms: "Within terms",
  near_limit: "Near the limit",
  over_terms: "Over terms",
  gain: "Gained metal",
};

export const directionLabel: Record<Direction, string> = {
  issue: "Given",
  return: "Back",
  deliver: "Delivered",
  metal_in: "Metal in",
};

export const kindLabel: Record<WeighingKind, string> = { piece: "Piece", scrap: "Scrap", metal: "Metal" };

export const viaLabel: Record<string, string> = {
  app: "Owner app",
  whatsapp: "WhatsApp",
  link: "Web link",
  bench: "Bench tablet",
  demo: "Simulated reply",
};

export const agentKindLabel: Record<AgentActionKind, string> = {
  reminder: "Reminder",
  replan: "New plan",
  settlement: "Settlement",
  challan: "Challan",
  labour_bill: "Labour bill",
  payment_match: "Payment match",
  alert: "Alert",
};

/** Status colours: good (confirmed, on track), watch (due soon), bad (late, blocked, over terms), quiet (nothing to say). */
export type Tone = "good" | "watch" | "bad" | "quiet";

export const statusTone: Record<WeighingStatus, Tone> = { blocked: "bad", pending: "watch", locked: "good", disputed: "bad" };
export const riskTone: Record<Risk, Tone> = { on_track: "good", watch: "watch", late: "bad" };
export const verdictTone: Record<LossVerdict, Tone> = { within_terms: "good", near_limit: "watch", over_terms: "bad", gain: "quiet" };
