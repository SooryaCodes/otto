import { CircleCheck, Lock, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { confirmWeighing } from "@/app/actions";
import { Dual, dualInline } from "@/components/otto/dual";
import { Grams } from "@/components/otto/grams";
import { LangSwitcher } from "@/components/otto/lang-switcher";
import { ScalePhoto } from "@/components/otto/scale-photo";
import { pickLocale } from "@/i18n/locales";
import { translators } from "@/i18n/server";
import { ApiError, getApi } from "@/lib/api";
import { formatDay } from "@/lib/format";
import { load } from "@/lib/load";

export const metadata: Metadata = { title: "Check this weight", robots: { index: false } };

export default async function ConfirmPage({ params, searchParams }: PageProps<"/c/[token]">) {
  const { token } = await params;
  const sp = await searchParams;
  const res = await load(() => getApi().getConfirm(token));
  const locale = pickLocale(sp.lang, res.ok ? res.data.party.language : null);
  const tr = await translators(locale);
  const { confirm: t, common: c } = tr;
  const en = locale === "en" ? null : tr.en;

  if (!res.ok) {
    const invalid = res.error instanceof ApiError && res.error.status < 500 && res.error.code !== "NETWORK";
    return (
      <main lang={locale} className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
        <Lock className="size-6 text-gold" aria-hidden />
        <p className="text-lg font-medium">{invalid ? c("linkInvalid") : c("tryAgain")}</p>
      </main>
    );
  }

  const view = res.data;
  const w = view.weighing;
  const from = view.from?.name ?? c("channel.owner");
  const failed = typeof sp.error === "string";
  const action = confirmWeighing.bind(null, token);

  return (
    <main lang={locale} className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pt-5 pb-10">
      <div className="flex items-start justify-between gap-3">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Lock className="size-3.5" aria-hidden /> {c("secureLink")}
        </p>
        <LangSwitcher current={locale} path={`/c/${encodeURIComponent(token)}`} className="max-w-[60%]" />
      </div>

      <h1 className="mt-5 text-3xl font-bold tracking-tight">
        <Dual main={t("title")} gloss={en?.confirm("title")} glossClassName="text-base" />
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("subtitle", { from })}</p>

      <ScalePhoto src={w.photoUrl} alt={t("photoAlt")} className="mt-5 aspect-[4/3] w-full" />

      <div className="mt-5 rounded-2xl border bg-card p-5">
        <p className="text-sm text-muted-foreground">
          {c(`direction.${w.direction}`)} · {c(`kind.${w.kind}`)}
        </p>
        <p className="mt-1 text-5xl font-semibold tracking-tight">
          <Grams value={w.weight} empty={c("notRead")} />
        </p>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div className="col-span-2">
            <dt className="text-muted-foreground">{c("lot", { ref: view.lot.ref })}</dt>
            <dd className="font-medium">{view.lot.item}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("purity")}</dt>
            <dd className="font-medium">{view.lot.purity}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("dueDate")}</dt>
            <dd className="font-medium">{view.lot.dueDate ? formatDay(view.lot.dueDate, locale) : "·"}</dd>
          </div>
        </dl>
      </div>

      {failed ? <p className="mt-4 rounded-lg bg-alert/10 p-3 text-sm text-alert">{c("tryAgain")}</p> : null}

      <div className="mt-6 flex-1">
        {w.status === "pending" ? (
          <div className="space-y-3">
            <form action={action}>
              <input type="hidden" name="decision" value="ok" />
              <input type="hidden" name="lang" value={sp.lang === locale ? locale : ""} />
              <button className="h-16 w-full rounded-full bg-ink text-xl font-semibold text-ivory active:translate-y-px">
                {dualInline(t("okButton"), en ? en.common("ok") : null)}
              </button>
            </form>
            <details className="rounded-2xl border bg-card">
              <summary className="flex h-16 cursor-pointer list-none items-center justify-center text-xl font-semibold text-gold">
                {dualInline(t("problemButton"), en ? en.common("problem") : null)}
              </summary>
              <form action={action} className="space-y-3 px-4 pb-4">
                <input type="hidden" name="decision" value="problem" />
                <input type="hidden" name="lang" value={sp.lang === locale ? locale : ""} />
                <label htmlFor="note" className="block font-medium">
                  {t("problemTitle")}
                </label>
                <textarea id="note" name="note" rows={3} maxLength={500} placeholder={t("notePlaceholder")} className="w-full rounded-lg border bg-background p-3 text-base" />
                <button className="h-12 w-full rounded-full border border-alert/40 font-semibold text-alert">{t("sendProblem")}</button>
              </form>
            </details>
          </div>
        ) : (
          <Outcome status={w.status} text={{ locked: t("doneLocked"), disputed: t("doneProblem"), blocked: t("blocked") }} />
        )}
      </div>

      {view.accountUrl ? (
        <a href={view.accountUrl} className="mt-8 block text-center font-semibold text-gold">
          {dualInline(tr.account("title"), en ? en.account("title") : null)}
        </a>
      ) : null}
    </main>
  );
}

function Outcome({ status, text }: { status: "locked" | "disputed" | "blocked"; text: Record<"locked" | "disputed" | "blocked", string> }) {
  const Icon = status === "locked" ? CircleCheck : TriangleAlert;
  return (
    <div role="status" className={status === "locked" ? "flex items-start gap-3 rounded-2xl bg-ink p-5 text-ivory" : "flex items-start gap-3 rounded-2xl bg-alert/10 p-5 text-alert"}>
      <Icon className="mt-0.5 size-6 shrink-0" aria-hidden />
      <p className="text-lg font-medium">{text[status]}</p>
    </div>
  );
}
