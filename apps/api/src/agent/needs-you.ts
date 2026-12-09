import { type Decided, resolution } from '@otto/domain';
import { and, eq } from 'drizzle-orm';
import type { DbOrTx } from '../db/db.module.js';
import { agentActions } from '../db/schema.js';
import type { EventsService } from '../events/events.service.js';

/**
 * Something was decided (he said OK to a weight, the guardian agreed, a dispute closed). Every open
 * Needs you item that was about it is resolved, with the reason, in the same transaction as the
 * decision, and each one is an `agent.resolved` event in the chain. The rules are in @otto/domain.
 * A plain function, not a service, so the services that decide things can call it without a module cycle.
 */
export async function resolveNeedsYou(tx: DbOrTx, events: EventsService, workshopId: string, decided: Decided): Promise<string[]> {
  const open = await tx.select().from(agentActions).where(and(eq(agentActions.workshopId, workshopId), eq(agentActions.status, 'pending')));
  const resolved: string[] = [];
  for (const a of open) {
    const why = resolution({ kind: a.kind, lotId: a.lotId, partyId: a.partyId, data: (a.data ?? {}) as Record<string, unknown> }, decided);
    if (!why) continue;
    const [row] = await tx
      .update(agentActions)
      .set({ status: 'resolved', resolvedWhy: why, decidedAt: new Date(), decidedBy: 'otto' })
      .where(and(eq(agentActions.id, a.id), eq(agentActions.status, 'pending')))
      .returning({ id: agentActions.id });
    if (!row) continue;
    await events.append(tx, workshopId, { type: 'agent.resolved', lotId: a.lotId, data: { actionId: a.id, kind: a.kind, title: a.title, why, subject: decided } });
    resolved.push(a.id);
  }
  return resolved;
}
