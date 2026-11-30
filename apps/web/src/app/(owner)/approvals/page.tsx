import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { approveDraft, rejectDraft } from "@/app/actions";
import { ApiProblem } from "@/components/otto/api-problem";
import { Pill } from "@/components/otto/pill";
import { Simulated } from "@/components/otto/simulated";
import { Button } from "@/components/ui/button";
import type { AgentAction } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { agentKindLabel } from "@/lib/labels";
import { load } from "@/lib/load";
import { orLogin, ownerApi } from "@/lib/session";

export const metadata: Metadata = { title: "Otto AI" };

export default async function ApprovalsPage() {
  const api = await ownerApi("/approvals");
  const res = await load(() => orLogin("/approvals", () => api.listAgentActions()));

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div className="flex flex-col items-center gap-3 text-center">
        <Image src="/otto.png" alt="" width={72} height={66} />
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Otto AI needs you</h1>
        <p className="max-w-xl text-muted-foreground">
          Otto AI drafts reminders, new plans, settlements and papers. Nothing is sent, filed or paid until you approve it. The
          numbers come from code, not from the model.
        </p>
      </div>
      {res.ok ? <Queue actions={res.data} /> : <ApiProblem error={res.error} title="The approval queue could not load" />}
    </div>
  );
}

function Queue({ actions }: { actions: AgentAction[] }) {
  const pending = actions.filter((a) => a.status === "pending");
  const done = actions.filter((a) => a.status !== "pending");
  return (
    <>
      {pending.length === 0 ? (
        <p className="rounded-xl border bg-card p-6 text-center text-muted-foreground">Nothing is waiting. Otto AI will ask when it needs you.</p>
      ) : (
        <ul className="space-y-4">
          {pending.map((a) => (
            <Draft key={a.id} action={a} />
          ))}
        </ul>
      )}
      {done.length > 0 ? (
        <section aria-labelledby="done" className="space-y-2">
          <h2 id="done" className="text-lg font-semibold">
            Decided
          </h2>
          <ul className="divide-y rounded-xl border bg-card">
            {done.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="min-w-0 truncate">{a.title}</span>
                <Pill tone={a.status === "rejected" ? "alert" : "dark"}>{a.status === "rejected" ? "Rejected" : a.status === "sent" ? "Sent" : "Approved"}</Pill>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function Draft({ action: a }: { action: AgentAction }) {
  const approve = approveDraft.bind(null, a.id);
  const reject = rejectDraft.bind(null, a.id);
  return (
    <li className="rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone="gold">{agentKindLabel[a.kind] ?? a.kind}</Pill>
        {a.data?.simulated ? <Simulated /> : null}
        <span className="ml-auto text-xs text-muted-foreground">{formatDateTime(a.createdAt)}</span>
      </div>
      <h2 className="mt-3 text-lg font-semibold">{a.title}</h2>
      <p className="mt-2 text-sm leading-relaxed whitespace-pre-line">{a.body}</p>
      <p className="mt-3 text-xs text-muted-foreground">
        {a.source === 'lyzr' ? `Drafted by Otto AI${a.model ? ` (${a.model})` : ''}` : a.source === 'simulated' ? 'Drafted from a template (simulated)' : 'Drafted by Otto from rules'}
        {a.confidence != null ? <> · <span className="num">{a.confidence}%</span> sure</> : null}
        {a.reason ? ` · ${a.reason}` : null}
        {a.lotId ? (
          <>
            {" · "}
            <Link href={`/lots/${a.lotId}`} className="font-medium text-gold hover:underline">
              See the lot
            </Link>
          </>
        ) : null}
      </p>

      <div className="mt-4 flex flex-wrap items-start gap-2">
        <form action={approve}>
          <Button type="submit" className="h-10 rounded-full px-5">
            Approve
          </Button>
        </form>
        <details className="group">
          <summary className="inline-flex h-10 cursor-pointer list-none items-center rounded-full border px-5 text-sm font-medium hover:bg-sand">Edit</summary>
          <form action={approve} className="mt-3 w-full space-y-2 sm:w-[32rem]">
            <label htmlFor={`edit-${a.id}`} className="text-sm text-muted-foreground">
              Change the text, then approve
            </label>
            <textarea id={`edit-${a.id}`} name="editedText" defaultValue={a.body} rows={5} className="w-full rounded-lg border bg-background p-3 text-sm" />
            <Button type="submit" className="h-10 rounded-full px-5">
              Approve edited text
            </Button>
          </form>
        </details>
        <details className="group">
          <summary className="inline-flex h-10 cursor-pointer list-none items-center rounded-full px-5 text-sm font-medium text-muted-foreground hover:bg-sand">
            Reject
          </summary>
          <form action={reject} className="mt-3 w-full space-y-2 sm:w-[32rem]">
            <label htmlFor={`reason-${a.id}`} className="text-sm text-muted-foreground">
              Why? (optional, it helps Otto AI)
            </label>
            <input id={`reason-${a.id}`} name="reason" className="h-10 w-full rounded-lg border bg-background px-3 text-sm" />
            <Button type="submit" variant="destructive" className="h-10 rounded-full px-5">
              Reject draft
            </Button>
          </form>
        </details>
      </div>
    </li>
  );
}
