/** English labels for owner pages. Karigar pages use the message files instead. */
import type { AgentActionKind, Direction, LossVerdict, Risk, WeighingKind, WeighingStatus } from "@/lib/api";

export const weighingStatusLabel: Record<WeighingStatus, string> = {
  blocked: "Blocked by the check",
  pending: "Waiting for OK",
  locked: "Locked, signed by both",
  disputed: "Problem raised",
};

export const riskLabel: Record<Risk, string> = { on_track: "On track", watch: "Watch", late: "Late" };

export const verdictLabel: Record<LossVerdict, string> = {
  within_terms: "Within terms",
  near_limit: "Near the limit",
  over_terms: "Over terms",
  gain: "Gained metal",
};

export const directionLabel: Record<Direction, string> = {
  issue: "Given to karigar",
  return: "Returned",
  deliver: "Delivered to shop",
  metal_in: "Metal received",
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

export type Tone = "neutral" | "gold" | "dark" | "alert";

export const statusTone: Record<WeighingStatus, Tone> = { blocked: "alert", pending: "gold", locked: "dark", disputed: "alert" };
export const riskTone: Record<Risk, Tone> = { on_track: "neutral", watch: "gold", late: "alert" };
export const verdictTone: Record<LossVerdict, Tone> = { within_terms: "neutral", near_limit: "gold", over_terms: "alert", gain: "neutral" };
