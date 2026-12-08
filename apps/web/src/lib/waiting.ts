import { formatWeight, parseWeight } from "@otto/domain";
import { isFakeApi, type BenchWaiting, type OttoApi } from "@/lib/api";
import { FAKE_WORKSHOP_ID } from "@/lib/api/fixtures";
import { load } from "@/lib/load";

/**
 * Weights that went out or came back and still wait for the other side's OK. They are not in the
 * ledger yet, so a karigar's gold held and a lot's given weight leave them out; the owner still needs
 * to see that the metal has moved. Best effort: an empty list if the call fails.
 */
export async function waitingForOk(api: OttoApi): Promise<BenchWaiting[]> {
  const res = await load(async () => {
    const me = await api.me();
    return api.benchWaiting(isFakeApi() ? FAKE_WORKSHOP_ID : me.workshopId);
  });
  return res.ok ? res.data : [];
}

/** The total of some waiting weights, in the domain's milligrams, written back as a weight. */
export function waitingTotal(items: readonly BenchWaiting[]): string | null {
  const read = items.filter((w) => w.weight);
  if (read.length === 0) return null;
  return formatWeight(read.reduce((sum, w) => sum + parseWeight(w.weight!), 0));
}
