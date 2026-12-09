import type { getTranslations } from "next-intl/server";
import { recordPayment } from "@/app/actions";
import { Money } from "@/components/otto/money";
import { moneyTone } from "@/components/otto/money-mine";
import { Status } from "@/components/otto/status";
import type { Locale } from "@/i18n/locales";
import type { OwnerSettlement, PaymentMode } from "@/lib/api";
import { formatDay } from "@/lib/format";

type M = Awaited<ReturnType<typeof getTranslations<"money">>>;

const MODES: PaymentMode[] = ["cash", "bank_transfer", "upi"];

/** Today in India, for the date field's default and its upper limit. */
export function todayIst(): string {
  return new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

/** Paid (he said OK), waiting for his OK, and left to pay, for a settlement he approved. */
export function PaidAndLeft({ s, m, left = true }: { s: OwnerSettlement; m: M; left?: boolean }) {
  if (!s.payment) return null;
  const p = s.payment;
  return (
    <dl className="grid grid-cols-2 gap-4">
      <div>
        <dt className="text-sm text-ink-2">{m("owner.paid")}</dt>
        <dd className="mt-0.5 text-lg font-semibold">
          <Money paise={p.paidPaise} text={p.paid} />
        </dd>
      </div>
      {left ? (
        <div>
          <dt className="text-sm text-ink-2">{m("owner.left")}</dt>
          <dd className="mt-0.5 text-lg font-semibold">
            <Money paise={p.leftPaise} text={p.left} />
          </dd>
        </div>
      ) : null}
      {p.waitingPaise > 0 ? (
        <p className="col-span-2 text-sm text-ink-2">
          {m("owner.waitingOk")}: <Money paise={p.waitingPaise} text={p.waiting} />
        </p>
      ) : null}
    </dl>
  );
}

/** Each payment against the settlement: amount, how, the day, its reference and TDS, and whether he said OK. */
export function PaymentList({ s, locale, m }: { s: OwnerSettlement; locale: Locale; m: M }) {
  const payments = s.payment?.payments ?? [];
  if (!payments.length) return <p className="text-ink-2">{m("owner.noPayments")}</p>;
  return (
    <ul className="space-y-1">
      {payments.map((e) => (
        <li key={e.id} className="flex min-h-14 items-center gap-4 rounded-[14px] py-2">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              <Money paise={e.amountPaise} text={e.amountText} />
            </p>
            <p className="text-sm break-words text-ink-2">
              {[e.mode ? m(`mode.${e.mode}`) : null, formatDay(e.date, locale), e.reference, e.tdsText ? `TDS ${e.tdsText}` : null].filter(Boolean).join(" · ")}
            </p>
          </div>
          <Status tone={moneyTone[e.status]}>{m(`owner.status.${e.status}`)}</Status>
        </li>
      ))}
    </ul>
  );
}

function paymentError(code: string, m: M): string {
  if (code === "AMOUNT" || code === "PAYMENT_INVALID") return m("owner.badAmount");
  if (code === "PAYMENT_MORE_THAN_LEFT") return m("owner.paymentTooMuch");
  if (code === "NOTHING_LEFT") return m("owner.nothingLeft");
  if (code === "SETTLEMENT_NOT_APPROVED") return m("owner.notApproved");
  return m("owner.failed");
}

/**
 * The owner records a payment against a settlement he approved: amount, how, the day, an optional bank
 * or UPI reference, and TDS only if he took it off. It waits for the karigar's OK like any money.
 */
export function PaymentForm({ s, back, m, done, error }: { s: OwnerSettlement; back: string; m: M; done: boolean; error: string | null }) {
  const today = todayIst();
  const open = s.payment?.openPaise ?? 0;
  return (
    <div id={`pay-${s.id}`} className="scroll-mt-6">
      {done ? (
        <p role="status" className="flex items-center gap-2 font-medium">
          <span aria-hidden className="size-2 rounded-full bg-watch" />
          {m("owner.paymentRecorded")}
        </p>
      ) : null}
      {error ? <p className="mt-3 rounded-[14px] bg-bad/10 p-3 text-bad">{paymentError(error, m)}</p> : null}
      {s.status !== "approved" ? (
        <p className="mt-3 text-ink-2">{m("owner.notApproved")}</p>
      ) : open <= 0 ? (
        <p className="mt-3 flex items-center gap-2 font-medium">
          <span aria-hidden className="size-2 rounded-full bg-good" />
          {s.payment && s.payment.leftPaise === 0 ? m("owner.allPaid") : m("owner.nothingLeft")}
        </p>
      ) : (
        <form action={recordPayment.bind(null, s.id, back)} className="mt-4 space-y-4">
          <input type="hidden" name="clientId" value={crypto.randomUUID()} />
          <label className="block">
            <span className="text-sm text-ink-2">{m("owner.amount")}</span>
            <input
              name="amount"
              required
              inputMode="decimal"
              autoComplete="off"
              placeholder={String(open / 100)}
              className="num mt-1.5 h-13 w-full rounded-[14px] bg-surface-2 px-4 text-lg placeholder:text-ink-hint"
            />
          </label>
          <fieldset>
            <legend className="text-sm text-ink-2">{m("owner.mode")}</legend>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {MODES.map((k) => (
                <label key={k} className="cursor-pointer">
                  <input type="radio" name="mode" value={k} defaultChecked={k === "cash"} className="peer sr-only" />
                  <span className="flex min-h-12 items-center justify-center rounded-full bg-surface-2 px-2 text-center text-[15px] leading-tight font-medium text-ink-2 peer-checked:bg-gold-wash peer-checked:font-semibold peer-checked:text-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold">
                    {m(`mode.${k}`)}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block">
            <span className="text-sm text-ink-2">{m("owner.date")}</span>
            <input name="date" type="date" defaultValue={today} max={today} className="mt-1.5 h-12 w-full rounded-[14px] bg-surface-2 px-4 text-base" />
          </label>
          <label className="block">
            <span className="text-sm text-ink-2">{m("owner.reference")}</span>
            <input name="reference" maxLength={60} autoComplete="off" placeholder="UTR 0001" className="num mt-1.5 h-12 w-full rounded-[14px] bg-surface-2 px-4 text-base placeholder:text-ink-hint" />
          </label>
          <label className="block">
            <span className="text-sm text-ink-2">{m("owner.tds")}</span>
            <input name="tds" inputMode="decimal" autoComplete="off" placeholder="0" className="num mt-1.5 h-12 w-full rounded-[14px] bg-surface-2 px-4 text-base placeholder:text-ink-hint" />
            <span className="mt-1 block text-sm text-ink-2">{m("owner.tdsHint")}</span>
          </label>
          <button className="min-h-13 w-full rounded-full bg-ink px-5 py-3 font-semibold text-ground active:translate-y-px">{m("owner.payButton")}</button>
          <p className="text-sm text-ink-2">{m("owner.recordHint")}</p>
        </form>
      )}
    </div>
  );
}
