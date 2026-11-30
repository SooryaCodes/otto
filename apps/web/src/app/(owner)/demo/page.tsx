import { MessageCircleReply, RotateCcw } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { resetDemo, simulateReply, startDemo } from "@/app/actions";
import { ApiProblem } from "@/components/otto/api-problem";
import { BoardView } from "@/components/otto/board-view";
import { Grams } from "@/components/otto/grams";
import { Simulated } from "@/components/otto/simulated";
import { Button } from "@/components/ui/button";
import { getApi, isFakeApi } from "@/lib/api";
import { FAKE_WORKSHOP_ID } from "@/lib/api/fixtures";
import { getSampleLinks, inDemo } from "@/lib/demo";
import { directionLabel, kindLabel } from "@/lib/labels";
import { load } from "@/lib/load";
import { getSessionToken, orLogin } from "@/lib/session";

export const metadata: Metadata = { title: "Sample workshop" };

export default async function DemoPage({ searchParams }: PageProps<"/demo">) {
  const sampleLinks = await getSampleLinks();
  const { error, reset } = await searchParams;
  const token = await getSessionToken();

  if (!(await inDemo()) || !token) return <StartDemo error={typeof error === "string" ? error : undefined} />;

  const api = getApi(token);
  const res = await load(() =>
    orLogin("/demo", async () => {
      const [board, me] = await Promise.all([api.getBoard(), api.me()]);
      const lots = board.lots ?? (await api.listLots({ status: "open" }));
      const waiting = await api.benchWaiting(isFakeApi() ? FAKE_WORKSHOP_ID : me.workshopId);
      return { board, lots, waiting };
    }),
  );
  if (!res.ok) return <ApiProblem error={res.error} title="The sample workshop could not load" />;
  const { board, lots, waiting } = res.data;

  return (
    <div className="space-y-10">
      <section className="mx-auto max-w-3xl rounded-2xl border border-dashed border-gold-accent/60 bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-center gap-2 text-center">
          <Simulated />
          <h1 className="text-lg font-semibold">Demo mode: a sample workshop</h1>
        </div>
        <p className="mx-auto mt-2 max-w-xl text-center text-sm text-muted-foreground">
          Placeholder names and numbers, nothing real. WhatsApp replies are simulated here: tap a button below and the karigar&apos;s
          OK or Problem goes through the same path a real reply takes.
        </p>
        {reset ? <p className="mt-2 text-center text-sm text-gold">The sample workshop is back to its start.</p> : null}
        {typeof error === "string" ? <p className="mt-2 text-center text-sm text-alert">That did not work ({error}). Try again.</p> : null}

        <div id="simulate" className="mt-5 space-y-2">
          <h2 className="text-center text-sm font-medium">Simulate karigar reply</h2>
          {waiting.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground">Nothing is waiting for a reply. Start over to bring the sample back.</p>
          ) : (
            <ul className="space-y-2">
              {waiting.map((w) => (
                <li key={w.weighingId} className="flex flex-col gap-3 rounded-xl bg-sand/60 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-sm">
                    <span className="font-medium">{w.party.name}</span> · {directionLabel[w.direction]}, {kindLabel[w.kind].toLowerCase()} ·{" "}
                    <Grams value={w.weight} /> · {w.lot.ref} {w.lot.item}
                  </div>
                  <form action={simulateReply} className="flex gap-2">
                    <input type="hidden" name="weighingId" value={w.weighingId} />
                    <Button type="submit" name="decision" value="ok" size="sm" className="h-9 px-4">
                      <MessageCircleReply /> Simulate OK
                    </Button>
                    <Button type="submit" name="decision" value="problem" size="sm" variant="outline" className="h-9 px-4">
                      Simulate Problem
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm">
          <Link href={sampleLinks.confirm} className="font-medium text-gold hover:underline">
            The confirm link a karigar gets
          </Link>
          <Link href={sampleLinks.account} className="font-medium text-gold hover:underline">
            A karigar&apos;s account
          </Link>
          <Link href="/bench" className="font-medium text-gold hover:underline">
            Bench tablet
          </Link>
          <Link href={sampleLinks.record} className="font-medium text-gold hover:underline">
            A lender&apos;s view
          </Link>
          <form action={resetDemo}>
            <button className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground">
              <RotateCcw className="size-3.5" /> Start over
            </button>
          </form>
        </div>
      </section>

      <BoardView board={board} lots={lots} today={new Date().toISOString()} />
    </div>
  );
}

function StartDemo({ error }: { error?: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-10 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">Try the sample workshop</h1>
      <p className="text-muted-foreground">
        A workshop with placeholder karigars, lots and weighings. You sign in as its owner. Replies from karigars are simulated.
      </p>
      <Simulated />
      {error ? <p className="text-sm text-alert">The sample workshop is not available right now ({error}).</p> : null}
      <form action={startDemo}>
        <Button type="submit" className="h-12 rounded-full px-6 text-base">
          Open the sample workshop
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">If you are signed in to your own workshop, this signs you out of it.</p>
    </div>
  );
}
