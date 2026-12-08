import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { ApiProblem } from "@/components/otto/api-problem";
import { BenchPin } from "@/components/otto/bench-pin";
import { Dual } from "@/components/otto/dual";
import { EmptyState } from "@/components/otto/empty-state";
import { LangSwitcher } from "@/components/otto/lang-switcher";
import { HelpButton } from "@/components/otto/help-button";
import { helpCopy } from "@/i18n/help";
import { Logo } from "@/components/otto/logo";
import { Avatar } from "@/components/otto/avatar";
import { Button } from "@/components/ui/button";
import { Simulated } from "@/components/otto/simulated";
import { pickLocale } from "@/i18n/locales";
import { translators } from "@/i18n/server";
import { getApi, isFakeApi } from "@/lib/api";
import { FAKE_WORKSHOP_ID, SAMPLE_PIN } from "@/lib/api/fixtures";
import { inDemo } from "@/lib/demo";
import { formatDay } from "@/lib/format";
import { load } from "@/lib/load";
import { getSessionToken } from "@/lib/session";

export const metadata: Metadata = { title: "Bench", robots: { index: false } };

/** Which workshop this tablet belongs to: ?w=, then the signed-in owner or staff, then OTTO_BENCH_WORKSHOP_ID. */
async function workshopId(fromQuery: string | undefined): Promise<string | null> {
  if (fromQuery) return fromQuery;
  if (isFakeApi()) return FAKE_WORKSHOP_ID;
  const token = await getSessionToken();
  if (token) {
    const me = await load(() => getApi(token).me());
    if (me.ok) return me.data.workshopId;
  }
  return process.env.OTTO_BENCH_WORKSHOP_ID ?? null;
}

export default async function BenchPage({ searchParams }: PageProps<"/bench">) {
  const sp = await searchParams;
  const w = typeof sp.w === "string" ? sp.w : undefined;
  const p = typeof sp.p === "string" ? sp.p : undefined;
  const locale = pickLocale(sp.lang);
  const tr = await translators(locale);
  const { bench: t, common: c } = tr;
  const en = locale === "en" ? null : tr.en;
  const demo = await inDemo();

  const ws = await workshopId(w);
  const query = { w, p };
  const res = ws ? await load(() => getApi().benchWaiting(ws)) : null;
  // Money he was given and a new number wait here too. If either list fails, the weighings still show.
  const moneyRes = ws ? await load(() => getApi().benchMoney(ws)) : null;
  const numbersRes = ws ? await load(() => getApi().benchNumbers(ws)) : null;
  const moneyRows = moneyRes?.ok ? moneyRes.data : [];
  const numberRows = numbersRes?.ok ? numbersRes.data : [];
  const m = await getTranslations({ locale, namespace: "money" });

  const people = new Map<string, { id: string; name: string; hasPin: boolean }>();
  // How much waits for each person, on his tile, so he knows before his PIN that something is his.
  const count = new Map<string, number>();
  if (res?.ok)
    for (const row of [...res.data, ...moneyRows, ...numberRows]) {
      people.set(row.party.id, row.party);
      count.set(row.party.id, (count.get(row.party.id) ?? 0) + 1);
    }
  const person = p ? people.get(p) : undefined;
  // Before a first OK: the privacy notice, after the PIN. Not while a guardian's OK is still missing.
  const rows = res?.ok && person ? res.data.filter((row) => row.party.id === person.id) : [];
  const needsNotice = rows.some((row) => row.noticeNeeded && !row.guardianPending);
  const notice = needsNotice ? await load(() => getApi().getNotice(locale)) : null;
  const base = (extra: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ w, lang: sp.lang === locale ? locale : undefined, ...extra })) if (v) params.set(k, v);
    const text = params.toString();
    return text ? `/bench?${text}` : "/bench";
  };

  return (
    <main lang={locale} className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-5 pb-10">
      <div className="flex h-16 items-center justify-between gap-3">
        <Logo />
        <div className="flex shrink-0 items-center gap-2">
          <HelpButton copy={await helpCopy(locale, "bench")} lang={locale} />
          <LangSwitcher current={locale} path="/bench" query={query} />
        </div>
      </div>

      {!person ? (
        <div className="mt-8 text-center">
          <h1 className="title">
            <Dual main={t("title")} gloss={en?.bench("title")} />
          </h1>
          <p className="mt-2 text-ink-2">{t("subtitle")}</p>
          {demo ? <Simulated className="mt-3">Sample workshop</Simulated> : null}
        </div>
      ) : null}

      <div className={person ? "mt-6 flex-1" : "mt-10 flex-1"}>
        {!ws ? (
          <div className="mx-auto max-w-md rounded-[20px] bg-surface p-6 text-center">
            <p className="text-ink-2">This tablet does not know its workshop yet. Sign in once as the owner.</p>
            <Button asChild className="mt-5">
              <Link href="/login?next=/bench">Sign in</Link>
            </Button>
          </div>
        ) : !res?.ok ? (
          <ApiProblem error={res?.error} />
        ) : person ? (
          <BenchPin
            key={person.id}
            partyId={person.id}
            name={person.name}
            backHref={base({})}
            notice={notice?.ok ? notice.data : null}
            items={[
              ...res.data
                .filter((row) => row.party.id === person.id)
                .map((row) => ({
                  subject: "weighingId" as const,
                  id: row.weighingId,
                  figure: row.weight,
                  unit: "g" as const,
                  what: `${c(`direction.${row.direction}`)} · ${c(`kind.${row.kind}`)}`,
                  lot: `${c("lot", { ref: row.lot.ref })} · ${row.lot.item}`,
                  guardianPending: row.guardianPending,
                })),
              ...moneyRows
                .filter((row) => row.party.id === person.id)
                .map((row) => ({
                  subject: "moneyId" as const,
                  id: row.moneyId,
                  figure: row.amountText,
                  what: m(`kind.${row.kind}`),
                  lot: m("confirm.givenOn", { date: formatDay(row.date, locale) }),
                })),
              ...numberRows
                .filter((row) => row.party.id === person.id)
                .map((row) => ({
                  subject: "numberChangeId" as const,
                  id: row.numberChangeId,
                  figure: row.to,
                  what: m("bench.numberWhat"),
                  lot: m("bench.numberFrom", { from: row.from }),
                })),
            ]}
            labels={{
              pinTitle: t("pinTitle", { name: person.name }),
              back: t("back", { name: person.name }),
              waiting: t("waiting"),
              nothingWaiting: t("nothingWaiting"),
              ok: t("ok"),
              problem: t("problem"),
              locked: t("locked"),
              problemSent: t("problemSent"),
              numberDone: m("bench.numberDone"),
              numberKept: m("bench.numberKept"),
              pinWrong: t("pinWrong"),
              delete: t("delete"),
              tryAgain: c("tryAgain"),
              samplePin: demo ? t("samplePin", { pin: SAMPLE_PIN }) : undefined,
              noticeIntro: tr.notice("beforeOk"),
              noticeRead: tr.notice("read"),
              noticeChanged: tr.notice("changed"),
              guardianWaiting: tr.privacy("guardianWaiting"),
            }}
          />
        ) : people.size === 0 ? (
          <EmptyState art="chai" className="mx-auto max-w-md">
            {t("nothingWaiting")}
          </EmptyState>
        ) : (
          <ul className="mx-auto flex max-w-2xl flex-wrap justify-center gap-4">
            {[...people.values()].map((person) => (
              <li key={person.id} className="w-[calc(50%-8px)] sm:w-48">
                <Link
                  href={base({ p: person.id })}
                  className="flex h-40 flex-col items-center justify-center gap-3 rounded-[20px] bg-surface transition-colors hover:bg-surface-3 active:bg-surface-3"
                >
                  <Avatar name={person.name} id={person.id} className="size-14 text-xl" />
                  <span className="text-center leading-tight">
                    <span className="block text-xl font-semibold">{person.name}</span>
                    <span className="mt-1 block text-sm text-ink-2">{t("count", { n: count.get(person.id) ?? 0 })}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
