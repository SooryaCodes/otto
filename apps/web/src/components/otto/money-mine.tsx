import { Banknote } from "lucide-react";
import type { getTranslations } from "next-intl/server";
import { DualLabel } from "@/components/otto/dual";
import { Money } from "@/components/otto/money";
import { Status } from "@/components/otto/status";
import type { Locale } from "@/i18n/locales";
import type { MoneyEntry, MoneyStatus } from "@/lib/api";
import { formatDay } from "@/lib/format";
import type { Tone } from "@/lib/labels";

type M = Awaited<ReturnType<typeof getTranslations<"money">>>;

export const moneyTone: Record<MoneyStatus, Tone> = { pending: "watch", locked: "good", disputed: "bad" };

/**
 * His advances, part payments and settlement payments on his own account: amount, what, when, and
 * whether he said OK. One still waiting carries "Check this", which opens its confirm page.
 */
export function MoneyMine({ entries, locale, m, title, mEn = null }: { entries: MoneyEntry[]; locale: Locale; m: M; title: React.ReactNode; mEn?: M | null }) {
  return (
    <section aria-labelledby="money" className="mt-8">
      <h2 id="money" className="mb-1 text-lg font-semibold">
        {title}
      </h2>
      <p className="mb-3 text-[15px] text-ink-2">{m("mine.hint")}</p>
      {entries.length === 0 ? (
        <p className="rounded-[20px] bg-surface p-5 text-ink-2">{m("mine.none")}</p>
      ) : (
        <ul className="rounded-[20px] bg-surface p-2">
          {entries.map((e) => (
            <li key={e.id} className="flex min-h-16 items-center gap-3 rounded-[14px] px-3 py-3">
              <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gold-wash text-gold-deep">
                <Banknote className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline justify-between gap-3">
                  <Money paise={e.amountPaise} text={e.amountText} className="text-lg font-semibold" />
                  <span className="shrink-0 text-sm text-ink-2">{formatDay(e.date, locale)}</span>
                </p>
                <p className="text-sm text-ink-2">{[m(`kind.${e.kind}`), e.mode ? m(`mode.${e.mode}`) : null, e.tdsText ? `TDS ${e.tdsText}` : null].filter(Boolean).join(" · ")}</p>
                <Status tone={moneyTone[e.status]} className="mt-1 whitespace-normal">
                  {m(`mine.status.${e.status}`)}
                </Status>
                {e.status === "pending" && e.confirmUrl ? (
                  <a href={e.confirmUrl} className="mt-2 inline-flex min-h-11 items-center rounded-full bg-ink px-5 py-1.5 leading-snug font-semibold text-ground">
                    <DualLabel main={m("mine.check")} english={mEn ? mEn("mine.check") : null} />
                  </a>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
