"use client";

import { Delete } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { benchDecide, type BenchState } from "@/app/actions";
import { readNoticeAtBench, type BenchNoticeState } from "@/app/trust-actions";
import type { Notice } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Avatar } from "./avatar";
import { NoticeText } from "./notice-text";
import { EmptyState } from "./empty-state";

export interface BenchItem {
  /** What the PIN signs: a weighing, money he was given, or his new WhatsApp number. */
  subject: "weighingId" | "moneyId" | "numberChangeId";
  id: string;
  /** The big figure: a weight ("62.000", shown with g), an amount ("₹2,000.00") or a masked number. */
  figure: string | null;
  unit?: "g";
  what: string;
  lot: string;
  /** Under 18 and the guardian has not agreed: shown, but no OK. */
  guardianPending?: boolean;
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
  numberDone: string;
  numberKept: string;
  pinWrong: string;
  delete: string;
  tryAgain: string;
  samplePin?: string;
  noticeIntro?: string;
  noticeRead?: string;
  noticeChanged?: string;
  guardianWaiting?: string;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"] as const;

/**
 * PIN pad, then (before a first OK) the privacy notice, then what is waiting for this worker:
 * weighings, money he was given, a new number. The PIN is checked by the API with the notice and
 * with each OK or Problem; nothing is decided here.
 */
export function BenchPin({
  partyId,
  name,
  items,
  labels,
  backHref,
  notice,
}: {
  partyId: string;
  name: string;
  items: BenchItem[];
  labels: BenchLabels;
  backHref: string;
  /** Set when this person must read the notice before an OK. */
  notice?: Notice | null;
}) {
  const [pin, setPin] = useState("");
  const [noticeDone, setNoticeDone] = useState(false);
  const [noticeState, noticeAction, noticePending] = useActionState(async (prev: BenchNoticeState, form: FormData) => {
    const next = await readNoticeAtBench(prev, form);
    if (next?.read) setNoticeDone(true);
    if (next?.error === "BAD_PIN") setPin("");
    return next;
  }, null);
  const [results, setResults] = useState<Record<string, string>>({});
  const [state, formAction, pending] = useActionState(async (prev: BenchState, form: FormData) => {
    const next = await benchDecide(prev, form);
    if (next?.status) setResults((r) => ({ ...r, [next.id]: next.status! }));
    if (next?.error === "BAD_PIN") setPin("");
    return next;
  }, null);

  const unlocked = pin.length === 4;
  const press = (key: (typeof KEYS)[number]) => {
    if (key === "del") setPin((p) => p.slice(0, -1));
    else if (key) setPin((p) => (p.length < 4 ? p + key : p));
  };

  const back = (
    <p className="mt-8 text-center">
      <Link href={backHref} className="inline-flex min-h-12 items-center font-medium text-gold-deep hover:underline hover:underline-offset-4">
        {labels.back}
      </Link>
    </p>
  );

  if (!unlocked) {
    return (
      <div className="mx-auto w-full max-w-xs">
        <div className="flex flex-col items-center text-center">
          <Avatar name={name} id={partyId} className="size-14 text-xl" />
          <h1 className="mt-4 font-serif text-[28px] leading-tight">{labels.pinTitle}</h1>
          {state?.error === "BAD_PIN" || noticeState?.error === "BAD_PIN" ? <p className="mt-2 text-bad">{labels.pinWrong}</p> : null}
        </div>
        <div className="mt-6 flex justify-center gap-4" role="img" aria-label={`${pin.length} of 4`}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={cn("size-4 rounded-full transition-colors", i < pin.length ? "bg-ink" : "bg-surface-3")} />
          ))}
        </div>
        <div className="mt-8 grid grid-cols-3 gap-3">
          {KEYS.map((key, i) =>
            key === "" ? (
              <span key={i} />
            ) : (
              <button
                key={i}
                type="button"
                onClick={() => press(key)}
                aria-label={key === "del" ? labels.delete : key}
                className={cn(
                  "num flex h-16 items-center justify-center rounded-[20px] text-2xl font-medium transition-colors",
                  key === "del" ? "text-ink-2 hover:bg-surface-2 active:bg-surface-3" : "bg-surface hover:bg-surface-2 active:bg-surface-3",
                )}
              >
                {key === "del" ? <Delete className="size-6" /> : key}
              </button>
            ),
          )}
        </div>
        {labels.samplePin ? (
          <p className="mt-6 flex items-center justify-center gap-1.5 text-sm text-ink-2">
            <span aria-hidden className="size-1.5 rounded-full bg-gold" />
            {labels.samplePin}
          </p>
        ) : null}
        {back}
      </div>
    );
  }

  if (notice && !noticeDone) {
    const failed = noticeState?.error && noticeState.error !== "BAD_PIN" ? noticeState.error : null;
    return (
      <div className="mx-auto w-full max-w-lg">
        <div className="flex flex-col items-center text-center">
          <Avatar name={name} id={partyId} className="size-14 text-xl" />
          <h1 className="mt-4 font-serif text-[28px] leading-tight">{labels.noticeIntro}</h1>
        </div>
        {failed ? <p className="mt-4 text-center text-bad">{failed === "TEXT_CHANGED" ? labels.noticeChanged : labels.tryAgain}</p> : null}
        <article className="mt-6 rounded-[20px] bg-surface p-5 sm:p-6">
          <NoticeText lines={notice.lines} lang={notice.lang} />
        </article>
        <form action={noticeAction} className="mt-5">
          <input type="hidden" name="partyId" value={partyId} />
          <input type="hidden" name="pin" value={pin} />
          <input type="hidden" name="version" value={notice.version} />
          <input type="hidden" name="sha256" value={notice.sha256} />
          <input type="hidden" name="textLang" value={notice.lang} />
          <button disabled={noticePending} className="h-14 w-full rounded-full bg-ink text-lg font-semibold text-ground active:translate-y-px disabled:opacity-60">
            {labels.noticeRead}
          </button>
        </form>
        {back}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-lg">
      <div className="flex flex-col items-center text-center">
        <Avatar name={name} id={partyId} className="size-14 text-xl" />
        <h1 className="mt-4 font-serif text-[28px] leading-tight">{labels.waiting}</h1>
      </div>
      {items.length === 0 ? (
        <EmptyState art="chai" className="mt-6">
          {labels.nothingWaiting}
        </EmptyState>
      ) : null}
      {state?.error && state.error !== "BAD_PIN" ? <p className="mt-4 text-center text-bad">{labels.tryAgain}</p> : null}
      <ul className="mt-6 space-y-4">
        {items.map((item) => {
          const done = results[item.id];
          const good = done === "locked" || done === "confirmed";
          const doneText = done === "confirmed" ? labels.numberDone : done === "refused" ? labels.numberKept : good ? labels.locked : labels.problemSent;
          return (
            <li key={item.id} className="rounded-[20px] bg-surface p-5">
              <p className="text-ink-2">{item.what}</p>
              <p className="figure mt-2">
                {item.figure ? (
                  <span className="num whitespace-nowrap">
                    {item.figure}
                    {item.unit ? <span className="unit">{" "}{item.unit}</span> : null}
                  </span>
                ) : null}
              </p>
              <p className="mt-2 text-sm text-ink-2">{item.lot}</p>
              {done ? (
                <p role="status" className="mt-5 flex items-center gap-2 rounded-[14px] bg-surface-2 p-4 font-medium">
                  <span aria-hidden className={cn("size-2 rounded-full", good ? "bg-good" : "bg-bad")} />
                  {doneText}
                </p>
              ) : item.guardianPending ? (
                <p role="status" className="mt-5 flex items-center gap-2 rounded-[14px] bg-surface-2 p-4 font-medium">
                  <span aria-hidden className="size-2 shrink-0 rounded-full bg-watch" />
                  {labels.guardianWaiting}
                </p>
              ) : (
                <form action={formAction} className="mt-5 grid grid-cols-2 gap-3">
                  <input type="hidden" name="subject" value={item.subject} />
                  <input type="hidden" name="id" value={item.id} />
                  <input type="hidden" name="partyId" value={partyId} />
                  <input type="hidden" name="pin" value={pin} />
                  <button name="decision" value="ok" disabled={pending} className="h-14 rounded-full bg-ink text-lg font-semibold text-ground active:translate-y-px disabled:opacity-60">
                    {labels.ok}
                  </button>
                  <button
                    name="decision"
                    value="problem"
                    disabled={pending}
                    className="h-14 rounded-full bg-surface-2 text-lg font-semibold text-ink hover:bg-surface-3 disabled:opacity-60"
                  >
                    {labels.problem}
                  </button>
                </form>
              )}
            </li>
          );
        })}
      </ul>
      {back}
    </div>
  );
}
