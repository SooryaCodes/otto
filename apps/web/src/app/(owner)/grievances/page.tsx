import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { answerComplaint } from "@/app/trust-actions";
import { ApiProblem } from "@/components/otto/api-problem";
import { Avatar } from "@/components/otto/avatar";
import { Disclosure } from "@/components/otto/disclosure";
import { Simulated } from "@/components/otto/simulated";
import { Status } from "@/components/otto/status";
import { Button } from "@/components/ui/button";
import { localeEnglishNames } from "@/i18n/locales";
import type { GrievanceVia, OwnerGrievance } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/format";
import type { Tone } from "@/lib/labels";
import { load } from "@/lib/load";
import { orLogin, ownerApi } from "@/lib/session";

export const metadata: Metadata = { title: "Complaints" };

const viaLabel: Record<GrievanceVia, string> = {
  link: "By link",
  whatsapp: "On WhatsApp",
  voice: "Voice note",
  in_person: "In person",
};

function days(n: number): string {
  return n === 1 ? "1 day" : `${n} days`;
}

/** The 90-day clock as a status: late in the bad tone, the last two weeks in the watch tone. */
function clock(g: OwnerGrievance): { tone: Tone; text: string } {
  if (g.overdue) return { tone: "bad", text: `${days(Math.abs(g.daysLeft))} late` };
  if (g.daysLeft === 0) return { tone: "watch", text: "Due today" };
  return { tone: g.daysLeft <= 14 ? "watch" : "quiet", text: `${days(g.daysLeft)} left` };
}

const errorText: Record<string, string> = {
  TOO_SHORT: "Write a little more before sending.",
  ALREADY_ANSWERED: "This complaint already has an answer.",
};

/**
 * Complaints from karigars, open ones first with their 90-day clock, each with a box to answer.
 * Answered ones below, with whether the answer came in time.
 */
export default async function GrievancesPage({ searchParams }: PageProps<"/grievances">) {
  const sp = await searchParams;
  const api = await ownerApi("/grievances");
  const res = await load(() => orLogin("/grievances", () => api.listGrievances()));
  if (!res.ok) return <ApiProblem error={res.error} />;

  const open = res.data.filter((g) => g.status === "open").sort((a, b) => a.daysLeft - b.daysLeft);
  const answered = res.data
    .filter((g) => g.status === "answered")
    .sort((a, b) => Date.parse(b.answeredAt ?? b.raisedAt) - Date.parse(a.answeredAt ?? a.raisedAt));
  const failedId = typeof sp.g === "string" && typeof sp.error === "string" ? sp.g : null;
  const failed = typeof sp.error === "string" ? (errorText[sp.error] ?? `That did not go through (${sp.error}). Try again.`) : null;

  return (
    <div className="space-y-10">
      <header>
        <h1 className="title">Complaints</h1>
        <p className="mt-2 text-ink-2">Answer each one within 90 days.</p>
        <Disclosure label="Why?" className="mt-1">
          The DPDP Rules 2025 say a complaint must be answered within 90 days. The clock starts when a karigar raises one, by link, on WhatsApp, by voice
          note or in person, and stops when you answer. Your answer stays with the complaint, and the karigar sees it on his account.
        </Disclosure>
      </header>

      {sp.answered ? (
        <p role="status" className="text-good">
          Answer sent.
        </p>
      ) : null}

      <section aria-labelledby="open" className="space-y-4">
        <h2 id="open" className="text-lg font-semibold">
          Open {open.length > 0 ? <span className="num text-ink-2">{open.length}</span> : null}
        </h2>
        {open.length === 0 ? (
          <p className="rounded-[20px] bg-surface p-6 text-ink-2">No open complaints. When a karigar raises one, it shows here with its clock.</p>
        ) : (
          <ul className="space-y-4">
            {open.map((g) => (
              <OpenComplaint key={g.id} g={g} error={failedId === g.id ? failed : null} />
            ))}
          </ul>
        )}
      </section>

      {answered.length > 0 ? (
        <section aria-labelledby="answered" className="space-y-4">
          <h2 id="answered" className="text-lg font-semibold">
            Answered
          </h2>
          <ul className="rounded-[20px] bg-surface p-2 sm:p-3">
            {answered.map((g) => (
              <li key={g.id} className="rounded-[14px] px-3 py-4">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={g.party.name} id={g.party.id} />
                    <div className="min-w-0">
                      <p className="font-medium">{g.party.name}</p>
                      <p className="text-sm text-ink-2">
                        {viaLabel[g.via]} · raised {formatDate(g.raisedAt)}
                      </p>
                    </div>
                  </div>
                  <Status tone={g.answeredLate ? "bad" : "good"}>{g.answeredLate ? "Answered late" : "Answered on time"}</Status>
                </div>
                <div className="mt-3 space-y-2 sm:pl-[52px]">
                  <p className="break-words text-ink-2">{g.text}</p>
                  {g.audioUrl ? <audio controls preload="none" src={g.audioUrl} className="h-10 w-full max-w-md" /> : null}
                  <p className="break-words">
                    <span className="text-ink-2">Your answer, {formatDate(g.answeredAt)}: </span>
                    {g.answer}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function OpenComplaint({ g, error }: { g: OwnerGrievance; error: string | null }) {
  const c = clock(g);
  return (
    <li id={g.id} className="scroll-mt-6 rounded-[20px] bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={g.party.name} id={g.party.id} />
          <div className="min-w-0">
            <p className="font-medium">{g.party.name}</p>
            <p className="text-sm text-ink-2">
              {viaLabel[g.via]} · {formatDateTime(g.raisedAt)} · {localeEnglishNames[g.party.language] ?? g.party.language}
            </p>
          </div>
        </div>
        <div className="text-right">
          <Status tone={c.tone}>{c.text}</Status>
          <p className="mt-0.5 text-sm text-ink-2">Answer by {formatDate(g.dueDate)}</p>
        </div>
      </div>

      {/* Everything under the name starts on the name's edge, as in the answered list below. */}
      <div className="sm:pl-[52px]">
      <p className="mt-4 text-[17px] leading-relaxed break-words">{g.text}</p>
      {g.audioUrl ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <audio controls preload="none" src={g.audioUrl} className="h-10 w-full max-w-md" />
          {g.audioUrl.startsWith("/sample-voice") ? <Simulated>Sample audio</Simulated> : null}
        </div>
      ) : null}
      {g.lotId ? (
        <Link href={`/lots/${encodeURIComponent(g.lotId)}`} className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-gold-deep hover:underline hover:underline-offset-4">
          Open the lot <ArrowRight className="size-4" />
        </Link>
      ) : null}

      <form action={answerComplaint.bind(null, g.id)} className="mt-4 space-y-3">
        <label htmlFor={`answer-${g.id}`} className="block text-sm text-ink-2">
          Your answer to {g.party.name}
        </label>
        <textarea
          id={`answer-${g.id}`}
          name="answer"
          required
          minLength={2}
          maxLength={1000}
          rows={3}
          placeholder="What you checked and what you did."
          className="w-full resize-none rounded-[14px] bg-surface-2 p-4 text-base placeholder:text-ink-hint"
        />
        {error ? <p className="text-bad">{error}</p> : null}
        <Button type="submit">Send answer</Button>
      </form>
      </div>
    </li>
  );
}
