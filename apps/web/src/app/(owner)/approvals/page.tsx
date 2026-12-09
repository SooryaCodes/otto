import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { approveDraft, rejectDraft } from "@/app/actions";
import { ApiProblem } from "@/components/otto/api-problem";
import { Disclosure } from "@/components/otto/disclosure";
import { DraftActions } from "@/components/otto/draft-actions";
import { EmptyState } from "@/components/otto/empty-state";
import { Simulated } from "@/components/otto/simulated";
import { Status } from "@/components/otto/status";
import type { AgentAction } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { agentKindLabel } from "@/lib/labels";
import { load } from "@/lib/load";
import { orLogin, ownerApi } from "@/lib/session";

export const metadata: Metadata = { title: "Otto AI" };

export default async function ApprovalsPage({ searchParams }: PageProps<"/approvals">) {
  const sp = await searchParams;
  const api = await ownerApi("/approvals");
  // Resolved items (decided elsewhere: he said OK, the guardian agreed) are left out of the queue; asked for apart.
  const res = await load(() => orLogin("/approvals", () => Promise.all([api.listAgentActions(), api.listAgentActions("resolved")])));
  if (!res.ok) return <ApiProblem error={res.error} title="The approval queue could not load" />;

  const [all, resolved] = res.data;
  const pending = all.filter((a) => a.status === "pending");
  const done = all.filter((a) => a.status !== "pending" && a.status !== "resolved");
  // The draft in front: the one asked for (?d=), else the first waiting.
  const current = pending.find((a) => a.id === sp.d) ?? pending[0];
  const next = pending.filter((a) => a !== current);

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="title">Otto AI</h1>
        <p className="text-ink-2">{pending.length === 0 ? "Nothing waiting" : pending.length === 1 ? "1 draft waiting" : `${pending.length} drafts waiting`}</p>
      </header>

      {current ? (
        <Draft action={current} />
      ) : (
        <EmptyState art="slips">Nothing is waiting. Otto AI will ask when it needs you.</EmptyState>
      )}

      {next.length > 0 ? (
        <section aria-labelledby="next" className="space-y-4">
          <h2 id="next" className="text-lg font-semibold">
            Next
          </h2>
          <ul className="rounded-[20px] bg-surface p-2 sm:p-3">
            {next.map((a) => (
              <li key={a.id}>
                <Link href={`/approvals?d=${encodeURIComponent(a.id)}`} className="flex min-h-16 items-center gap-4 rounded-[14px] px-3 py-3 transition-colors hover:bg-surface-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium sm:truncate">{a.title}</p>
                    <p className="text-sm text-ink-2">
                      {agentKindLabel[a.kind] ?? a.kind} · {formatDateTime(a.createdAt)}
                    </p>
                  </div>
                  <span className="hidden items-center gap-1 text-sm font-medium text-gold-deep sm:inline-flex">
                    Review <ArrowRight className="size-4" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {resolved.length > 0 ? (
        <Disclosure label={`Resolved (${resolved.length})`} bodyClassName="text-base text-ink">
          <p className="mb-3 text-[15px] text-ink-2">What these were about was decided somewhere else, so they left the queue. Nothing was sent or changed by them.</p>
          <ul className="rounded-[20px] bg-surface p-2 sm:p-3">
            {resolved.map((a) => (
              <li key={a.id} className="flex min-h-14 flex-col gap-0.5 px-3 py-2">
                <span className="min-w-0 font-medium">{a.title}</span>
                <span className="text-sm text-ink-2">
                  {a.resolvedWhy ?? "Decided elsewhere."}
                  {a.decidedAt ? ` ${formatDateTime(a.decidedAt)}` : null}
                </span>
              </li>
            ))}
          </ul>
        </Disclosure>
      ) : null}

      {done.length > 0 ? (
        <Disclosure label={`Decided (${done.length})`} bodyClassName="text-base text-ink">
          <ul className="rounded-[20px] bg-surface p-2 sm:p-3">
            {done.map((a) => (
              <li key={a.id} className="flex min-h-14 items-center justify-between gap-4 px-3 py-2">
                <span className="min-w-0 truncate">{a.title}</span>
                <Status tone={a.status === "rejected" ? "bad" : "good"}>{a.status === "rejected" ? "Rejected" : a.status === "sent" ? "Sent" : "Approved"}</Status>
              </li>
            ))}
          </ul>
        </Disclosure>
      ) : null}
    </div>
  );
}

function Draft({ action: a }: { action: AgentAction }) {
  const source =
    a.source === "lyzr" ? "Drafted by Otto AI." : a.source === "simulated" ? "Drafted from a template." : "Drafted by Otto from its rules.";
  return (
    <article className="rounded-[20px] bg-surface p-5 sm:p-8">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
        <span>{agentKindLabel[a.kind] ?? a.kind}</span>
        <span>{formatDateTime(a.createdAt)}</span>
        {a.data?.simulated || a.source === "simulated" ? <Simulated /> : null}
      </p>
      <h2 className="mt-3 display text-[28px] leading-tight sm:text-[32px]">{a.title}</h2>
      <p className="mt-4 max-w-2xl text-[17px] leading-relaxed whitespace-pre-line">{a.body}</p>

      <div className="mt-8">
        <DraftActions id={a.id} body={a.body} approve={approveDraft.bind(null, a.id)} reject={rejectDraft.bind(null, a.id)} />
      </div>

      <Disclosure label="Why?" className="mt-6">
        <p>
          {a.reason ? `${a.reason} ` : null}
          {source}
          {a.confidence != null ? (
            <>
              {" "}
              <span className="num">{a.confidence}%</span> sure.
            </>
          ) : null}{" "}
          Nothing is sent, filed or paid until you approve. The numbers come from Otto&apos;s rules, not from the AI.
        </p>
        {a.lotId ? (
          <Link href={`/lots/${a.lotId}`} className="mt-1 inline-flex min-h-11 items-center font-medium text-gold-deep hover:underline hover:underline-offset-4">
            See the lot
          </Link>
        ) : null}
      </Disclosure>
    </article>
  );
}
