import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiProblem } from "@/components/otto/api-problem";
import { Money } from "@/components/otto/money";
import { PaidAndLeft, PaymentForm, PaymentList } from "@/components/otto/settlement-pay";
import { Status } from "@/components/otto/status";
import { pickLocale } from "@/i18n/locales";
import { ApiError, type MoneyLine } from "@/lib/api";
import { dayInIndia, formatDay } from "@/lib/format";
import { load } from "@/lib/load";
import { orLogin, ownerApi } from "@/lib/session";

export const metadata: Metadata = { title: "Settlement" };

/**
 * One settlement, for the owner: what it pays him, and once he approved it, what has been paid (he said
 * OK to it), what waits for his OK and what is left, with the form to record the next payment.
 */
export default async function SettlementPage({ params, searchParams }: PageProps<"/settlements/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const path = `/settlements/${id}`;
  const api = await ownerApi(path);
  const res = await load(() =>
    orLogin(path, async () => {
      const s = await api.getSettlement(id);
      const [person, me] = await Promise.all([api.getParty(s.partyId), api.me()]);
      return { s, person, me };
    }),
  );
  if (!res.ok) {
    if (res.error instanceof ApiError && res.error.status === 404) notFound();
    return <ApiProblem error={res.error} />;
  }
  const { s, person, me } = res.data;
  const locale = pickLocale(me.language);
  const m = await getTranslations({ locale, namespace: "money" });
  const moneyLine = (l: MoneyLine) => `${m(`kind.${l.kind}`)}, ${formatDay(l.date, locale)}`;

  return (
    <div lang={locale} className="space-y-8">
      <div>
        <Link href={`/people/${encodeURIComponent(person.id)}`} className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-gold-deep hover:underline hover:underline-offset-4">
          <ArrowLeft className="size-4" /> {m("owner.back", { name: person.name })}
        </Link>
        <header className="mt-2">
          <h1 className="title">{m("owner.settlementOf", { date: formatDay(dayInIndia(s.createdAt), locale) })}</h1>
          <p className="mt-2 text-ink-2">{person.name}</p>
        </header>
      </div>

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="flex flex-col gap-6">
          <section aria-label={m("owner.left")} className="rounded-[20px] bg-gold-wash p-5 sm:p-6">
            <p className="text-ink-2">{s.payment ? m("owner.left") : m("owner.net")}</p>
            <p className="figure mt-3">
              <Money paise={s.payment ? s.payment.leftPaise : s.netPaise} text={s.payment ? s.payment.left : s.net} />
            </p>
            <Status tone={s.status === "approved" ? "good" : s.status === "questioned" ? "bad" : "watch"} className="mt-3">
              {m(`owner.stStatus.${s.status}`)}
            </Status>
            {s.payment ? (
              <div className="mt-5">
                <PaidAndLeft s={s} m={m} left={false} />
              </div>
            ) : null}
          </section>

          <section aria-labelledby="lines" className="rounded-[20px] bg-surface p-5 sm:p-6">
            <h2 id="lines" className="text-lg font-semibold">
              {m("owner.net")}
            </h2>
            <dl className="mt-4 space-y-3 text-[15px]">
              {s.lines.map((l) => (
                <div key={l.ref} className="flex items-baseline justify-between gap-3">
                  <dt className="text-ink-2">{m("owner.labour", { ref: l.ref, item: l.item, weight: l.piece })}</dt>
                  <dd>{l.labourMissing ? <Status tone="watch">{m("owner.noRate")}</Status> : <Money text={l.labour} />}</dd>
                </div>
              ))}
              {s.money.lines.map((l) => (
                <div key={l.id} className="flex items-baseline justify-between gap-3">
                  <dt className="text-ink-2">{moneyLine(l)}</dt>
                  <dd>
                    <Money text={l.amountText} />
                  </dd>
                </div>
              ))}
            </dl>
            {s.silverLabourMissing ? <p className="mt-4 text-sm text-ink-2">{m("owner.silverMissing")}</p> : null}
            <div className="mt-5 rounded-[14px] bg-surface-2 px-4 py-3">
              <p className="text-sm text-ink-2">{s.netPaise < 0 ? m("owner.givenAhead") : m("owner.toPay")}</p>
              <Money paise={Math.abs(s.netPaise)} className="mt-1 block text-2xl font-semibold" />
            </div>
          </section>
        </div>

        <div className="flex flex-col gap-6">
          <section aria-labelledby="pay" className="rounded-[20px] bg-surface p-5 sm:p-6">
            <h2 id="pay" className="text-lg font-semibold">
              {m("owner.recordPayment")}
            </h2>
            <PaymentForm s={s} back={path} m={m} done={sp.done === "payment"} error={typeof sp.perror === "string" ? sp.perror : null} />
          </section>
          <section aria-labelledby="payments" className="rounded-[20px] bg-surface p-5 sm:p-6">
            <h2 id="payments" className="mb-3 text-lg font-semibold">
              {m("owner.paymentsTitle")}
            </h2>
            <PaymentList s={s} locale={locale} m={m} />
          </section>
        </div>
      </div>
    </div>
  );
}
