import { Lock } from "lucide-react";
import type { Metadata } from "next";
import { decideSettlement } from "@/app/actions";
import { Dual, dualInline } from "@/components/otto/dual";
import { Grams } from "@/components/otto/grams";
import { LangSwitcher } from "@/components/otto/lang-switcher";
import { Money } from "@/components/otto/money";
import { ScalePhoto } from "@/components/otto/scale-photo";
import { Status } from "@/components/otto/status";
import { pickLocale, type Locale } from "@/i18n/locales";
import { translators, type Translators } from "@/i18n/server";
import { ApiError, getApi, type AccountEntry, type Settlement } from "@/lib/api";
import { formatDay, karat } from "@/lib/format";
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
  const tEn = locale === "en" ? null : tr.en.account;
  const gloss = (key: Parameters<T>[0]) => (tEn ? tEn(key) : null);

  if (!res || !res.ok) {
    const invalid = !res || (res.error instanceof ApiError && res.error.status < 500 && res.error.code !== "NETWORK");
    return (
      <main lang={locale} className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-4 px-5 text-center">
        <Lock className="size-7 text-gold" aria-hidden />
        <p className="text-lg font-medium">{invalid ? c("linkInvalid") : c("tryAgain")}</p>
      </main>
    );
  }

  const account = res.data;
  const openLots = account.lots.filter((l) => l.status === "open");
  const waiting = account.settlements.filter((s) => s.status === "pending");
  const settled = account.settlements.filter((s) => s.status !== "pending");
  const errorCode = typeof sp.error === "string" ? sp.error : null;

  return (
    <main lang={locale} className="mx-auto w-full max-w-md px-5 pb-16">
      <div className="flex h-16 items-center justify-between gap-3">
        <p className="flex min-w-0 items-center gap-1.5 text-[13px] leading-tight text-ink-2">
          <Lock className="size-3.5 shrink-0" aria-hidden /> <span className="line-clamp-2">{c("secureLink")}</span>
        </p>
        <LangSwitcher current={locale} path="/a" query={{ t: token }} />
      </div>

      <header className="mt-4">
        <h1 className="title">{account.party.name}</h1>
        <p className="mt-1 text-ink-2">{dualInline(t("title"), gloss("title"))}</p>
      </header>

      <section aria-label={t("goldWithMe")} className="mt-6 rounded-[20px] bg-gold-wash p-5">
        <p className="text-ink-2">
          <Dual main={t("goldWithMe")} gloss={gloss("goldWithMe")} glossClassName="text-[13px]" />
        </p>
        <p className="figure mt-4">
          <Grams value={account.balance.heldFine} />
        </p>
        <p className="mt-2 text-sm text-ink-2">{c("pureGold")}</p>
        <dl className="mt-6 grid grid-cols-2 gap-4">
          <div>
            <dt className="text-sm text-ink-2">{t("given")}</dt>
            <dd className="mt-1 text-lg font-semibold">
              <Grams value={account.balance.issuedFine} />
            </dd>
          </div>
          <div>
            <dt className="text-sm text-ink-2">{t("returned")}</dt>
            <dd className="mt-1 text-lg font-semibold">
              <Grams value={account.balance.returnedFine} />
            </dd>
          </div>
        </dl>
      </section>

      {errorCode ? <p className="mt-4 rounded-[14px] bg-bad/10 p-4 text-bad">{c("tryAgain")}</p> : null}

      {waiting.length > 0 ? (
        <Section id="waiting" title={t("settlementStatus.pending")}>
          <ul className="space-y-4">
            {waiting.map((s) => (
              <SettlementCard key={s.id} s={s} token={token} locale={locale} t={t} tEn={tEn} />
            ))}
          </ul>
        </Section>
      ) : null}

      <Section id="lots" title={t("openLots")}>
        {openLots.length === 0 ? (
          <p className="rounded-[20px] bg-surface p-5 text-ink-2">{t("noOpenLots")}</p>
        ) : (
          <ul className="rounded-[20px] bg-surface p-2">
            {openLots.map((lot) => (
              <li key={lot.id} className="flex min-h-16 items-center justify-between gap-3 rounded-[14px] px-3 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{lot.item}</p>
                  <p className="text-sm text-ink-2">
                    {c("lot", { ref: lot.ref })} · {karat(lot.purityPpt)}
                    {lot.dueDate ? ` · ${c("due", { date: formatDay(lot.dueDate, locale) })}` : ""}
                  </p>
                </div>
                <Status tone={riskTone[lot.risk]}>{c(`risk.${lot.risk}`)}</Status>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section id="entries" title={t("entries")}>
        {account.entries.length === 0 ? (
          <p className="rounded-[20px] bg-surface p-5 text-ink-2">{t("noEntries")}</p>
        ) : (
          <ul className="rounded-[20px] bg-surface p-2">
            {account.entries.map((e) => (
              <Entry key={e.id} e={e} locale={locale} t={t} c={c} />
            ))}
          </ul>
        )}
      </Section>

      {settled.length > 0 ? (
        <Section id="settlements" title={t("settlements")}>
          <ul className="space-y-4">
            {settled.map((s) => (
              <SettlementCard key={s.id} s={s} token={token} locale={locale} t={t} tEn={tEn} />
            ))}
          </ul>
        </Section>
      ) : null}
    </main>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-8">
      <h2 id={id} className="mb-3 text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Entry({ e, locale, t, c }: { e: AccountEntry; locale: Locale; t: T; c: C }) {
  return (
    <li className="flex items-center gap-3 rounded-[14px] px-2 py-2.5">
      <a href={e.photoUrl} target="_blank" rel="noreferrer" className="shrink-0" aria-label={c("seePhoto")}>
        <ScalePhoto src={e.photoUrl} alt={t("photoAlt", { weight: e.weight ?? "" })} className="size-14" />
      </a>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline justify-between gap-3">
          <span className="text-lg font-semibold">
            <Grams value={e.weight} empty={c("notRead")} />
          </span>
          <span className="shrink-0 text-sm text-ink-2">{formatDay(e.createdAt.slice(0, 10), locale)}</span>
        </p>
        <p className="text-sm text-ink-2">{c(`direction.${e.direction}`)}</p>
        <Status tone={statusTone[e.status]} className="mt-1 whitespace-normal">
          {c(`status.${e.status}`)}
        </Status>
      </div>
    </li>
  );
}

function SettlementCard({ s, token, locale, t, tEn }: { s: Settlement; token: string; locale: Locale; t: T; tEn: T | null }) {
  const action = decideSettlement.bind(null, token, s.id);
  const en = (key: Parameters<T>[0]) => (tEn ? tEn(key) : null);
  return (
    <li className="rounded-[20px] bg-surface p-5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-lg font-semibold">{s.period}</p>
        <p className="truncate text-sm text-ink-2">{s.counterparty.name}</p>
      </div>
      <dl className="mt-4 space-y-2.5 text-[15px]">
        {s.lines.map((line) => (
          <div key={line.label} className="flex items-baseline justify-between gap-3">
            <dt className="text-ink-2" lang="en">
              {line.label}
            </dt>
            <dd>{line.weight ? <Grams value={line.weight} /> : <Money paise={line.amountPaise} text={line.amountText} />}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 rounded-[14px] bg-surface-2 px-4 py-3">
        <p className="text-sm text-ink-2">{dualInline(t("youReceive"), en("youReceive"))}</p>
        <Money paise={s.totalPaise} text={s.totalText} className="mt-1 block text-2xl font-semibold" />
      </div>

      {s.status === "pending" ? (
        <div className="mt-5 space-y-2">
          <form action={action}>
            <input type="hidden" name="decision" value="approve" />
            <input type="hidden" name="lang" value={locale} />
            <button className="min-h-14 w-full rounded-full bg-ink px-5 py-3 text-lg leading-snug font-semibold text-ground active:translate-y-px">
              {dualInline(t("approve"), en("approve"))}
            </button>
          </form>
          <details className="group">
            <summary className="flex min-h-12 items-center justify-center rounded-full px-5 py-2 text-center leading-snug font-semibold text-gold-deep hover:bg-surface-2">
              {dualInline(t("question"), en("question"))}
            </summary>
            <form action={action} className="mt-3 space-y-3">
              <input type="hidden" name="decision" value="question" />
              <input type="hidden" name="lang" value={locale} />
              <textarea
                name="note"
                rows={3}
                placeholder={t("questionPlaceholder")}
                className="w-full resize-none rounded-[14px] bg-surface-2 p-4 text-base placeholder:text-ink-3"
              />
              <button className="h-13 w-full rounded-full bg-surface-2 font-semibold hover:bg-surface-3">{t("send")}</button>
            </form>
          </details>
        </div>
      ) : (
        <Status tone={s.status === "approved" ? "good" : "watch"} className="mt-4">
          {t(`settlementStatus.${s.status}`)}
        </Status>
      )}
    </li>
  );
}
