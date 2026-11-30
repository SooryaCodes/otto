"use client";

import { eventHash } from "@otto/domain";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import type { ChainedEvent, EventPayload } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Simulated } from "./simulated";

type Check = { ok: true; count: number } | { ok: false; seq: number; reason: string };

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
  return { ok: true, count: events.length };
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

const VIA: Record<string, string> = { whatsapp: "WhatsApp", link: "the web link", bench: "the bench tablet", demo: "a simulated reply", app: "the owner app" };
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
      const agreed = weight ? ` Weight ${weight} g.` : "";
      return `Phone read ${str(d.phoneReading) ?? "nothing"}, cloud read ${str(d.cloudReading) ?? "nothing"}.${agreed}${findings}`;
    }
    case "weighing.locked":
      return `${weight ? `${weight} g` : "Weight"} locked after ${by && by !== "owner" ? `${by}'s` : "the"} OK${via ? ` on ${via}` : ""}.`;
    case "confirmation.requested":
      const language = str(d.language);
      return `Sent to ${str(d.to) ?? "the karigar"}${via ? ` on ${via}` : ""}${language ? ` in ${LANGUAGE[language] ?? language}` : ""}.`;
    case "dispute.opened":
      return `${by ?? "The karigar"} said there is a problem${str(d.note) ? `: ${str(d.note)}` : "."}`;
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

export function Replay({ events, server }: { events: ChainedEvent[]; server: { ok: boolean; brokenAtSeq?: number } }) {
  const [tamper, setTamper] = useState(false);
  const view = useMemo(() => (tamper ? tampered(events) : { events, seq: null }), [events, tamper]);
  const check = useMemo(() => checkInBrowser(view.events), [view.events]);
  const brokenSeq = check.ok ? null : check.seq;

  return (
    <section aria-labelledby="replay" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="replay" className="text-xl font-semibold">
            Replay
          </h2>
          <p className="text-sm text-muted-foreground">Every step on this lot, in order. Kept for good.</p>
        </div>
        <button
          type="button"
          onClick={() => setTamper((t) => !t)}
          className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm hover:bg-sand"
        >
          {tamper ? "Undo the change" : "Try changing one gram"} <Simulated>Simulated, nothing is saved</Simulated>
        </button>
      </div>

      <div
        role="status"
        className={cn(
          "flex items-start gap-3 rounded-xl border p-4",
          check.ok ? "border-ink/15 bg-card" : "border-alert/40 bg-alert/5",
        )}
      >
        {check.ok ? <ShieldCheck className="mt-0.5 size-5 shrink-0 text-gold" /> : <ShieldAlert className="mt-0.5 size-5 shrink-0 text-alert" />}
        <div className="text-sm">
          {check.ok ? (
            <p className="font-medium">All {check.count} steps verified in your browser.</p>
          ) : (
            <p className="font-medium text-alert">
              Broken at step <span className="num">{check.seq}</span>: {check.reason}.
            </p>
          )}
          <p className="mt-0.5 text-muted-foreground">
            Each step&apos;s hash covers its contents and the hash of the step before it. The server&apos;s check of the whole chain:{" "}
            {server.ok ? "verified." : `broken at step ${server.brokenAtSeq ?? "unknown"}.`}
          </p>
        </div>
      </div>

      <ol className="relative space-y-0 border-l-2 border-sand pl-5">
        {view.events.map((e) => {
          const broken = brokenSeq !== null && e.seq >= brokenSeq;
          const changed = view.seq === e.seq;
          return (
            <li key={e.seq} className="relative pb-5 last:pb-0">
              <span
                aria-hidden
                className={cn(
                  "absolute top-1.5 -left-[27px] size-3 rounded-full border-2 border-background",
                  broken ? "bg-alert" : "bg-gold-accent",
                )}
              />
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="num text-xs text-muted-foreground">#{e.seq}</span>
                <span className="num text-xs text-muted-foreground">{timeOf(e)}</span>
                <span className={cn("font-medium", broken && "text-alert")}>{label(typeOf(e))}</span>
                {changed ? <span className="text-xs font-medium text-alert">changed here</span> : null}
              </div>
              <p className="mt-0.5 text-sm text-muted-foreground">{summary(e)}</p>
              <p className="num mt-1 truncate text-[11px] text-muted-foreground/80">
                hash {e.hash.slice(0, 16)} · after {e.prevHash.slice(0, 16)}
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
