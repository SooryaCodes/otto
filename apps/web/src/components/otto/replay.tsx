"use client";

import { eventHash } from "@otto/domain";
import { ChevronDown, ShieldAlert, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import type { ChainedEvent, EventPayload } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Simulated } from "./simulated";

type Check = { ok: true } | { ok: false; seq: number; reason: string };

/**
 * Re-checks every step in the browser with @otto/domain's eventHash:
 * each event's hash must match its own payload and the previous hash, and
 * where two events are next to each other in the chain, the link must hold.
 * A lot's events can be a slice of the workshop chain, so seq may skip.
 */
function checkInBrowser(events: readonly ChainedEvent[]): Check {
  for (let i = 0; i < events.length; i++) {
    const e = events[i]!;
    if (eventHash(e.prevHash, e.seq, e.payload) !== e.hash) return { ok: false, seq: e.seq, reason: "its contents were changed" };
    const prev = events[i - 1];
    if (prev && e.seq === prev.seq + 1 && e.prevHash !== prev.hash) return { ok: false, seq: e.seq, reason: "it no longer points at the step before" };
  }
  return { ok: true };
}

function payloadOf(e: ChainedEvent): EventPayload {
  return (e.payload && typeof e.payload === "object" ? e.payload : {}) as EventPayload;
}

function dataOf(e: ChainedEvent): Record<string, unknown> {
  const p = payloadOf(e);
  if (p.data && typeof p.data === "object") return p.data;
  return p as Record<string, unknown>;
}

const TYPE_LABEL: Record<string, string> = {
  "order.created": "Order created",
  "lot.opened": "Lot opened",
  "plan.set": "Plan set",
  "weighing.captured": "Scale photo read",
  "weighing.blocked": "Blocked by the check",
  "weighing.checked": "Readings agree",
  "weighing.locked": "Locked, signed by both",
  "confirmation.requested": "Asked to confirm",
  "confirmation.received": "Reply received",
  "dispute.opened": "Problem raised",
  "weighing.disputed": "Problem raised",
  "dispute.advanced": "Dispute moved on",
  "dispute.assayed": "Assay result",
  "dispute.closed": "Dispute closed",
  "agent.drafted": "Otto AI drafted",
  "agent.approved": "Owner approved",
  "agent.rejected": "Owner rejected",
  "lot.closed": "Lot closed",
};

function typeOf(e: ChainedEvent): string {
  return e.type ?? payloadOf(e).type ?? "event";
}

function label(type: string): string {
  return TYPE_LABEL[type] ?? type.replace(/[._]/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

function str(v: unknown): string | null {
  return typeof v === "string" || typeof v === "number" ? String(v) : null;
}

const STAGE: Record<string, string> = { third_scale: "a third scale", assay: "an assay centre", neutral_person: "a neutral person" };
const VIA: Record<string, string> = { whatsapp: "WhatsApp", link: "the web link", bench: "the bench tablet", demo: "a sample reply", app: "the owner app" };
const LANGUAGE: Record<string, string> = { ml: "Malayalam", bn: "Bengali", hi: "Hindi", ta: "Tamil", en: "English" };

/** One plain line per step, from whatever the payload carries. */
function summary(e: ChainedEvent): string {
  const d = dataOf(e);
  const type = typeOf(e);
  const weight = str(d.weight);
  const by = str(d.by);
  const rawVia = str(d.via);
  const via = rawVia ? (VIA[rawVia] ?? rawVia) : null;
  switch (type) {
    case "lot.opened":
      return [str(d.item), str(d.karigar) ? `for ${str(d.karigar)}` : null, str(d.dueDate) ? `due ${str(d.dueDate)}` : null].filter(Boolean).join(" ");
    case "plan.set":
      return `Occasion ${str(d.occasion)}, due from karigar ${str(d.dueFromKarigar)}`;
    case "weighing.captured": {
      const findings = Array.isArray(d.findings) && d.findings.length ? ` Findings: ${d.findings.join(", ")}.` : "";
      const agreed = weight ? ` Weight ${weight}\u202Fg.` : "";
      return `Phone read ${str(d.phoneReading) ?? "nothing"}, cloud read ${str(d.cloudReading) ?? "nothing"}.${agreed}${findings}`;
    }
    case "weighing.locked":
      return `${weight ? `${weight}\u202Fg` : "Weight"} locked after ${by && by !== "owner" ? `${by}'s` : "the"} OK${via ? ` on ${via}` : ""}.`;
    case "confirmation.requested":
      const language = str(d.language);
      return `Sent to ${str(d.to) ?? "the karigar"}${via ? ` on ${via}` : ""}${language ? ` in ${LANGUAGE[language] ?? language}` : ""}.`;
    case "dispute.opened":
    case "weighing.disputed":
      return `${by && by !== "owner" ? by : str(d.userId) ? "The workshop" : "The karigar"} said there is a problem${str(d.note) ? `: ${str(d.note)}` : "."}`;
    case "dispute.advanced":
      return `Moved to ${STAGE[str(d.stage) ?? ""] ?? str(d.stage) ?? "the next step"}${str(d.assayCentre) ? ` at ${str(d.assayCentre)}` : ""}${str(d.note) ? `: ${str(d.note)}` : "."}`;
    case "dispute.assayed":
      return `Assay touch ${str(d.touch) ?? "written"}${str(d.centre) ? ` from ${str(d.centre)}` : ""}.`;
    case "dispute.closed":
      return `${str(d.outcome) ?? "Closed."}${str(d.agreedWeight) ? ` Agreed ${str(d.agreedWeight)}\u202Fg, waiting for his OK.` : ""}`;
    case "agent.drafted":
      return `A ${str(d.kind) ?? "draft"}${str(d.text) ? `: "${str(d.text)}"` : ""}`;
    case "agent.approved":
      return `The ${str(d.kind) ?? "draft"} was approved by the owner.`;
    default: {
      const parts = Object.entries(d)
        .filter(([, v]) => typeof v === "string" || typeof v === "number")
        .slice(0, 4)
        .map(([k, v]) => `${k}: ${v}`);
      return parts.join(", ");
    }
  }
}

function timeOf(e: ChainedEvent): string {
  const at = e.createdAt ?? payloadOf(e).at;
  if (!at) return "";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date(at));
}

/** A copy of the chain with one gram taken off the first weight it finds. Nothing is saved. */
function tampered(events: readonly ChainedEvent[]): { events: ChainedEvent[]; seq: number | null } {
  const idx = events.findIndex((e) => str(dataOf(e).weight));
  if (idx < 0) return { events: [...events], seq: null };
  const copy = events.map((e) => ({ ...e }));
  const target = copy[idx]!;
  const payload = structuredClone(target.payload) as EventPayload;
  const data = (payload.data && typeof payload.data === "object" ? payload.data : payload) as Record<string, unknown>;
  const w = String(data.weight);
  const [whole = "0", frac = "000"] = w.split(".");
  data.weight = `${Math.max(0, Number(whole) - 1)}.${frac}`;
  target.payload = payload;
  return { events: copy, seq: target.seq };
}

/**
 * The chain check as one line. `checksOut` is that line in the owner's language, worked out on the
 * server from the API's counts: the whole workshop chain the server verified, and this lot's share
 * of it (the events listed under Details). It shows only while both checks pass.
 */
export function Replay({
  events,
  server,
  checksOut,
}: {
  events: ChainedEvent[];
  server: { ok: boolean; brokenAtSeq?: number };
  checksOut: string;
}) {
  const [open, setOpen] = useState(false);
  const [tamper, setTamper] = useState(false);
  const view = useMemo(() => (tamper ? tampered(events) : { events, seq: null }), [events, tamper]);
  const check = useMemo(() => checkInBrowser(view.events), [view.events]);
  const brokenSeq = check.ok ? null : check.seq;
  const ok = check.ok && server.ok;

  return (
    <section aria-labelledby="chain" className="rounded-[20px] bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="status" className="flex min-w-0 items-center gap-3">
          {ok ? <ShieldCheck aria-hidden className="size-6 shrink-0 text-good" /> : <ShieldAlert aria-hidden className="size-6 shrink-0 text-bad" />}
          <h2 id="chain" className={cn("text-lg font-semibold", !ok && "text-bad")}>
            {ok ? (
              checksOut
            ) : !check.ok ? (
              <>
                Broken at step <span className="num">{check.seq}</span>: {check.reason}
              </>
            ) : (
              <>
                Broken at step <span className="num">{server.brokenAtSeq ?? "unknown"}</span>, found by the server&apos;s check of the whole chain
              </>
            )}
          </h2>
        </div>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="chain-details"
          onClick={() => setOpen((o) => !o)}
          className="inline-flex min-h-10 items-center gap-1 text-sm font-medium text-gold-deep hover:underline hover:underline-offset-4"
        >
          Details <ChevronDown aria-hidden className={cn("size-4 transition-transform", open && "rotate-180")} />
        </button>
      </div>

      {open ? (
        <div id="chain-details" className="mt-5 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] bg-surface-2 p-4">
            <p className="max-w-xl text-sm text-ink-2">
              Each step&apos;s hash covers its contents and the step before it, re-checked here in your browser. The server&apos;s check of the
              whole chain: {server.ok ? "verified" : `broken at step ${server.brokenAtSeq ?? "unknown"}`}.
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setTamper((t) => !t)}
                className="inline-flex h-10 items-center rounded-full bg-surface px-4 text-sm font-medium hover:bg-surface-3"
              >
                {tamper ? "Undo the change" : "Try changing one gram"}
              </button>
              <Simulated>Nothing is saved</Simulated>
            </div>
          </div>

          <ol className="space-y-1">
            {view.events.map((e) => {
              const broken = brokenSeq !== null && e.seq >= brokenSeq;
              const changed = view.seq === e.seq;
              return (
                <li key={e.seq} className={cn("grid gap-x-4 gap-y-0.5 rounded-[14px] px-3 py-2.5 sm:grid-cols-[112px_minmax(0,1fr)]", changed && "bg-bad/8")}>
                  <span className="num text-sm text-ink-2">{timeOf(e)}</span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2">
                      <span aria-hidden className={cn("size-2 rounded-full", broken ? "bg-bad" : "bg-gold")} />
                      <span className={cn("font-medium", broken && "text-bad")}>{label(typeOf(e))}</span>
                      {changed ? <span className="text-sm font-medium text-bad">changed here</span> : null}
                    </p>
                    {summary(e) ? <p className="mt-0.5 text-sm text-ink-2">{summary(e)}</p> : null}
                    <p className="num mt-0.5 truncate text-xs text-ink-2">
                      Step {e.seq} · hash {e.hash.slice(0, 12)} · after {e.prevHash.slice(0, 12)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      ) : null}
    </section>
  );
}
