import type { Metadata } from "next";
import Link from "next/link";
import { ApiProblem } from "@/components/otto/api-problem";
import { BenchPin } from "@/components/otto/bench-pin";
import { Dual } from "@/components/otto/dual";
import { LangSwitcher } from "@/components/otto/lang-switcher";
import { Logo } from "@/components/otto/logo";
import { Simulated } from "@/components/otto/simulated";
import { pickLocale } from "@/i18n/locales";
import { translators } from "@/i18n/server";
import { getApi, isFakeApi } from "@/lib/api";
import { FAKE_WORKSHOP_ID, SAMPLE_PIN } from "@/lib/api/fixtures";
import { inDemo } from "@/lib/demo";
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

  const people = new Map<string, { id: string; name: string; hasPin: boolean }>();
  if (res?.ok) for (const row of res.data) people.set(row.party.id, row.party);
  const person = p ? people.get(p) : undefined;
  const base = (extra: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ w, lang: sp.lang === locale ? locale : undefined, ...extra })) if (v) params.set(k, v);
    const text = params.toString();
    return text ? `/bench?${text}` : "/bench";
  };

  return (
    <main lang={locale} className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-4 pt-4 pb-10">
      <div className="flex items-center justify-between gap-3">
        <Logo />
        <LangSwitcher current={locale} path="/bench" query={query} className="max-w-[70%]" />
      </div>

      <div className="mt-8 text-center">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          <Dual main={t("title")} gloss={en?.bench("title")} glossClassName="text-base" />
        </h1>
        <p className="mt-2 text-muted-foreground">{t("subtitle")}</p>
        {demo ? <Simulated className="mt-3">Simulated: sample workshop</Simulated> : null}
      </div>

      <div className="mt-8 flex-1">
        {!ws ? (
          <p className="mx-auto max-w-md rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">
            This tablet does not know its workshop yet. Sign in once as the owner, or open <code className="num">/bench?w=&lt;workshop id&gt;</code>.{" "}
            <Link href="/login?next=/bench" className="font-medium text-gold hover:underline">
              Sign in
            </Link>
          </p>
        ) : !res?.ok ? (
          <ApiProblem error={res?.error} />
        ) : person ? (
          <BenchPin
            key={person.id}
            partyId={person.id}
            backHref={base({})}
            items={res.data
              .filter((row) => row.party.id === person.id)
              .map((row) => ({
                weighingId: row.weighingId,
                weight: row.weight,
                what: `${c(`direction.${row.direction}`)} · ${c(`kind.${row.kind}`)}`,
                lot: `${c("lot", { ref: row.lot.ref })} · ${row.lot.item}`,
              }))}
            labels={{
              pinTitle: t("pinTitle", { name: person.name }),
              back: t("back", { name: person.name }),
              waiting: t("waiting"),
              nothingWaiting: t("nothingWaiting"),
              ok: t("ok"),
              problem: t("problem"),
              locked: t("locked"),
              problemSent: t("problemSent"),
              pinWrong: t("pinWrong"),
              delete: t("delete"),
              tryAgain: c("tryAgain"),
              samplePin: demo ? `${t("samplePin", { pin: SAMPLE_PIN })} (Simulated)` : undefined,
            }}
          />
        ) : people.size === 0 ? (
          <p className="text-center text-muted-foreground">{t("nothingWaiting")}</p>
        ) : (
          <ul className="mx-auto grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
            {[...people.values()].map((person) => (
              <li key={person.id}>
                <Link
                  href={base({ p: person.id })}
                  className="flex h-20 items-center justify-center rounded-2xl bg-card text-xl font-semibold shadow-sm ring-1 ring-ink/5 hover:bg-ink hover:text-gold-soft"
                >
                  {person.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="mx-auto mt-10 max-w-md text-center text-sm text-muted-foreground">{t("phoneNote")}</p>
    </main>
  );
}
