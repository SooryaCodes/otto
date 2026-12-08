import { ArrowRight, CircleCheck, Landmark, MessageCircle, RotateCcw, Smartphone, Tablet, TriangleAlert, UserCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { resetDemo, simulateReply, startDemo } from "@/app/actions";
import { ApiProblem } from "@/components/otto/api-problem";
import { Art } from "@/components/otto/art";
import { Avatar } from "@/components/otto/avatar";
import { Grams } from "@/components/otto/grams";
import { Simulated } from "@/components/otto/simulated";
import { Button } from "@/components/ui/button";
import { getApi, isFakeApi, type OttoApi } from "@/lib/api";
import { FAKE_WORKSHOP_ID } from "@/lib/api/fixtures";
import { getSampleLinks, inDemo } from "@/lib/demo";
import { directionLabel, kindLabel } from "@/lib/labels";
import { load } from "@/lib/load";
import { getSessionToken, orLogin } from "@/lib/session";

export const metadata: Metadata = { title: "Sample workshop" };

export default async function DemoPage({ searchParams }: PageProps<"/demo">) {
  const sampleLinks = await getSampleLinks();
  const { error, reset, did } = await searchParams;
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
  const replied = typeof did === "string" ? await replyOutcome(api, did) : null;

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
          {replied ? <Replied {...replied} /> : null}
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
        <input type="hidden" name="confirm" value="1" />
        <Button type="submit" size="lg" className="w-full sm:w-auto">
          Open the sample workshop
        </Button>
      </form>
      <p className="mt-4 text-sm text-ink-2">If you are signed in to your own workshop, this signs you out of it.</p>
    </div>
  );
}

interface Outcome {
  name: string;
  weight: string | null;
  lotId: string;
  status: string;
}

/** What the reply just did, read back from the ledger: the weighing's status and whose lot it is. */
async function replyOutcome(api: OttoApi, weighingId: string): Promise<Outcome | null> {
  const res = await load(async () => {
    const w = await api.getWeighing(weighingId);
    if (!w.lotId) return null;
    const lot = await api.getLot(w.lotId);
    return { name: lot.karigar.name, weight: w.weight, lotId: lot.id, status: w.status };
  });
  return res.ok ? res.data : null;
}

/**
 * The answer to "what did that do?": the moment a weighing locks is the product's whole point, so the
 * sample says it in words and sends the owner to the lot where it now sits, instead of the row just vanishing.
 */
function Replied({ name, weight, lotId, status }: Outcome) {
  const locked = status === "locked";
  return (
    <div role="status" className="mx-1 mb-2 flex items-center gap-4 rounded-[16px] bg-gold-wash p-4 sm:mx-0">
      {locked ? (
        <Art name="handover" size="spot" enter={false} className="-my-1 shrink-0" />
      ) : (
        <TriangleAlert aria-hidden className="size-6 shrink-0 text-watch" />
      )}
      <div className="min-w-0">
        <p className="font-semibold">
          {locked ? <CircleCheck aria-hidden className="mr-1.5 inline size-[18px] -translate-y-px align-middle text-good" /> : null}
          {locked ? (
            <>
              {name} said OK. <Grams value={weight} /> is locked, signed by both sides.
            </>
          ) : (
            <>
              {name} said Problem. <Grams value={weight} /> is not locked.
            </>
          )}
        </p>
        <p className="mt-1 text-[15px] text-ink-2">
          {locked ? "It now counts in the gold he holds, and neither side can change it alone." : "The lot shows the problem. You weigh it again together."}
        </p>
        <Link href={`/lots/${lotId}`} className="mt-1 inline-flex min-h-11 items-center gap-1 text-[15px] font-medium text-gold-deep hover:underline hover:underline-offset-4">
          See it on the lot <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
    </div>
  );
}
