import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ApiProblem } from "@/components/otto/api-problem";
import { DisputeRow } from "@/components/otto/dispute";
import { EmptyState } from "@/components/otto/empty-state";
import { pickLocale } from "@/i18n/locales";
import { load } from "@/lib/load";
import { orLogin, ownerApi } from "@/lib/session";

export const metadata: Metadata = { title: "Disputes" };

/**
 * When the numbers differ: open disputes first, newest first, each at its step; closed ones below with
 * their agreed weighing. In the owner's language, as the people page is.
 */
export default async function DisputesPage() {
  const api = await ownerApi("/disputes");
  const res = await load(() => orLogin("/disputes", () => Promise.all([api.listDisputes(), api.me()])));
  if (!res.ok) return <ApiProblem error={res.error} />;
  const [all, me] = res.data;
  const locale = pickLocale(me.language);
  const t = await getTranslations({ locale, namespace: "disputes" });
  const open = all.filter((d) => d.stage !== "closed");
  const closed = all.filter((d) => d.stage === "closed");

  return (
    <div lang={locale} className="space-y-10">
      <header>
        <h1 className="title">{t("owner.title")}</h1>
        <p className="mt-2 text-ink-2">{t("owner.lead")}</p>
      </header>

      <section aria-labelledby="open" className="space-y-4">
        <h2 id="open" className="text-lg font-semibold">
          {t("owner.open")} {open.length > 0 ? <span className="num text-ink-2">{open.length}</span> : null}
        </h2>
        {open.length === 0 ? (
          <EmptyState art="scale-rest" compact>
            {t("owner.noOpen")}
          </EmptyState>
        ) : (
          <ul className="rounded-[20px] bg-surface p-2 sm:p-3">
            {open.map((d) => (
              <DisputeRow key={d.id} d={d} t={t} locale={locale} />
            ))}
          </ul>
        )}
      </section>

      {closed.length > 0 ? (
        <section aria-labelledby="closed" className="space-y-4">
          <h2 id="closed" className="text-lg font-semibold">
            {t("owner.closed")}
          </h2>
          <ul className="rounded-[20px] bg-surface p-2 sm:p-3">
            {closed.map((d) => (
              <DisputeRow key={d.id} d={d} t={t} locale={locale} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
