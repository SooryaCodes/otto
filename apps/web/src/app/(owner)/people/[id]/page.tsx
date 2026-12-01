import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { forceNumber, proposeNumber, recordMoney } from "@/app/actions";
import { ApiProblem } from "@/components/otto/api-problem";
import { Grams } from "@/components/otto/grams";
import { Money } from "@/components/otto/money";
import { moneyTone } from "@/components/otto/money-mine";
import { Status } from "@/components/otto/status";
import { localeNames, pickLocale, type Locale } from "@/i18n/locales";
import { ApiError, type MoneyEntry, type MoneyLine, type SettlementPreview } from "@/lib/api";
import { formatDay } from "@/lib/format";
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
  const res = await load(() => orLogin(path, () => Promise.all([api.getParty(id), api.listMoney({ partyId: id }), api.settlementPreview(id), api.me()])));
  if (!res.ok) {
    if (res.error instanceof ApiError && res.error.status === 404) notFound();
    return <ApiProblem error={res.error} />;
  }
  const [person, entries, preview, me] = res.data;
  const locale = pickLocale(me.language);
  const m = await getTranslations({ locale, namespace: "money" });
  const done = typeof sp.done === "string" ? sp.done : null;
  const moneyError = typeof sp.merror === "string" ? sp.merror : null;
  const numberError = typeof sp.nerror === "string" ? sp.nerror : null;
  const today = todayIst();

  return (
    <div lang={locale} className="space-y-10">
      <div>
        <Link href="/board" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-gold-deep hover:underline hover:underline-offset-4">
          <ArrowLeft className="size-4" /> Today
        </Link>
        <header className="mt-2">
          <h1 className="title">{person.name}</h1>
          <p className="mt-2 text-ink-2">
            {[person.type === "specialist" ? "Specialist" : person.type === "shop" ? "Shop" : "Karigar", localeNames[person.language as Locale] ?? person.language, mask(person.whatsapp)].filter(Boolean).join(" · ")}
          </p>
        </header>
      </div>

      <section aria-label={m("owner.goldWith")} className="rounded-[20px] bg-gold-wash p-6">
        <p className="text-ink-2">{m("owner.goldWith")}</p>
        <p className="figure mt-3">
          <Grams value={person.balance.heldFine} />
        </p>
      </section>

      <div id="money" className="grid scroll-mt-6 grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <SettlementNow preview={preview} locale={locale} m={m} />
        {person.type !== "shop" ? (
          <GiveMoney partyId={person.id} today={today} m={m} done={done === "money"} error={moneyError} />
        ) : null}
      </div>

      <section aria-labelledby="given" className="rounded-[20px] bg-surface p-2 sm:p-3">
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

      <NumberCard partyId={person.id} whatsapp={person.whatsapp} pending={person.numberChange ?? null} m={m} done={done} error={numberError} />
    </div>
  );
}

function SettlementNow({ preview, locale, m }: { preview: SettlementPreview; locale: Locale; m: M }) {
  const line = (l: MoneyLine) => `${m(`kind.${l.kind}`)}, ${formatDay(l.date, locale)}`;
  const notCounted = [...preview.money.waiting, ...preview.money.disputed];
  return (
    <section aria-labelledby="settlement" className="rounded-[20px] bg-surface p-6">
      <h2 id="settlement" className="text-lg font-semibold">
        {m("owner.settlement")}
      </h2>
      <p className="mt-1 text-sm text-ink-2">{m("owner.settlementHint")}</p>
      <dl className="mt-5 space-y-3 text-[15px]">
        {preview.lines.length === 0 ? <p className="text-ink-2">{m("owner.noLabour")}</p> : null}
        {preview.lines.map((l) => (
          <div key={l.ref} className="flex items-baseline justify-between gap-3">
            <dt className="text-ink-2">{m("owner.labour", { ref: l.ref, item: l.item, weight: l.piece })}</dt>
            <dd>
              <Money text={l.labour} />
            </dd>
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
    <section aria-labelledby="give" className="rounded-[20px] bg-surface p-6">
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
                <span className="flex h-12 items-center justify-center rounded-full bg-surface-2 text-[15px] font-medium peer-checked:bg-surface-3 peer-checked:text-ink peer-focus-visible:ring-2 peer-focus-visible:ring-gold">
                  {m(`kind.${k}`)}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block">
          <span className="text-sm text-ink-2">{m("owner.amount")}</span>
          <input name="amount" required inputMode="decimal" autoComplete="off" placeholder="2000" className="num mt-1.5 h-13 w-full rounded-[14px] bg-surface-2 px-4 text-lg placeholder:text-ink-3" />
        </label>
        <label className="block">
          <span className="text-sm text-ink-2">{m("owner.date")}</span>
          <input name="date" type="date" defaultValue={today} max={today} className="mt-1.5 h-12 w-full rounded-[14px] bg-surface-2 px-4 text-base" />
        </label>
        <label className="block">
          <span className="text-sm text-ink-2">{m("owner.note")}</span>
          <input name="note" maxLength={200} autoComplete="off" placeholder={m("owner.notePlaceholder")} className="mt-1.5 h-12 w-full rounded-[14px] bg-surface-2 px-4 text-base placeholder:text-ink-3" />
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
        <p className="truncate text-sm text-ink-2">{[m(`kind.${e.kind}`), formatDay(e.date, locale), e.note].filter(Boolean).join(" · ")}</p>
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
    <section id="number" aria-labelledby="number-title" className="scroll-mt-6 rounded-[20px] bg-surface p-6">
      <h2 id="number-title" className="text-lg font-semibold">
        {m("owner.number")}
      </h2>
      <p className="num mt-2 text-xl font-semibold">{whatsapp || m("owner.noNumber")}</p>
      {pending ? (
        <Status tone="watch" className="mt-2 whitespace-normal">
          {m("owner.waitingNumber", { to: pending.to ?? "" })}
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
            <input name="whatsapp" required inputMode="tel" pattern="\+?[0-9 ]{8,16}" placeholder="+911000000000" autoComplete="off" className="num mt-1.5 h-12 w-full rounded-[14px] bg-surface-2 px-4 text-base placeholder:text-ink-3" />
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
              <textarea name="reason" required minLength={10} maxLength={500} rows={2} placeholder={m("owner.reasonPlaceholder")} className="mt-1.5 w-full resize-none rounded-[14px] bg-surface-2 p-4 text-base placeholder:text-ink-3" />
            </label>
            <button className="h-12 w-full rounded-full bg-surface-2 font-semibold text-bad hover:bg-surface-3">{m("owner.forceButton")}</button>
            <p className="text-sm text-ink-2">{m("owner.forceHint")}</p>
          </form>
        </details>
      ) : null}
    </section>
  );
}
