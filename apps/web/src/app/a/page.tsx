import { Download, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { addAwayDays, confirmAwayDays, decideSettlement, setVoiceReceipts, shareRecord, stopSharing, takeOffAwayDays } from "@/app/actions";
import { LinkBar } from "@/components/otto/link-bar";
import { ComplaintsPart, GuardianCard, NoticeFirst, WhatsAppPart, accountErrorText, noticeHref } from "@/components/otto/account-trust";
import { Art } from "@/components/otto/art";
import { HelpButton } from "@/components/otto/help-button";
import { helpCopy } from "@/i18n/help";
import { KarigarDisputeNote, type DisputeWords } from "@/components/otto/dispute";
import { Dual, dualInline, DualLabel } from "@/components/otto/dual";
import { EmptyState } from "@/components/otto/empty-state";
import { Grams } from "@/components/otto/grams";
import { LangSwitcher } from "@/components/otto/lang-switcher";
import { Money } from "@/components/otto/money";
import { MoneyMine } from "@/components/otto/money-mine";
import { ScalePhoto } from "@/components/otto/scale-photo";
import { Status } from "@/components/otto/status";
import { WeighingFacts, type FactLabels } from "@/components/otto/weighing-facts";
import { touchWords } from "@/i18n/touch";
import { pickLocale, type Locale } from "@/i18n/locales";
import { translators, type Translators } from "@/i18n/server";
import { ApiError, getApi, type AccountEntry, type AwayPeriod, type Consent, type Settlement, type ShownText } from "@/lib/api";
import { formatDate, formatDay, karat, todayInIndia } from "@/lib/format";
import { riskTone, statusTone } from "@/lib/labels";
import { load } from "@/lib/load";

export const metadata: Metadata = { title: "My account", robots: { index: false } };

type T = Translators["account"];
type C = Translators["common"];
type M = Awaited<ReturnType<typeof getTranslations<"money">>>;

export default async function AccountPage({ searchParams }: PageProps<"/a">) {
  const sp = await searchParams;
  const token = typeof sp.t === "string" ? sp.t : "";
  const res = token ? await load(() => getApi().getAccount(token)) : null;
  const locale = pickLocale(sp.lang, res?.ok ? res.data.party.language : null);
  const tr = await translators(locale);
  const { account: t, common: c } = tr;
  const tEn = locale === "en" ? null : tr.en.account;
  const touch = await touchWords(locale);
  const gloss = (key: Parameters<T>[0]) => (tEn ? tEn(key) : null);
  const m = await getTranslations({ locale, namespace: "money" });
  const mEn = locale === "en" ? null : await getTranslations({ locale: "en", namespace: "money" });
  // A weighing in dispute says so, with its step; an agreed one waiting for him has its button.
  const dw = await getTranslations({ locale, namespace: "disputes" });
  const dwEn = locale === "en" ? null : await getTranslations({ locale: "en", namespace: "disputes" });
  const checkAgreed = <DualLabel main={dw("karigar.check")} english={dwEn ? dwEn("karigar.check") : null} />;

  if (!res || !res.ok) {
    const invalid = !res || (res.error instanceof ApiError && res.error.status < 500 && res.error.code !== "NETWORK");
    return (
      <main lang={locale} className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-4 px-5 text-center">
        <Art name="bead" preload />
        <p className="text-lg font-medium">{invalid ? c("linkInvalid") : c("tryAgain")}</p>
      </main>
    );
  }

  const account = res.data;
  const openLots = account.lots.filter((l) => l.status === "open");
  const waiting = account.settlements.filter((s) => s.status === "pending");
  // Weights still waiting for his OK, each with its own answer link: the first thing he can act on.
  const toAnswer = account.entries.filter((e) => e.status === "pending" && e.confirmUrl);
  const settled = account.settlements.filter((s) => s.status !== "pending");
  // Nothing waits for his OK: no settlement, no weighing and no money.
  const allClear = waiting.length === 0 && !account.entries.some((e) => e.status === "pending") && !account.money?.some((e) => e.status === "pending");
  const errorCode = typeof sp.error === "string" ? sp.error : null;
  const shares = await load(() => getApi().listConsents(token));
  const awayDays = await load(() => getApi().listAway(token));
  const origin = await siteOrigin();
  // Trust batch: the notice, his guardian, WhatsApp opt-in and complaints. Each part hides if its call fails.
  const [privacyRes, grievancesRes] = await Promise.all([
    load(() => getApi().getAccountPrivacy(token, locale)),
    load(() => getApi().listAccountGrievances(token)),
  ]);
  const privacy = privacyRes.ok ? privacyRes.data : null;
  const notice = noticeHref(token, locale);
  const help = await helpCopy(locale, "account");
  const awayNote = {
    moved: typeof sp.moved === "string" ? Number(sp.moved) : 0,
    error: typeof sp.awayError === "string" ? sp.awayError : null,
  };

  return (
    <main lang={locale} className="mx-auto w-full max-w-md px-5 pb-16">
      <LinkBar secure={c("secureLink")}>
        <HelpButton copy={help} lang={locale} />
        <LangSwitcher current={locale} path="/a" query={{ t: token }} />
      </LinkBar>

      <header className="mt-4">
        <h1 className="title">{account.party.name}</h1>
        <p className="mt-1 text-ink-2">{dualInline(t("title"), gloss("title"))}</p>
        <a href={notice} className="mt-2 inline-flex min-h-10 items-center gap-1.5 text-[15px] font-medium text-gold-deep hover:underline hover:underline-offset-4">
          <ShieldCheck className="size-4 shrink-0" aria-hidden /> {tr.notice("link")}
        </a>
      </header>

      {privacy?.notice.needed ? <NoticeFirst href={notice} tr={tr} /> : null}
      {privacy?.under18 && privacy.guardian ? <GuardianCard guardian={privacy.guardian} tr={tr} /> : null}

      <section aria-label={t("goldWithMe")} className="mt-6 rounded-[20px] bg-gold-wash p-5">
        <p className="text-ink-2">
          <Dual main={t("goldWithMe")} gloss={gloss("goldWithMe")} glossClassName="text-[13px]" />
        </p>
        <p className="figure mt-4">
          <Grams value={account.balance.heldFine} />
        </p>
        <dl className="mt-6 grid grid-cols-2 gap-4">
          {/* Label on top, figure at the foot: the two figures share one baseline however long the labels run. */}
          <div className="flex flex-col justify-between gap-1">
            <dt className="text-sm text-ink-2">{t("given")}</dt>
            <dd className="text-lg font-semibold">
              <Grams value={account.balance.issuedFine} />
            </dd>
          </div>
          <div className="flex flex-col justify-between gap-1">
            <dt className="text-sm text-ink-2">{t("returned")}</dt>
            <dd className="text-lg font-semibold">
              <Grams value={account.balance.returnedFine} />
            </dd>
          </div>
        </dl>
        {/* Why given less returned is more than he holds: finished lots' making loss, judged at settlement. */}
        {account.balance.lostFine && account.balance.lostFine !== "0.000" ? (
          <p className="mt-4 text-sm text-ink-2">
            {t("lostInMaking")}{" "}
            <span className="font-semibold text-ink">
              <Grams value={account.balance.lostFine} />
            </span>
          </p>
        ) : null}
      </section>

      {account.silver ? (
        // Silver is its own account: never added into the gold above.
        <section aria-label={touch.t("silverWithMe")} className="mt-4 rounded-[20px] bg-surface p-5">
          <p className="text-ink-2">{touch.t("silverWithMe")}</p>
          <p className="mt-2 text-3xl font-semibold">
            <Grams value={account.silver.heldFine} />
          </p>
          <dl className="mt-4 grid grid-cols-2 gap-4">
            <div>
              <dt className="text-sm text-ink-2">{touch.t("silverGiven")}</dt>
              <dd className="mt-1 font-semibold">
                <Grams value={account.silver.issuedFine} />
              </dd>
            </div>
            <div>
              <dt className="text-sm text-ink-2">{touch.t("silverReturned")}</dt>
              <dd className="mt-1 font-semibold">
                <Grams value={account.silver.returnedFine} />
              </dd>
            </div>
          </dl>
        </section>
      ) : null}

      {errorCode ? <p className="mt-4 rounded-[14px] bg-bad/10 p-4 text-bad">{accountErrorText(errorCode, tr)}</p> : null}

      {waiting.length > 0 || toAnswer.length > 0 ? (
        <Section id="waiting" title={t("settlementStatus.pending")}>
          <ul className="space-y-4">
            {toAnswer.map((e) => (
              <ToAnswer key={e.id} e={e} locale={locale} c={c} dw={dw} check={tr.confirm("title")} checkEn={locale === "en" ? null : tr.en.confirm("title")} />
            ))}
            {waiting.map((s) => (
              <SettlementCard key={s.id} s={s} token={token} locale={locale} t={t} tEn={tEn} m={m} />
            ))}
          </ul>
        </Section>
      ) : allClear ? (
        <EmptyState art="chai" compact className="mt-8">
          {t("nothingWaiting")}
        </EmptyState>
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
                    {c("lot", { ref: lot.ref })} · {lot.metal === "silver" ? touch.t("silver") : karat(lot.purityPpt)}
                    {lot.touch ? ` · ${touch.t("touchValue", { value: lot.touch })}` : ""}
                    {lot.itemType && lot.itemType !== "plain" ? ` · ${touch.t(`itemType.${lot.itemType}`)}` : ""}
                    {lot.dueDate ? ` · ${c("due", { date: formatDay(lot.dueDate, locale) })}` : ""}
                  </p>
                </div>
                <Status tone={riskTone[lot.risk]}>{c(`risk.${lot.risk}`)}</Status>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {account.money ? <MoneyMine entries={account.money} locale={locale} m={m} mEn={mEn} title={dualInline(m("mine.title"), mEn ? mEn("mine.title") : null)} /> : null}

      <AwayDays token={token} locale={locale} periods={awayDays.ok ? awayDays.data : []} note={awayNote} t={t} gloss={gloss} />

      <Section id="entries" title={t("entries")}>
        {account.entries.length === 0 ? (
          <p className="rounded-[20px] bg-surface p-5 text-ink-2">{t("noEntries")}</p>
        ) : (
          <ul className="rounded-[20px] bg-surface p-2">
            {account.entries.map((e) => (
              <Entry key={e.id} e={e} locale={locale} t={t} c={c} facts={touch.labels} dw={dw} checkAgreed={checkAgreed} />
            ))}
          </ul>
        )}
      </Section>

      {settled.length > 0 ? (
        <Section id="settlements" title={t("settlements")}>
          <ul className="space-y-4">
            {settled.map((s) => (
              <SettlementCard key={s.id} s={s} token={token} locale={locale} t={t} tEn={tEn} m={m} />
            ))}
          </ul>
        </Section>
      ) : null}

      <VoiceReceipts token={token} locale={locale} on={account.party.voiceReceipts ?? false} t={t} />

      <MyRecord token={token} locale={locale} shares={shares.ok ? shares.data : []} origin={origin} t={t} gloss={gloss} words={privacy?.share ?? null} />

      {privacy ? <WhatsAppPart token={token} locale={locale} whatsapp={privacy.whatsapp} tr={tr} /> : null}
      {grievancesRes.ok ? (
        <ComplaintsPart token={token} locale={locale} grievances={grievancesRes.data} days={privacy?.grievanceDays ?? 90} sent={sp.sent === "complaint"} tr={tr} />
      ) : null}
    </main>
  );
}

/** The site's own origin, so a share link sent on WhatsApp is a full URL. */
async function siteOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3001";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/**
 * His record: share it with one viewer until a date, see who has it, stop a share in one tap,
 * and download everything the workshop keeps about him. Works without JavaScript.
 */
function MyRecord({
  token,
  locale,
  shares,
  origin,
  t,
  gloss,
  words,
}: {
  token: string;
  locale: Locale;
  shares: Consent[];
  origin: string;
  t: T;
  gloss: (key: Parameters<T>[0]) => string | null;
  /** The share words from the API, shown exactly and sent back with the grant. */
  words: ShownText | null;
}) {
  const active = shares.filter((s) => s.status === "active");
  const earlier = shares.filter((s) => s.status !== "active");
  const share = shareRecord.bind(null, token);
  const absolute = (link: string) => (link.startsWith("/") ? `${origin}${link}` : link);
  return (
    <section aria-labelledby="record" className="mt-8">
      <h2 id="record" className="mb-1 text-lg font-semibold">
        {dualInline(t("record.title"), gloss("record.title"))}
      </h2>
      <p className="mb-4 text-[15px] text-ink-2">{t("record.why")}</p>

      {active.length > 0 ? (
        <ul className="space-y-3">
          {active.map((s) => (
            <li key={s.id} className="rounded-[20px] bg-surface p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-lg font-semibold break-words">{s.viewer}</p>
                  <p className="text-sm text-ink-2">{t("record.until", { date: formatDate(s.until, locale) })}</p>
                </div>
                <Status tone="good">{t("record.status.active")}</Status>
              </div>
              <div className="mt-4 flex flex-col gap-2">
                {s.link ? (
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(t("record.whatsappText", { link: absolute(s.link) }))}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex min-h-12 items-center justify-center rounded-full bg-surface-2 px-5 font-semibold hover:bg-surface-3"
                  >
                    {t("record.sendWhatsApp")}
                  </a>
                ) : null}
                <form action={stopSharing.bind(null, token, s.id)}>
                  <input type="hidden" name="lang" value={locale} />
                  <button className="flex min-h-12 w-full items-center justify-center rounded-full px-5 font-semibold text-bad hover:bg-surface-2">
                    {t("record.stop")}
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-[20px] bg-surface p-5 text-ink-2">{t("record.none")}</p>
      )}

      <details className="group mt-3 rounded-[20px] bg-surface">
        <summary className="flex min-h-14 cursor-pointer items-center justify-center rounded-[20px] px-5 text-center text-lg font-semibold text-gold-deep hover:bg-surface-2">
          <DualLabel main={t("record.share")} english={gloss("record.share")} />
        </summary>
        <form action={share} className="space-y-4 px-5 pb-5">
          <input type="hidden" name="lang" value={locale} />
          <label className="block">
            <span className="text-sm text-ink-2">{t("record.viewer")}</span>
            <input
              name="viewer"
              required
              minLength={2}
              maxLength={120}
              autoComplete="off"
              placeholder={t("record.viewerPlaceholder")}
              className="mt-1.5 h-13 w-full rounded-[14px] bg-surface-2 px-4 text-base placeholder:text-ink-hint"
            />
          </label>
          <fieldset>
            <legend className="text-sm text-ink-2">{t("record.months")}</legend>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {(["1", "3", "6"] as const).map((m) => (
                <label key={m} className="cursor-pointer">
                  <input type="radio" name="months" value={m} defaultChecked={m === "3"} className="peer sr-only" />
                  <span className="flex h-12 items-center justify-center rounded-full bg-surface-2 text-[15px] font-medium peer-checked:bg-ink peer-checked:text-ground peer-focus-visible:ring-2 peer-focus-visible:ring-gold">
                    {t(`record.m${m}`)}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {words ? (
            <>
              <p lang={words.lang} className="rounded-[14px] bg-surface-2 p-4 text-[15px] leading-relaxed">
                {words.text}
              </p>
              <input type="hidden" name="textLang" value={words.lang} />
              <input type="hidden" name="textVersion" value={words.version} />
              <input type="hidden" name="textSha256" value={words.sha256} />
            </>
          ) : null}
          <button className="min-h-14 w-full rounded-full bg-ink px-5 py-3 text-lg font-semibold text-ground active:translate-y-px">
            {t("record.send")}
          </button>
        </form>
      </details>

      {earlier.length > 0 ? (
        <details className="mt-3">
          <summary className="flex min-h-12 cursor-pointer items-center justify-center rounded-full px-5 text-[15px] text-ink-2 hover:bg-surface">
            {t("record.earlier", { n: earlier.length })}
          </summary>
          <ul className="mt-2 rounded-[20px] bg-surface p-2">
            {earlier.map((s) => (
              <li key={s.id} className="flex min-h-14 items-center justify-between gap-3 rounded-[14px] px-3 py-2">
                <div className="min-w-0">
                  <p className="font-medium break-words">{s.viewer}</p>
                  <p className="text-sm text-ink-2">{t("record.until", { date: formatDate(s.until, locale) })}</p>
                </div>
                <Status tone="quiet">{t(`record.status.${s.status}`)}</Status>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <a
        href={`/a/export?t=${encodeURIComponent(token)}`}
        className="mt-6 flex items-center gap-4 rounded-[20px] bg-surface p-5 hover:bg-surface-2"
        download
      >
        <Download className="size-5 shrink-0 text-gold-deep" aria-hidden />
        <span className="min-w-0">
          <span className="block font-semibold">{t("record.download")}</span>
          <span className="block text-sm text-ink-2">{t("record.downloadWhy")}</span>
        </span>
      </a>
    </section>
  );
}

/**
 * His days away: he adds them himself, or confirms the dates the workshop noted. The workshop sees only
 * that he is away and the dates, never why. Works without JavaScript.
 */
function AwayDays({
  token,
  locale,
  periods,
  note,
  t,
  gloss,
}: {
  token: string;
  locale: Locale;
  periods: AwayPeriod[];
  note: { moved: number; error: string | null };
  t: T;
  gloss: (key: Parameters<T>[0]) => string | null;
}) {
  const today = todayInIndia();
  const range = (a: AwayPeriod) => t("away.range", { from: formatDay(a.from, locale), to: formatDay(a.to, locale) });
  return (
    <section aria-labelledby="away" className="mt-8">
      <h2 id="away" className="mb-1 text-lg font-semibold">
        {dualInline(t("away.title"), gloss("away.title"))}
      </h2>
      <p className="mb-4 text-[15px] text-ink-2">{t("away.why")}</p>

      {note.moved > 0 ? <p className="mb-3 rounded-[14px] bg-gold-wash p-4">{t("away.moved", { n: note.moved })}</p> : null}
      {note.error ? <p className="mb-3 rounded-[14px] bg-bad/10 p-4 text-bad">{note.error === "AWAY_OVERLAPS" ? t("away.errorOverlap") : note.error === "AWAY_REASON_NOT_KEPT" ? t("away.errorReason") : t("away.errorDates")}</p> : null}

      {periods.length === 0 ? (
        <p className="rounded-[20px] bg-surface p-5 text-ink-2">{t("away.none")}</p>
      ) : (
        <ul className="space-y-3">
          {periods.map((a) => (
            <li key={a.id} className="rounded-[20px] bg-surface p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-lg font-semibold">{range(a)}</p>
                  <p className="text-sm text-ink-2">{t("away.days", { n: a.days })}</p>
                </div>
                {a.status === "confirmed" ? <Status tone="good">{t("away.noted")}</Status> : null}
              </div>
              {a.status === "proposed" ? (
                <div className="mt-4 space-y-2">
                  <p className="text-[15px]">{t("away.proposed")}</p>
                  <form action={confirmAwayDays.bind(null, token, a.id)}>
                    <input type="hidden" name="lang" value={locale} />
                    <button className="min-h-14 w-full rounded-full bg-ink px-5 py-3 text-lg font-semibold text-ground active:translate-y-px">
                      <DualLabel main={t("away.confirm")} english={gloss("away.confirm")} />
                    </button>
                  </form>
                  <form action={takeOffAwayDays.bind(null, token, a.id)}>
                    <input type="hidden" name="lang" value={locale} />
                    <button className="min-h-12 w-full rounded-full bg-surface-2 px-5 font-semibold hover:bg-surface-3"><DualLabel main={t("away.notRight")} english={gloss("away.notRight")} /></button>
                  </form>
                </div>
              ) : (
                <form action={takeOffAwayDays.bind(null, token, a.id)} className="mt-2">
                  <input type="hidden" name="lang" value={locale} />
                  <button className="-ml-3 min-h-11 rounded-full px-3 text-[15px] font-medium text-gold-deep hover:bg-surface-2">{t("away.takeOff")}</button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      <details className="group mt-3 rounded-[20px] bg-surface">
        <summary className="flex min-h-14 cursor-pointer items-center justify-center rounded-[20px] px-5 text-center text-lg font-semibold text-gold-deep hover:bg-surface-2">
          <DualLabel main={t("away.add")} english={gloss("away.add")} />
        </summary>
        <form action={addAwayDays.bind(null, token)} className="space-y-4 px-5 pb-5">
          <input type="hidden" name="lang" value={locale} />
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-sm text-ink-2">{t("away.from")}</span>
              <input type="date" name="from" required min={today} className="mt-1.5 h-13 w-full rounded-[14px] bg-surface-2 px-3 text-base" />
            </label>
            <label className="block">
              <span className="text-sm text-ink-2">{t("away.to")}</span>
              <input type="date" name="to" required min={today} className="mt-1.5 h-13 w-full rounded-[14px] bg-surface-2 px-3 text-base" />
            </label>
          </div>
          <button className="min-h-14 w-full rounded-full bg-ink px-5 py-3 text-lg font-semibold text-ground active:translate-y-px">{t("away.save")}</button>
        </form>
      </details>
    </section>
  );
}

/** Receipts after a lock as a voice note too, in his language. His own choice. */
function VoiceReceipts({ token, locale, on, t }: { token: string; locale: Locale; on: boolean; t: T }) {
  return (
    <section aria-labelledby="voice" className="mt-8">
      <form action={setVoiceReceipts.bind(null, token)} className="flex items-center justify-between gap-4 rounded-[20px] bg-surface p-5">
        <input type="hidden" name="lang" value={locale} />
        <input type="hidden" name="voiceReceipts" value={on ? "off" : "on"} />
        <div className="min-w-0">
          <h2 id="voice" className="text-lg font-semibold">
            {t("voice.title")}
          </h2>
          <p className="mt-1 text-[15px] text-ink-2">{on ? t("voice.on") : t("voice.off")}</p>
        </div>
        <button
          role="switch"
          aria-checked={on}
          aria-label={on ? t("voice.turnOff") : t("voice.turnOn")}
          // The track stays 32 px tall; the padding makes the whole thing a 48 px target for a thumb.
          className="-m-2 shrink-0 p-2"
        >
          <span aria-hidden className={`relative block h-8 w-14 rounded-full transition-colors ${on ? "bg-gold" : "bg-surface-3"}`}>
            <span className={`absolute top-1 size-6 rounded-full bg-surface transition-[left] ${on ? "left-7" : "left-1"}`} />
          </span>
        </button>
      </form>
    </section>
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

/** One weight waiting for his OK, at the top of his account, with the button that opens it to answer. */
function ToAnswer({ e, locale, c, dw, check, checkEn }: { e: AccountEntry; locale: Locale; c: C; dw: DisputeWords; check: string; checkEn: string | null }) {
  return (
    <li className="rounded-[20px] bg-surface p-5">
      <div className="flex items-center gap-4">
        <ScalePhoto src={e.photoUrl} alt="" className="size-16 shrink-0" />
        <div className="min-w-0">
          <p className="text-2xl font-semibold">
            <Grams value={e.weight} empty={c("notRead")} />
          </p>
          <p className="text-sm text-ink-2">
            {c(`direction.${e.direction}`)} · {formatDay(e.createdAt.slice(0, 10), locale)}
          </p>
          <p className="truncate text-sm text-ink-2">{e.lot.item}</p>
        </div>
      </div>
      {e.correctionOf ? (
        // An agreed weighing: what it stands in for, so he knows why it came.
        <p className="mt-3 text-[15px] text-ink-2">
          {dw("karigar.correctionOf", { value: e.correctionOf.weight ? `${e.correctionOf.weight}\u202Fg` : (e.correctionOf.touch ?? "") })}
        </p>
      ) : null}
      <a
        href={e.confirmUrl!}
        className="mt-4 flex min-h-14 w-full items-center justify-center rounded-full bg-ink px-5 py-3 text-lg leading-snug font-semibold text-ground active:translate-y-px"
      >
        <DualLabel main={check} english={checkEn} />
      </a>
    </li>
  );
}

function Entry({
  e,
  locale,
  t,
  c,
  facts,
  dw,
  checkAgreed,
}: {
  e: AccountEntry;
  locale: Locale;
  t: T;
  c: C;
  facts: FactLabels;
  dw: DisputeWords;
  checkAgreed: React.ReactNode;
}) {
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
        <WeighingFacts w={e} labels={facts} />
        <Status tone={statusTone[e.status]} className="mt-1 whitespace-normal">
          {c(`status.${e.status}`)}
        </Status>
        {e.dispute ? <KarigarDisputeNote d={e.dispute} t={dw} check={checkAgreed} className="mt-2" /> : null}
      </div>
    </li>
  );
}

/** A money line is named in his language ("Advance, Thu 12 Nov"); other lines keep the API's English label. */
function lineLabel(line: Settlement["lines"][number], locale: Locale, m: M) {
  if (line.moneyKind) return <dt className="text-ink-2">{`${m(`kind.${line.moneyKind}`)}, ${formatDay(line.date, locale)}`}</dt>;
  return (
    <dt className="text-ink-2" lang="en">
      {line.label}
    </dt>
  );
}

function SettlementCard({ s, token, locale, t, tEn, m }: { s: Settlement; token: string; locale: Locale; t: T; tEn: T | null; m: M }) {
  const action = decideSettlement.bind(null, token, s.id);
  const en = (key: Parameters<T>[0]) => (tEn ? tEn(key) : null);
  return (
    <li className="rounded-[20px] bg-surface p-5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-lg font-semibold">{s.period}</p>
        {s.counterparty.name ? <p className="truncate text-sm text-ink-2">{s.counterparty.name}</p> : null}
      </div>
      <dl className="mt-4 space-y-2.5 text-[15px]">
        {s.lines.map((line) => (
          <div key={line.label} className="flex items-baseline justify-between gap-3">
            {lineLabel(line, locale, m)}
            <dd>{line.weight ? <Grams value={line.weight} /> : <Money paise={line.amountPaise} text={line.amountText} />}</dd>
          </div>
        ))}
      </dl>
      {s.notCounted?.length ? (
        <div className="mt-4 rounded-[14px] bg-surface-2 px-4 py-3 text-[15px]">
          <p className="font-medium">{m("settlement.notCounted")}</p>
          <p className="text-sm text-ink-2">{m("settlement.notCountedHint")}</p>
          <dl className="mt-2 space-y-1.5">
            {s.notCounted.map((line) => (
              <div key={line.label} className="flex items-baseline justify-between gap-3">
                {lineLabel(line, locale, m)}
                <dd className="text-ink-2">
                  <Money paise={Math.abs(line.amountPaise ?? 0)} />
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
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
              <DualLabel main={t("approve")} english={en("approve")} />
            </button>
          </form>
          <details className="group">
            <summary className="flex min-h-12 items-center justify-center rounded-full px-5 py-2 text-center leading-snug font-semibold text-gold-deep hover:bg-surface-2">
              <DualLabel main={t("question")} english={en("question")} />
            </summary>
            <form action={action} className="mt-3 space-y-3">
              <input type="hidden" name="decision" value="question" />
              <input type="hidden" name="lang" value={locale} />
              <textarea
                name="note"
                rows={3}
                placeholder={t("questionPlaceholder")}
                className="w-full resize-none rounded-[14px] bg-surface-2 p-4 text-base placeholder:text-ink-hint"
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

      {/* Once he approved it: what the workshop has paid (he said OK to it), what waits for his OK, and what is left. */}
      {s.payment ? (
        <dl className="mt-4 grid grid-cols-2 gap-3 rounded-[14px] bg-gold-wash px-4 py-3">
          <div>
            <dt className="text-sm text-ink-2">{m("settlement.paid")}</dt>
            <dd className="mt-0.5 text-lg font-semibold">
              <Money paise={s.payment.paidPaise} text={s.payment.paid} />
            </dd>
          </div>
          <div>
            <dt className="text-sm text-ink-2">{m("settlement.left")}</dt>
            <dd className="mt-0.5 text-lg font-semibold">
              <Money paise={s.payment.leftPaise} text={s.payment.left} />
            </dd>
          </div>
          {s.payment.waitingPaise > 0 ? (
            <p className="col-span-2 text-sm text-ink-2">
              {m("settlement.waitingOk")}: <Money paise={s.payment.waitingPaise} text={s.payment.waiting} />
            </p>
          ) : null}
        </dl>
      ) : null}
    </li>
  );
}
