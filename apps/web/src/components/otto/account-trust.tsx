import { raiseComplaint, setWhatsAppMessages } from "@/app/trust-actions";
import type { Locale } from "@/i18n/locales";
import type { Translators } from "@/i18n/server";
import type { AccountPrivacy, Grievance, GuardianStatus } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { Tone } from "@/lib/labels";
import { dualInline, DualLabel } from "./dual";
import { Status } from "./status";

/**
 * The trust parts of a karigar's account: read the notice first, his guardian's answer if he is
 * under 18, WhatsApp messages, and complaints. Server rendered; every form works without script.
 */

/** The notice page for this account, in the language he is reading. */
export function noticeHref(token: string, locale: Locale): string {
  return `/n?t=${encodeURIComponent(token)}&lang=${locale}`;
}

/** A gold-wash card before anything else, while he has not read the notice in force. */
export function NoticeFirst({ href, tr }: { href: string; tr: Translators }) {
  const { notice: t } = tr;
  return (
    <section aria-labelledby="notice-first" className="mt-6 rounded-[20px] bg-gold-wash p-5">
      <h2 id="notice-first" className="text-lg font-semibold">
        {t("firstTitle")}
      </h2>
      <p className="mt-1 text-ink-2">{t("first")}</p>
      <a href={href} className="mt-4 flex min-h-14 items-center justify-center rounded-full bg-ink px-5 py-3 text-lg font-semibold text-ground active:translate-y-px">
        {t("readIt")}
      </a>
    </section>
  );
}

const guardianTone: Record<GuardianStatus, Tone> = { pending: "watch", confirmed: "good", refused: "bad" };

/** Under 18: whether his parent or guardian has said OK. Nothing is confirmed until they do. */
export function GuardianCard({ guardian, tr }: { guardian: NonNullable<AccountPrivacy["guardian"]>; tr: Translators }) {
  const { privacy: t } = tr;
  const message = {
    pending: t("guardianPending"),
    confirmed: t("guardianConfirmed"),
    refused: t("guardianRefused"),
  }[guardian.status];
  return (
    <section aria-labelledby="guardian" className="mt-4 rounded-[20px] bg-surface p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="guardian" className="text-lg font-semibold">
            {t("guardianTitle")}
          </h2>
          <p className="text-ink-2">{guardian.name}</p>
        </div>
        <Status tone={guardianTone[guardian.status]}>{t(`guardianStatus.${guardian.status}`)}</Status>
      </div>
      {guardian.status !== "confirmed" ? <p className="mt-3">{message}</p> : null}
    </section>
  );
}

/** WhatsApp messages: the exact opt-in words, and Agree or Stop. The API stores their version and hash. */
export function WhatsAppPart({
  token,
  locale,
  whatsapp,
  tr,
}: {
  token: string;
  locale: Locale;
  whatsapp: AccountPrivacy["whatsapp"];
  tr: Translators;
}) {
  const { privacy: t } = tr;
  const en = locale === "en" ? null : tr.en.privacy;
  const tone: Tone = whatsapp.status === "in" ? "good" : "quiet";
  const words = whatsapp.words;
  const agreeing = whatsapp.status !== "in";
  return (
    <section aria-labelledby="whatsapp" className="mt-8 scroll-mt-4">
      <h2 id="whatsapp" className="mb-3 text-lg font-semibold">
        {t("whatsappTitle")}
      </h2>
      <div className="rounded-[20px] bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <Status tone={tone}>{t(`whatsappStatus.${whatsapp.status}`)}</Status>
          {whatsapp.status === "in" && whatsapp.at ? <span className="text-sm text-ink-2">{t("whatsappSince", { date: formatDate(whatsapp.at, locale) })}</span> : null}
        </div>
        <p lang={words.lang} className="mt-4 rounded-[14px] bg-surface-2 p-4 text-[15px] leading-relaxed">
          {words.text}
        </p>
        <form action={setWhatsAppMessages.bind(null, token)} className="mt-4">
          <input type="hidden" name="decision" value={agreeing ? "agree" : "withdraw"} />
          <input type="hidden" name="version" value={words.version} />
          <input type="hidden" name="sha256" value={words.sha256} />
          <input type="hidden" name="textLang" value={words.lang} />
          <input type="hidden" name="lang" value={locale} />
          {agreeing ? (
            <button className="min-h-14 w-full rounded-full bg-surface-2 px-5 py-3 text-lg font-semibold hover:bg-surface-3 active:translate-y-px">
              <DualLabel main={t("agree")} english={en ? en("agree") : null} />
            </button>
          ) : (
            <button className="flex min-h-12 w-full items-center justify-center rounded-full px-5 font-semibold text-bad hover:bg-surface-2">
              <DualLabel main={t("stop")} english={en ? en("stop") : null} />
            </button>
          )}
        </form>
      </div>
    </section>
  );
}

const complaintTone: Record<Grievance["state"], Tone> = { open: "watch", overdue: "bad", answered: "good" };

/** His complaints with the 90-day clock, the workshop's answers, and a form to raise one. */
export function ComplaintsPart({
  token,
  locale,
  grievances,
  days,
  sent,
  tr,
}: {
  token: string;
  locale: Locale;
  grievances: Grievance[];
  days: number;
  sent: boolean;
  tr: Translators;
}) {
  const { grievance: t } = tr;
  const en = locale === "en" ? null : tr.en.grievance;
  return (
    <section aria-labelledby="complaints" className="mt-8 scroll-mt-4">
      <h2 id="complaints" className="mb-1 text-lg font-semibold">
        {dualInline(t("title"), en ? en("title") : null)}
      </h2>
      <p className="mb-4 text-[15px] text-ink-2">{t("why", { days })}</p>

      {sent ? (
        <p role="status" className="mb-3 rounded-[14px] bg-surface p-4 font-medium">
          {t("sent")}
        </p>
      ) : null}

      {grievances.length === 0 ? (
        <p className="rounded-[20px] bg-surface p-5 text-ink-2">{t("none")}</p>
      ) : (
        <ul className="space-y-3">
          {grievances.map((g) => (
            <li key={g.id} className="rounded-[20px] bg-surface p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-ink-2">{t("raisedOn", { date: formatDate(g.raisedAt, locale) })}</span>
                <Status tone={complaintTone[g.state]}>{t(`status.${g.state}`)}</Status>
              </div>
              <p className="mt-2 break-words">{g.text}</p>
              {g.status === "open" ? (
                <p className={g.overdue ? "mt-2 text-sm text-bad" : "mt-2 text-sm text-ink-2"}>
                  {t("answerBy", { date: formatDate(g.dueDate, locale) })} ·{" "}
                  {g.overdue ? t("daysLate", { n: Math.abs(g.daysLeft) }) : t("daysLeft", { n: g.daysLeft })}
                </p>
              ) : (
                <div className="mt-3 rounded-[14px] bg-surface-2 p-4">
                  <p className="text-sm text-ink-2">{t("answer")}</p>
                  <p className="mt-1 break-words">{g.answer}</p>
                  {g.answeredAt ? <p className="mt-2 text-sm text-ink-2">{t("answeredOn", { date: formatDate(g.answeredAt, locale) })}</p> : null}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <details className="group mt-3 rounded-[20px] bg-surface">
        <summary className="flex min-h-14 cursor-pointer items-center justify-center rounded-[20px] px-5 text-center text-lg font-semibold text-gold-deep hover:bg-surface-2">
          <DualLabel main={t("raise")} english={en ? en("raise") : null} />
        </summary>
        <form action={raiseComplaint.bind(null, token)} className="space-y-3 px-5 pb-5">
          <input type="hidden" name="lang" value={locale} />
          <label htmlFor="complaint" className="block font-semibold">
            {t("label")}
          </label>
          <textarea
            id="complaint"
            name="text"
            required
            minLength={5}
            maxLength={1000}
            rows={4}
            placeholder={t("placeholder")}
            className="w-full resize-none rounded-[14px] bg-surface-2 p-4 text-base placeholder:text-ink-hint"
          />
          <button className="min-h-14 w-full rounded-full bg-ink px-5 py-3 text-lg font-semibold text-ground active:translate-y-px">
            <DualLabel main={t("send")} english={en ? en("send") : null} />
          </button>
        </form>
      </details>
    </section>
  );
}

/** A failed action's code, said plainly. */
export function accountErrorText(code: string, tr: Translators): string {
  switch (code) {
    case "NOTICE_NEEDED":
      return tr.notice("beforeOk");
    case "GUARDIAN_PENDING":
      return tr.privacy("guardianPending");
    case "GUARDIAN_REFUSED":
      return tr.privacy("guardianRefused");
    case "TEXT_CHANGED":
      return tr.notice("changed");
    case "TOO_SHORT":
      return tr.grievance("tooShort");
    default:
      return tr.common("tryAgain");
  }
}
