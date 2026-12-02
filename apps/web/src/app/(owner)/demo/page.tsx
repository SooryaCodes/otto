import { ArrowRight, Landmark, MessageCircle, RotateCcw, Smartphone, Tablet, UserCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { resetDemo, simulateReply, startDemo } from "@/app/actions";
import { ApiProblem } from "@/components/otto/api-problem";
import { Avatar } from "@/components/otto/avatar";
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
      const me = await api.me();
      return api.benchWaiting(isFakeApi() ? FAKE_WORKSHOP_ID : me.workshopId);
    }),
  );
  if (!res.ok) return <ApiProblem error={res.error} title="The sample workshop could not load" />;
  const waiting = res.data;

  const views = [
    { href: sampleLinks.confirm, label: "The confirm link a karigar gets", icon: MessageCircle },
    { href: sampleLinks.account, label: "A karigar's account", icon: Smartphone },
    { href: "/bench", label: "The bench tablet", icon: Tablet },
    { href: sampleLinks.record, label: "A lender's view", icon: Landmark },
    ...(sampleLinks.guardian ? [{ href: sampleLinks.guardian, label: "A parent's OK for a helper under 18", icon: UserCheck }] : []),
  ];

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="title">Sample workshop</h1>
          <p className="mt-2 text-ink-2">Made-up names and numbers. Here you answer as the karigar would.</p>
        </div>
        <Button asChild>
          <Link href="/board">
            Open today&apos;s board <ArrowRight />
          </Link>
        </Button>
      </header>

      {reset ? <p className="text-good">The sample workshop is back to its start.</p> : null}
      {typeof error === "string" ? <p className="text-bad">That did not work ({error}). Try again.</p> : null}

      {/* One column: the replies to make, then the other sides to look at. Two cards side by side left a hole under the shorter one. */}
      <div className="space-y-6">
        <section aria-labelledby="simulate" className="rounded-[20px] bg-surface p-2 sm:p-3">
          <div className="flex items-center justify-between gap-3 px-3 pt-3 pb-2">
            <h2 id="simulate" className="text-lg font-semibold">
              Waiting for a karigar
            </h2>
            <Simulated />
          </div>
          {waiting.length === 0 ? (
            <p className="px-3 pb-4 text-ink-2">Nothing is waiting. Start over to bring the sample back.</p>
          ) : (
            <ul>
              {waiting.map((w) => (
                <li key={w.weighingId} className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[14px] px-3 py-3">
                  <Avatar name={w.party.name} id={w.party.id} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      <Grams value={w.weight} />
                    </p>
                    <p className="text-sm text-ink-2">
                      {w.party.name} · {directionLabel[w.direction]}, {kindLabel[w.kind].toLowerCase()} · {w.lot.item}
                    </p>
                  </div>
                  <form action={simulateReply} className="flex w-full gap-2 pl-14 sm:w-auto sm:pl-0">
                    <input type="hidden" name="weighingId" value={w.weighingId} />
                    <Button type="submit" name="decision" value="ok" variant="secondary" size="sm">
                      Reply OK
                    </Button>
                    <Button type="submit" name="decision" value="problem" variant="ghost" size="sm" className="text-ink-2">
                      Problem
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="views" className="rounded-[20px] bg-surface p-2 sm:p-3">
          <h2 id="views" className="px-3 pt-3 pb-2 text-lg font-semibold">
            See it as
          </h2>
          <ul className="grid sm:grid-cols-2">
            {views.map(({ href, label, icon: Icon }) => (
              <li key={label}>
                <Link href={href} className="flex min-h-14 items-center gap-3 rounded-[14px] px-3 py-2 transition-colors hover:bg-surface-2">
                  <Icon aria-hidden className="size-[18px] text-ink-2" />
                  <span className="flex-1">{label}</span>
                  <ArrowRight aria-hidden className="size-4 text-ink-3" />
                </Link>
              </li>
            ))}
          </ul>
          <form action={resetDemo} className="px-3 pt-2 pb-2">
            <button className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-gold-deep hover:underline hover:underline-offset-4">
              <RotateCcw className="size-3.5" /> Start over
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

function StartDemo({ error }: { error?: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-12 text-center">
      <h1 className="title">Try the sample workshop</h1>
      <p className="mt-3 text-ink-2">Made-up karigars, lots and weighings. You open it as its owner.</p>
      {error ? <p className="mt-4 text-bad">The sample workshop is not available right now ({error}).</p> : null}
      <form action={startDemo} className="mt-8 w-full sm:w-auto">
        <Button type="submit" size="lg" className="w-full sm:w-auto">
          Open the sample workshop
        </Button>
      </form>
      <p className="mt-4 text-sm text-ink-2">If you are signed in to your own workshop, this signs you out of it.</p>
    </div>
  );
}
