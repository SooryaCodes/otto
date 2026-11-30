"use client";

import { Delete } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { benchDecide, type BenchState } from "@/app/actions";
import { cn } from "@/lib/utils";

export interface BenchItem {
  weighingId: string;
  weight: string | null;
  what: string;
  lot: string;
}

export interface BenchLabels {
  pinTitle: string;
  back: string;
  waiting: string;
  nothingWaiting: string;
  ok: string;
  problem: string;
  locked: string;
  problemSent: string;
  pinWrong: string;
  delete: string;
  tryAgain: string;
  samplePin?: string;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"] as const;

/**
 * PIN pad, then the weighings waiting for this worker. The PIN is checked by
 * the API with each OK or Problem; nothing is decided here.
 */
export function BenchPin({ partyId, items, labels, backHref }: { partyId: string; items: BenchItem[]; labels: BenchLabels; backHref: string }) {
  const [pin, setPin] = useState("");
  const [results, setResults] = useState<Record<string, string>>({});
  const [state, formAction, pending] = useActionState(async (prev: BenchState, form: FormData) => {
    const next = await benchDecide(prev, form);
    if (next?.status) setResults((r) => ({ ...r, [next.weighingId]: next.status! }));
    if (next?.error === "BAD_PIN") setPin("");
    return next;
  }, null);

  const unlocked = pin.length === 4;
  const press = (key: (typeof KEYS)[number]) => {
    if (key === "del") setPin((p) => p.slice(0, -1));
    else if (key) setPin((p) => (p.length < 4 ? p + key : p));
  };

  if (!unlocked) {
    return (
      <div className="mx-auto w-full max-w-xs">
        <p className="text-center text-lg font-semibold">{labels.pinTitle}</p>
        {state?.error === "BAD_PIN" ? <p className="mt-2 text-center text-sm text-alert">{labels.pinWrong}</p> : null}
        <div className="mt-4 flex justify-center gap-3" aria-label={`${pin.length} of 4`}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={cn("size-4 rounded-full border-2 border-ink", i < pin.length && "bg-ink")} />
          ))}
        </div>
        <div className="mt-6 grid grid-cols-3 gap-3">
          {KEYS.map((key, i) =>
            key === "" ? (
              <span key={i} />
            ) : (
              <button
                key={i}
                type="button"
                onClick={() => press(key)}
                aria-label={key === "del" ? labels.delete : key}
                className="num flex h-16 items-center justify-center rounded-2xl bg-card text-2xl shadow-sm ring-1 ring-ink/5 active:bg-sand"
              >
                {key === "del" ? <Delete className="size-6" /> : key}
              </button>
            ),
          )}
        </div>
        {labels.samplePin ? <p className="mt-4 text-center text-xs text-muted-foreground">{labels.samplePin}</p> : null}
        <p className="mt-4 text-center">
          <Link href={backHref} className="text-sm text-gold hover:underline">
            {labels.back}
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-lg space-y-3">
      <p className="text-center text-lg font-semibold">{labels.waiting}</p>
      {items.length === 0 ? <p className="text-center text-muted-foreground">{labels.nothingWaiting}</p> : null}
      {state?.error && state.error !== "BAD_PIN" ? <p className="text-center text-sm text-alert">{labels.tryAgain}</p> : null}
      <ul className="space-y-3">
        {items.map((item) => {
          const done = results[item.weighingId];
          return (
            <li key={item.weighingId} className="rounded-2xl border bg-card p-4">
              <div className="flex items-baseline justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium">{item.what}</p>
                  <p className="text-sm text-muted-foreground">{item.lot}</p>
                </div>
                <p className="num text-2xl font-semibold whitespace-nowrap">{item.weight ? `${item.weight} g` : ""}</p>
              </div>
              {done ? (
                <p role="status" className={cn("mt-3 rounded-xl p-3 text-center font-medium", done === "locked" ? "bg-ink text-ivory" : "bg-alert/10 text-alert")}>
                  {done === "locked" ? labels.locked : labels.problemSent}
                </p>
              ) : (
                <form action={formAction} className="mt-3 grid grid-cols-2 gap-2">
                  <input type="hidden" name="weighingId" value={item.weighingId} />
                  <input type="hidden" name="partyId" value={partyId} />
                  <input type="hidden" name="pin" value={pin} />
                  <button name="decision" value="ok" disabled={pending} className="h-14 rounded-full bg-ink text-lg font-semibold text-ivory disabled:opacity-60">
                    {labels.ok}
                  </button>
                  <button name="decision" value="problem" disabled={pending} className="h-14 rounded-full border border-alert/40 text-lg font-semibold text-alert disabled:opacity-60">
                    {labels.problem}
                  </button>
                </form>
              )}
            </li>
          );
        })}
      </ul>
      <p className="pt-2 text-center">
        <Link href={backHref} className="text-sm text-gold hover:underline">
          {labels.back}
        </Link>
      </p>
    </div>
  );
}
