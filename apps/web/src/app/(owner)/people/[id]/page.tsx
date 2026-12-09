import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { forceNumber, proposeNumber, recordMoney, saveSilverRate } from "@/app/actions";
import { ApiProblem } from "@/components/otto/api-problem";
import { Grams } from "@/components/otto/grams";
import { Money } from "@/components/otto/money";
import { moneyTone } from "@/components/otto/money-mine";
import { PaidAndLeft, PaymentForm } from "@/components/otto/settlement-pay";
import { Status } from "@/components/otto/status";
import { localeEnglishNames, pickLocale, type Locale } from "@/i18n/locales";
import { ApiError, type MoneyEntry, type MoneyLine, type OwnerSettlement, type PartyDetail, type SettlementPreview } from "@/lib/api";
import { dayInIndia, formatDay, percentFromBp, rupees } from "@/lib/format";
import { load } from "@/lib/load";
import { orLogin, ownerApi } from "@/lib/session";

export const metadata: Metadata = { title: "Karigar" };

type M = Awaited<ReturnType<typeof getTranslations<"money">>>;

/** Today in India, for the date field's default and its upper limit. */
function todayIst(): string {
  return new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

const mask = (n: string | null | undefined) => (n ? `****${n.replace(/[^0-9]/g, "").slice(-4)}` : null);

/**
 * One karigar, for the owner: the gold he holds, what a settlement would pay him today with money
 * he signed for taken off line by line, and the form to give an advance. Also his WhatsApp number,
 * which changes only when he confirms.
 */
export default async function PersonPage({ params, searchParams }: PageProps<"/people/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const path = `/people/${id}`;
  const api = await ownerApi(path);
  const res = await load(() => orLogin(path, () => Promise.all([api.getParty(id), api.listMoney({ partyId: id }), api.settlementPreview(id), api.me(), api.listSettlements(id)])));
  if (!res.ok) {
    if (res.error instanceof ApiError && res.error.status === 404) notFound();
    return <ApiProblem error={res.error} />;
  }
  const [person, entries, preview, me, settlements] = res.data;
  const locale = pickLocale(me.language);
  const m = await getTranslations({ locale, namespace: "money" });
  const done = typeof sp.done === "string" ? sp.done : null;
  const moneyError = typeof sp.merror === "string" ? sp.merror : null;
  const numberError = typeof sp.nerror === "string" ? sp.nerror : null;
  const termsError = typeof sp.terror === "string" ? sp.terror : null;
  // A payment form answers for the settlement it was sent from (ps), so its message shows there only.
  const paidFor = typeof sp.ps === "string" ? sp.ps : null;
  const paymentError = typeof sp.perror === "string" ? sp.perror : null;
  const today = todayIst();

  return (
    <div lang={locale} className="space-y-8">
      <div>
        <Link href="/people" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-gold-deep hover:underline hover:underline-offset-4">
          <ArrowLeft className="size-4" /> People
        </Link>
        <header className="mt-2">
          <h1 className="title">{person.name}</h1>
          <p className="mt-2 text-ink-2">
            {[person.type === "specialist" ? "Specialist" : person.type === "shop" ? "Shop" : "Karigar", localeEnglishNames[person.language as Locale] ?? person.language].filter(Boolean).join(" · ")}
          </p>
        </header>
      </div>

      {/*
        Two stacks on wide screens, each card at its own height, so no card is stretched and no hole
        opens between them: his gold, the settlement and the money given on the left; giving money
        and his number on the right. On a phone the columns dissolve and the order is the reading order.
      */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="contents lg:flex lg:flex-col lg:gap-6">
          <section aria-label={m("owner.goldWith")} className="order-1 rounded-[20px] bg-gold-wash p-5 sm:p-6 lg:order-none">
            <p className="text-ink-2">{m("owner.goldWith")}</p>
            <p className="figure mt-3">
              <Grams value={person.balance.heldFine} />
            </p>
            <dl className="mt-6 grid grid-cols-2 gap-4 sm:max-w-sm">
              <div>
                <dt className="text-sm text-ink-2">{m("owner.givenPure")}</dt>
                <dd className="mt-0.5 text-lg font-semibold">
                  <Grams value={person.balance.issuedFine} />
                </dd>
              </div>
              <div>
                <dt className="text-sm text-ink-2">{m("owner.backPure")}</dt>
                <dd className="mt-0.5 text-lg font-semibold">
                  <Grams value={person.balance.returnedFine} />
                </dd>
              </div>
            </dl>
            {person.balance.lostFine && person.balance.lostFine !== "0.000" ? (
              <p className="mt-4 text-sm text-ink-2">
                {m("owner.lostInMaking")}{" "}
                <span className="font-semibold text-ink">
                  <Grams value={person.balance.lostFine} />
                </span>
              </p>
            ) : null}
            {/* Silver is its own account: shown apart, never added into the gold figure. */}
            {person.silver ? (
              <p className="mt-6 text-ink-2">
                {m("owner.silverWith")}{" "}
                <span className="font-semibold text-ink">
                  <Grams value={person.silver.heldFine} />
                </span>
              </p>
            ) : null}
          </section>

          <div id="money" className="order-2 scroll-mt-6 lg:order-none">
            <SettlementNow preview={preview} locale={locale} m={m} />
          </div>

          {settlements.length ? (
            <div className="order-2 lg:order-none">
              <Settlements list={settlements} path={path} locale={locale} m={m} paidFor={paidFor} done={done === "payment"} error={paymentError} />
            </div>
          ) : null}

          <section aria-labelledby="given" className="order-4 rounded-[20px] bg-surface p-2 sm:p-3 lg:order-none">
            <h2 id="given" className="px-3 pt-3 pb-2 text-lg font-semibold">
              {m("owner.entries")}
            </h2>
            {entries.length === 0 ? <p className="px-3 pb-4 text-ink-2">{m("owner.noEntries")}</p> : null}
            <ul>
              {entries.map((e) => (
                <EntryRow key={e.id} e={e} locale={locale} m={m} />
              ))}
            </ul>
          </section>
        </div>

        <div className="contents lg:flex lg:flex-col lg:gap-6">
          {person.type !== "shop" ? (
            <div className="order-3 lg:order-none">
              <GiveMoney partyId={person.id} today={today} m={m} done={done === "money"} error={moneyError} />
            </div>
          ) : null}
          {person.type !== "shop" ? (
            <div className="order-5 lg:order-none">
              <TermsCard person={person} m={m} done={done === "terms"} error={termsError} />
            </div>
          ) : null}
          <div className="order-5 lg:order-none">
            <NumberCard partyId={person.id} whatsapp={person.whatsapp} pending={person.numberChange ?? null} m={m} done={done} error={numberError} />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * His settlements, newest first. Once he approved one: paid (he said OK), what waits for his OK, and
 * left to pay, with the form to record a payment against it. Each opens on its own page too.
 */
function Settlements({ list, path, locale, m, paidFor, done, error }: { list: OwnerSettlement[]; path: string; locale: Locale; m: M; paidFor: string | null; done: boolean; error: string | null }) {
  return (
    <section aria-labelledby="settlements" className="rounded-[20px] bg-surface p-5 sm:p-6">
      <h2 id="settlements" className="text-lg font-semibold">
        {m("owner.settlements")}
      </h2>
      <ul className="mt-4 space-y-6">
        {list.slice(0, 5).map((s) => (
          <li key={s.id} className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <Link href={`/settlements/${encodeURIComponent(s.id)}`} className="font-semibold text-gold-deep hover:underline hover:underline-offset-4">
                {m("owner.settlementOf", { date: formatDay(dayInIndia(s.createdAt), locale) })}
              </Link>
              <Money text={s.net} className="text-lg font-semibold" />
            </div>
            <Status tone={s.status === "approved" ? "good" : s.status === "questioned" ? "bad" : "watch"}>{m(`owner.stStatus.${s.status}`)}</Status>
            <PaidAndLeft s={s} m={m} />
            {s.status === "approved" && s.payment && s.payment.openPaise > 0 ? (
              <details className="group" open={paidFor === s.id}>
                <summary className="inline-flex min-h-12 cursor-pointer items-center rounded-full bg-surface-2 px-5 font-semibold hover:bg-surface-3">{m("owner.recordPayment")}</summary>
                <PaymentForm s={s} back={path} m={m} done={done && paidFor === s.id} error={paidFor === s.id ? error : null} />
              </details>
            ) : done && paidFor === s.id ? (
              <PaymentForm s={s} back={path} m={m} done error={null} />
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** His terms, as Otto settles them: gold labour, silver labour (its own rate), wastage and payment days. */
function TermsCard({ person, m, done, error }: { person: PartyDetail; m: M; done: boolean; error: string | null }) {
  const t = person.terms;
  const silver = t.silverLabourPaisePerGram ?? null;
  return (
    <section id="terms" aria-labelledby="terms-title" className="scroll-mt-6 rounded-[20px] bg-surface p-5 sm:p-6">
      <h2 id="terms-title" className="text-lg font-semibold">
        {m("owner.terms")}
      </h2>
      <dl className="mt-4 space-y-3 text-[15px]">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-ink-2">{m("owner.labourGold")}</dt>
          <dd className="num">{m("owner.perGram", { amount: rupees(t.labourPaisePerGram) })}</dd>
        </div>
        {silver == null ? (
          <div>
            <dt className="text-ink-2">{m("owner.labourSilver")}</dt>
            <dd className="mt-1">
              <Status tone="watch" className="whitespace-normal">
                {m("owner.silverNotSet")}
              </Status>
            </dd>
          </div>
        ) : (
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-ink-2">{m("owner.labourSilver")}</dt>
            <dd className="num">{m("owner.perGram", { amount: rupees(silver) })}</dd>
          </div>
        )}
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-ink-2">{m("owner.wastage")}</dt>
          <dd className="num">{percentFromBp(t.wastageBp)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-ink-2">{m("owner.paymentDays")}</dt>
          <dd>{m("owner.days", { n: t.paymentDays })}</dd>
        </div>
      </dl>
      {done ? (
        <p role="status" className="mt-3 font-medium">
          {m("owner.rateSaved")}
        </p>
      ) : null}
      {error ? <p className="mt-3 rounded-[14px] bg-bad/10 p-3 text-bad">{error === "RATE" ? m("owner.badRate") : m("owner.failed")}</p> : null}
      <details className="mt-4" open={!!error}>
        <summary className="inline-flex min-h-12 cursor-pointer items-center rounded-full bg-surface-2 px-5 font-semibold hover:bg-surface-3">{silver == null ? m("owner.setSilver") : m("owner.changeSilver")}</summary>
        <form action={saveSilverRate.bind(null, person.id)} className="mt-3 space-y-3">
          <label className="block">
            <span className="text-sm text-ink-2">{m("owner.silverRate")}</span>
            <input name="rate" required inputMode="decimal" autoComplete="off" placeholder={silver == null ? "15" : String(silver / 100)} className="num mt-1.5 h-12 w-full rounded-[14px] bg-surface-2 px-4 text-base placeholder:text-ink-hint" />
          </label>
          <button className="h-12 w-full rounded-full bg-surface-2 font-semibold hover:bg-surface-3">{m("owner.saveRate")}</button>
          <p className="text-sm text-ink-2">{m("owner.rateHint")}</p>
        </form>
      </details>
    </section>
  );
}

function SettlementNow({ preview, locale, m }: { preview: SettlementPreview; locale: Locale; m: M }) {
  const line = (l: MoneyLine) => `${m(`kind.${l.kind}`)}, ${formatDay(l.date, locale)}`;
  const notCounted = [...preview.money.waiting, ...preview.money.disputed];
  return (
    <section aria-labelledby="settlement" className="rounded-[20px] bg-surface p-5 sm:p-6">
      <h2 id="settlement" className="text-lg font-semibold">
        {m("owner.settlement")}
      </h2>
      <p className="mt-1 text-sm text-ink-2">{m("owner.settlementHint")}</p>
      <dl className="mt-5 space-y-3 text-[15px]">
        {preview.lines.length === 0 ? <p className="text-ink-2">{m("owner.noLabour")}</p> : null}
        {preview.lines.map((l) => (
          <div key={l.ref} className="flex items-baseline justify-between gap-3">
            <dt className="text-ink-2">{m("owner.labour", { ref: l.ref, item: l.item, weight: l.piece })}</dt>
            <dd>{l.labourMissing ? <Status tone="watch">{m("owner.noRate")}</Status> : <Money text={l.labour} />}</dd>
          </div>
        ))}
        {preview.money.lines.map((l) => (
          <div key={l.id} className="flex items-baseline justify-between gap-3">
            <dt className="text-ink-2">{line(l)}</dt>
            <dd>
              <Money text={l.amountText} />
            </dd>
          </div>
        ))}
      </dl>
      {preview.silverLabourMissing ? (
        <p className="mt-4 text-sm text-ink-2">
          {m("owner.silverMissing")}{" "}
          <a href="#terms" className="font-medium text-gold-deep hover:underline hover:underline-offset-4">
            {m("owner.setSilver")}
          </a>
        </p>
      ) : null}
      <div className="mt-5 rounded-[14px] bg-surface-2 px-4 py-3">
        <p className="text-sm text-ink-2">{preview.netPaise < 0 ? m("owner.givenAhead") : m("owner.toPay")}</p>
        <Money paise={Math.abs(preview.netPaise)} className="mt-1 block text-2xl font-semibold" />
      </div>
      {notCounted.length ? (
        <div className="mt-4">
          <p className="text-sm text-ink-2">{m("owner.notCounted")}</p>
          <dl className="mt-2 space-y-1.5 text-[15px]">
            {notCounted.map((l) => (
              <div key={l.id} className="flex items-baseline justify-between gap-3">
                <dt className="text-ink-2">{line(l)}</dt>
                <dd className="text-ink-2">
                  <Money paise={l.amountPaise} />
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
    </section>
  );
}

function GiveMoney({ partyId, today, m, done, error }: { partyId: string; today: string; m: M; done: boolean; error: string | null }) {
  const action = recordMoney.bind(null, partyId);
  return (
    <section aria-labelledby="give" className="rounded-[20px] bg-surface p-5 sm:p-6">
      <h2 id="give" className="text-lg font-semibold">
        {m("owner.give")}
      </h2>
      {done ? (
        <p role="status" className="mt-3 flex items-center gap-2 font-medium">
          <span aria-hidden className="size-2 rounded-full bg-watch" />
          {m("owner.recorded")}
        </p>
      ) : null}
      {error ? <p className="mt-3 rounded-[14px] bg-bad/10 p-3 text-bad">{error === "AMOUNT" || error === "MONEY_INVALID" ? m("owner.badAmount") : m("owner.failed")}</p> : null}
      <form action={action} className="mt-4 space-y-4">
        <input type="hidden" name="clientId" value={crypto.randomUUID()} />
        <fieldset>
          <legend className="text-sm text-ink-2">{m("owner.what")}</legend>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {(["advance", "part_payment"] as const).map((k) => (
              <label key={k} className="cursor-pointer">
                <input type="radio" name="kind" value={k} defaultChecked={k === "advance"} className="peer sr-only" />
                <span className="flex h-12 items-center justify-center rounded-full bg-surface-2 text-[15px] font-medium text-ink-2 peer-checked:bg-gold-wash peer-checked:font-semibold peer-checked:text-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold">
                  {m(`kind.${k}`)}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block">
          <span className="text-sm text-ink-2">{m("owner.amount")}</span>
          <input name="amount" required inputMode="decimal" autoComplete="off" placeholder="2000" className="num mt-1.5 h-13 w-full rounded-[14px] bg-surface-2 px-4 text-lg placeholder:text-ink-hint" />
        </label>
        <label className="block">
          <span className="text-sm text-ink-2">{m("owner.date")}</span>
          <input name="date" type="date" defaultValue={today} max={today} className="mt-1.5 h-12 w-full rounded-[14px] bg-surface-2 px-4 text-base" />
        </label>
        <label className="block">
          <span className="text-sm text-ink-2">{m("owner.note")}</span>
          <input name="note" maxLength={200} autoComplete="off" placeholder={m("owner.notePlaceholder")} className="mt-1.5 h-12 w-full rounded-[14px] bg-surface-2 px-4 text-base placeholder:text-ink-hint" />
        </label>
        <button className="min-h-13 w-full rounded-full bg-ink px-5 py-3 font-semibold text-ground active:translate-y-px">{m("owner.record")}</button>
        <p className="text-sm text-ink-2">{m("owner.recordHint")}</p>
      </form>
    </section>
  );
}

function EntryRow({ e, locale, m }: { e: MoneyEntry; locale: Locale; m: M }) {
  return (
    <li className="flex min-h-16 items-center gap-4 rounded-[14px] px-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          <Money paise={e.amountPaise} text={e.amountText} />
        </p>
        <p className="text-sm text-ink-2">{[m(`kind.${e.kind}`), e.mode ? m(`mode.${e.mode}`) : null, formatDay(e.date, locale), e.note].filter(Boolean).join(" · ")}</p>
        {e.status === "disputed" && e.disputeNote ? <p className="mt-0.5 text-sm break-words text-bad">&ldquo;{e.disputeNote}&rdquo;</p> : null}
      </div>
      <Status tone={moneyTone[e.status]}>{m(`owner.status.${e.status}`)}</Status>
    </li>
  );
}

function NumberCard({
  partyId,
  whatsapp,
  pending,
  m,
  done,
  error,
}: {
  partyId: string;
  whatsapp: string;
  pending: { to: string | null } | null;
  m: M;
  done: string | null;
  error: string | null;
}) {
  return (
    <section id="number" aria-labelledby="number-title" className="scroll-mt-6 rounded-[20px] bg-surface p-5 sm:p-6">
      <h2 id="number-title" className="text-lg font-semibold">
        {m("owner.number")}
      </h2>
      {whatsapp ? (
        // Masked here as in every other place; the full number only when asked for.
        <details className="group mt-2">
          <summary className="flex min-h-11 items-center justify-between gap-3">
            <span className="num text-xl font-semibold group-open:hidden">{mask(whatsapp)}</span>
            <span className="num hidden text-xl font-semibold group-open:inline">{whatsapp}</span>
            <span className="text-sm font-medium text-gold-deep">
              <span className="group-open:hidden">{m("owner.showNumber")}</span>
              <span className="hidden group-open:inline">{m("owner.hideNumber")}</span>
            </span>
          </summary>
        </details>
      ) : (
        <p className="mt-2 text-xl font-semibold">{m("owner.noNumber")}</p>
      )}
      {pending ? (
        <Status tone="watch" className="mt-2 whitespace-normal">
          {m("owner.waitingNumber", { to: mask(pending.to) ?? "" })}
        </Status>
      ) : null}
      {done === "number" || done === "forced" ? (
        <p role="status" className="mt-3 font-medium">
          {done === "number" ? m("owner.numberAsked") : m("owner.numberForced")}
        </p>
      ) : null}
      {error ? <p className="mt-3 rounded-[14px] bg-bad/10 p-3 text-bad">{error === "REASON_TOO_SHORT" ? m("owner.forceHint") : m("owner.failed")}</p> : null}

      <details className="mt-4">
        <summary className="inline-flex min-h-12 cursor-pointer items-center rounded-full bg-surface-2 px-5 font-semibold hover:bg-surface-3">{m("owner.changeNumber")}</summary>
        <form action={proposeNumber.bind(null, partyId)} className="mt-3 max-w-md space-y-3">
          <label className="block">
            <span className="text-sm text-ink-2">{m("owner.newNumber")}</span>
            <input name="whatsapp" required inputMode="tel" pattern="\+?[0-9 ]{8,16}" placeholder="+911000000000" autoComplete="off" className="num mt-1.5 h-12 w-full rounded-[14px] bg-surface-2 px-4 text-base placeholder:text-ink-hint" />
          </label>
          <button className="h-12 w-full rounded-full bg-surface-2 font-semibold hover:bg-surface-3">{m("owner.propose")}</button>
          <p className="text-sm text-ink-2">{m("owner.proposeHint")}</p>
        </form>
      </details>

      {pending ? (
        <details className="mt-3">
          <summary className="inline-flex min-h-12 cursor-pointer items-center rounded-full px-5 font-semibold text-gold-deep hover:bg-surface-2">{m("owner.force")}</summary>
          <form action={forceNumber.bind(null, partyId)} className="mt-3 max-w-md space-y-3">
            <label className="block">
              <span className="text-sm text-ink-2">{m("owner.reason")}</span>
              <textarea name="reason" required minLength={10} maxLength={500} rows={2} placeholder={m("owner.reasonPlaceholder")} className="mt-1.5 w-full resize-none rounded-[14px] bg-surface-2 p-4 text-base placeholder:text-ink-hint" />
            </label>
            <button className="h-12 w-full rounded-full bg-surface-2 font-semibold text-bad hover:bg-surface-3">{m("owner.forceButton")}</button>
            <p className="text-sm text-ink-2">{m("owner.forceHint")}</p>
          </form>
        </details>
      ) : null}
    </section>
  );
}
