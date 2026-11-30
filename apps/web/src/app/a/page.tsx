import { Lock } from "lucide-react";
import type { Metadata } from "next";
import { decideSettlement } from "@/app/actions";
import { Dual, dualInline } from "@/components/otto/dual";
import { Grams } from "@/components/otto/grams";
import { LangSwitcher } from "@/components/otto/lang-switcher";
import { Money } from "@/components/otto/money";
import { Pill } from "@/components/otto/pill";
import { ScalePhoto } from "@/components/otto/scale-photo";
import { pickLocale, type Locale } from "@/i18n/locales";
import { translators, type Translators } from "@/i18n/server";
import { ApiError, getApi, type AccountEntry, type Confirmation, type Settlement } from "@/lib/api";
import { formatDate, formatDay, karat } from "@/lib/format";
import { riskTone, statusTone } from "@/lib/labels";
import { load } from "@/lib/load";

export const metadata: Metadata = { title: "My account", robots: { index: false } };

type T = Translators["account"];
type C = Translators["common"];

export default async function AccountPage({ searchParams }: PageProps<"/a">) {
  const sp = await searchParams;
  const token = typeof sp.t === "string" ? sp.t : "";
  const res = token ? await load(() => getApi().getAccount(token)) : null;
  const locale = pickLocale(sp.lang, res?.ok ? res.data.party.language : null);
  const tr = await translators(locale);
  const { account: t, common: c } = tr;
  const tEn = tr.en.account;
  const gloss = (key: Parameters<typeof tEn>[0]) => (locale === "en" ? null : tEn(key));

  if (!res || !res.ok) {
    const invalid = !res || (res.error instanceof ApiError && res.error.status < 500 && res.error.code !== "NETWORK");
    return (
      <main lang={locale} className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
        <Lock className="size-6 text-gold" aria-hidden />
        <p className="text-lg font-medium">{invalid ? c("linkInvalid") : c("tryAgain")}</p>
      </main>
    );
  }

  const account = res.data;
  const openLots = account.lots.filter((l) => l.status === "open");
  const errorCode = typeof sp.error === "string" ? sp.error : null;

  return (
    <main lang={locale} className="mx-auto w-full max-w-md pb-16">
      <header className="bg-sand px-4 pt-5 pb-6">
        <div className="flex items-start justify-between gap-3">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Lock className="size-3.5" aria-hidden /> {c("secureLink")}
          </p>
          <LangSwitcher current={locale} path="/a" query={{ t: token }} className="max-w-[60%]" />
        </div>
        <h1 className="mt-4 text-3xl font-bold tracking-tight">
          <Dual main={t("title")} gloss={gloss("title")} glossClassName="text-base" />
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("subtitle", { name: account.party.name })}</p>

        <div className="mt-5">
          <p className="text-sm text-muted-foreground">
            <Dual main={t("goldWithMe")} gloss={gloss("goldWithMe")} glossClassName="text-xs" />
          </p>
          <p className="mt-1 text-4xl font-semibold">
            <Grams value={account.balance.heldFine} />
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{c("pureGold")}</p>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-muted-foreground">{t("given")}</dt>
            <dd className="mt-0.5 font-medium">
              <Grams value={account.balance.issuedFine} />
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("returned")}</dt>
            <dd className="mt-0.5 font-medium">
              <Grams value={account.balance.returnedFine} />
            </dd>
          </div>
        </dl>
      </header>

      {errorCode ? <p className="mx-4 mt-4 rounded-lg bg-alert/10 p-3 text-sm text-alert">{c("tryAgain")}</p> : null}

      <section aria-labelledby="lots" className="px-4 pt-6">
        <h2 id="lots" className="text-lg font-semibold">
          <Dual main={t("openLots")} gloss={gloss("openLots")} />
        </h2>
        {openLots.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">{t("noOpenLots")}</p>
        ) : (
          <ul className="mt-2 divide-y">
            {openLots.map((lot) => (
              <li key={lot.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{lot.item}</p>
                  <p className="text-sm text-muted-foreground">
                    {c("lot", { ref: lot.ref })} · {karat(lot.purityPpt)}
                    {lot.dueDate ? ` · ${c("due", { date: formatDay(lot.dueDate, locale) })}` : ""}
                  </p>
                </div>
                <Pill tone={riskTone[lot.risk]}>{c(`risk.${lot.risk}`)}</Pill>
              </li>
            ))}
          </ul>
        )}
      </section>

      {account.settlements.length > 0 ? (
        <section aria-labelledby="settlements" className="px-4 pt-8">
          <h2 id="settlements" className="text-lg font-semibold">
            <Dual main={t("settlements")} gloss={gloss("settlements")} />
          </h2>
          <ul className="mt-3 space-y-4">
            {account.settlements.map((s) => (
              <SettlementCard key={s.id} s={s} token={token} locale={locale} t={t} tEn={locale === "en" ? null : tEn} />
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="entries" className="px-4 pt-8">
        <h2 id="entries" className="text-lg font-semibold">
          <Dual main={t("entries")} gloss={gloss("entries")} />
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("entriesHint")}</p>
        {account.entries.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{t("noEntries")}</p>
        ) : (
          <ul className="mt-3 divide-y">
            {account.entries.map((e) => (
              <Entry key={e.id} e={e} locale={locale} t={t} c={c} />
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

function confirmedNames(list: Confirmation[], c: C): string {
  // The running API sends { side, via } without names: giver is the workshop, receiver is the karigar reading this page.
  const names = list.filter((x) => x.decision === "ok").map((x) => x.name ?? (x.side === "giver" ? c("channel.owner") : c("you")));
  return [...new Set(names)].join(", ");
}

function Entry({ e, locale, t, c }: { e: AccountEntry; locale: Locale; t: T; c: C }) {
  const names = confirmedNames(e.confirmations, c);
  return (
    <li className="flex gap-3 py-3">
      <a href={e.photoUrl} target="_blank" rel="noreferrer" className="shrink-0" aria-label={c("seePhoto")}>
        <ScalePhoto src={e.photoUrl} alt={t("photoAlt", { weight: e.weight ?? "" })} className="size-16" />
      </a>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium">{c(`direction.${e.direction}`)}</p>
          <span className="text-base font-semibold">
            <Grams value={e.weight} empty={c("notRead")} />
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          {c("lot", { ref: e.lot.ref })} · {e.lot.item} · {c(`kind.${e.kind}`)}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{t("weighedOn", { date: formatDate(e.createdAt.slice(0, 10), locale) })}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <Pill tone={statusTone[e.status]}>{c(`status.${e.status}`)}</Pill>
          {names ? <span className="text-xs text-muted-foreground">{t("confirmedBy", { names })}</span> : null}
        </div>
      </div>
    </li>
  );
}

function SettlementCard({ s, token, locale, t, tEn }: { s: Settlement; token: string; locale: Locale; t: T; tEn: T | null }) {
  const action = decideSettlement.bind(null, token, s.id);
  const en = (key: Parameters<T>[0]) => (tEn ? tEn(key) : null);
  return (
    <li className="rounded-2xl border bg-card p-4">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-semibold">{s.period}</p>
        <p className="text-sm font-medium text-gold">{s.counterparty.name}</p>
      </div>
      {s.status === "pending" ? <p className="mt-1 text-sm text-muted-foreground">{t("settlementCheck")}</p> : null}
      <ul className="mt-3 divide-y text-sm">
        {s.lines.map((line) => (
          <li key={line.label} className="flex items-baseline justify-between gap-3 py-2">
            <span className="text-muted-foreground" lang="en">
              {line.label}
            </span>
            {line.weight ? <Grams value={line.weight} /> : <Money paise={line.amountPaise} text={line.amountText} />}
          </li>
        ))}
        <li className="flex items-baseline justify-between gap-3 py-2 font-semibold">
          <span>{dualInline(t("youReceive"), en("youReceive"))}</span>
          <Money paise={s.totalPaise} text={s.totalText} />
        </li>
      </ul>

      {s.status === "pending" ? (
        <div className="mt-4 space-y-2">
          <form action={action}>
            <input type="hidden" name="decision" value="approve" />
            <input type="hidden" name="lang" value={locale} />
            <button className="h-14 w-full rounded-full bg-ink text-lg font-semibold text-ivory">{dualInline(t("approve"), en("approve"))}</button>
          </form>
          <details>
            <summary className="flex h-12 cursor-pointer list-none items-center justify-center font-semibold text-gold">{dualInline(t("question"), en("question"))}</summary>
            <form action={action} className="mt-2 space-y-2">
              <input type="hidden" name="decision" value="question" />
              <input type="hidden" name="lang" value={locale} />
              <textarea name="note" rows={3} placeholder={t("questionPlaceholder")} className="w-full rounded-lg border bg-background p-3 text-base" />
              <button className="h-12 w-full rounded-full border border-ink/20 font-semibold">{t("send")}</button>
            </form>
          </details>
        </div>
      ) : (
        <p className="mt-3 text-sm font-medium">{t(`settlementStatus.${s.status}`)}</p>
      )}
    </li>
  );
}
