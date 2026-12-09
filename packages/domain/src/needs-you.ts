/**
 * Needs you: the owner's alerts and Otto AI's drafts. An item stays open until a person decides it,
 * or until what it is about is decided somewhere else: he says OK to the weight the owner was asked to
 * hand over, the guardian agrees, the dispute behind a touch alert closes. Then the item is resolved,
 * with the reason, and leaves the list. Nothing is deleted; resolved items can still be shown.
 */

/** Something decided elsewhere that can make an open item moot. */
export type Decided =
  | { subject: 'weighing'; id: string; outcome: 'locked' | 'disputed' }
  | { subject: 'money'; id: string; outcome: 'locked' | 'disputed' }
  | { subject: 'dispute'; id: string; weighingId: string; outcome: 'closed' }
  | { subject: 'away'; id: string; outcome: 'confirmed' | 'cancelled' }
  | { subject: 'number_change'; id: string; outcome: 'confirmed' | 'refused' | 'forced' | 'cancelled' }
  | { subject: 'settlement'; id: string; outcome: 'approved' | 'questioned' }
  /** id is the person under 18 whose guardian answered. */
  | { subject: 'guardian'; id: string; outcome: 'confirmed' | 'refused' }
  | { subject: 'grievance'; id: string; outcome: 'answered' }
  | { subject: 'lot'; id: string; outcome: 'closed' };

/** An open item as stored: its kind, lot and person, and its data (with `key`, and the ids it is about). */
export interface OpenItem {
  kind: string;
  lotId?: string | null;
  partyId?: string | null;
  data: Record<string, unknown>;
}

/** The ids an item is about. Items made before subjects were written down are read from their key. */
export interface ItemSubject {
  /** What sort of item: waits for his answer, a touch alert, a complaint, a lot's plan, or other. */
  role: 'answer' | 'touch' | 'grievance' | 'plan' | 'other';
  /** For an item waiting for an answer: what was not sent (confirm_weighing, confirm_money, away_proposed, ...). */
  purpose: string | null;
  recipient: 'self' | 'guardian';
  ids: string[];
}

const str = (v: unknown) => (typeof v === 'string' && v ? v : null);

export function itemSubject(item: OpenItem): ItemSubject {
  const d = item.data ?? {};
  const key = str(d.key) ?? '';
  const parts = key.split(':');
  const ids = new Set<string>();
  for (const f of ['subject', 'weighingId', 'moneyId', 'awayId', 'numberChangeId', 'settlementId', 'grievanceId'] as const) {
    const v = str(d[f]);
    if (v) ids.add(v);
  }
  const recipient = d.recipient === 'guardian' || parts[2] === 'guardian' ? 'guardian' : 'self';
  // A message the send policy did not send, given to the owner with the link: withheld:<id>:<recipient>:<purpose>.
  if (parts[0] === 'withheld') {
    if (parts[1]) ids.add(parts[1]);
    return { role: 'answer', purpose: str(d.purpose) ?? parts[3] ?? null, recipient, ids: [...ids] };
  }
  // The reminder ladder's last rung: <weighingId>:tell_owner.
  if (parts[1] === 'tell_owner') {
    if (parts[0]) ids.add(parts[0]);
    return { role: 'answer', purpose: 'confirm_weighing', recipient: 'self', ids: [...ids] };
  }
  if (parts[0] === 'touch') {
    if (parts[1]) ids.add(parts[1]);
    return { role: 'touch', purpose: null, recipient: 'self', ids: [...ids] };
  }
  if (parts[0] === 'grievance') {
    if (parts[1]) ids.add(parts[1]);
    return { role: 'grievance', purpose: null, recipient: 'self', ids: [...ids] };
  }
  if (item.kind === 'replan' || item.kind === 'reminder') {
    if (item.lotId) ids.add(item.lotId);
    return { role: 'plan', purpose: null, recipient: 'self', ids: [...ids] };
  }
  return { role: 'other', purpose: null, recipient: 'self', ids: [...ids] };
}

/** Which purposes each subject answers: a weight to confirm is answered by his OK or Problem on it, and so on. */
const ANSWERED_BY: Record<string, Decided['subject']> = {
  confirm_weighing: 'weighing',
  reminder: 'weighing',
  confirm_money: 'money',
  away_proposed: 'away',
  number_change_ask: 'number_change',
  settlement_ready: 'settlement',
  guardian_consent: 'guardian',
};

const WHY: { [S in Decided['subject']]: Record<Extract<Decided, { subject: S }>['outcome'], string> } = {
  weighing: { locked: 'Confirmed by both sides. The weight is locked.', disputed: 'A problem was raised. A dispute is open.' },
  money: { locked: 'He confirmed he got the money. It is locked.', disputed: 'He said Problem to this money.' },
  dispute: { closed: 'The dispute is closed.' },
  away: { confirmed: 'He confirmed the away dates.', cancelled: 'The away dates were taken off.' },
  number_change: {
    confirmed: 'He confirmed the new number.',
    refused: 'He said Problem. His number stays as it was.',
    forced: 'The owner changed the number with a written reason.',
    cancelled: 'A newer number replaced this request.',
  },
  settlement: { approved: 'He approved the settlement.', questioned: 'He questioned the settlement.' },
  guardian: { confirmed: 'The guardian agreed.', refused: 'The guardian said no.' },
  grievance: { answered: 'The complaint was answered.' },
  lot: { closed: 'The lot is closed.' },
};

/** The plain reason an item is resolved by this decision, as the owner reads it. */
export function resolvedWhy(decided: Decided): string {
  return (WHY[decided.subject] as Record<string, string>)[decided.outcome]!;
}

/**
 * Whether this decision makes the open item moot, and why. Null: the item still needs the owner.
 *
 * - A message he was never sent (the owner was given the link instead), or a reminder that reached the
 *   owner, is moot once he answers it by any means: OK, Problem, the bench, the link.
 * - A touch alert stays while its weighing waits or is in dispute; it goes when the return locks or the
 *   dispute about it closes.
 * - A complaint's alert goes when the complaint is answered.
 * - A re-plan or reminder for a lot goes when the lot closes.
 */
export function resolution(item: OpenItem, decided: Decided): string | null {
  const s = itemSubject(item);
  const why = resolvedWhy(decided);
  switch (s.role) {
    case 'answer': {
      const answeredBy = s.purpose ? ANSWERED_BY[s.purpose] : undefined;
      if (answeredBy !== decided.subject) return null;
      if (decided.subject === 'guardian') return s.recipient === 'guardian' && (item.partyId === decided.id || s.ids.includes(decided.id)) ? why : null;
      return s.ids.includes(decided.id) ? why : null;
    }
    case 'touch':
      if (decided.subject === 'weighing' && decided.outcome === 'locked' && s.ids.includes(decided.id)) return why;
      if (decided.subject === 'dispute' && s.ids.includes(decided.weighingId)) return why;
      return null;
    case 'grievance':
      return decided.subject === 'grievance' && s.ids.includes(decided.id) ? why : null;
    case 'plan':
      return decided.subject === 'lot' && (item.lotId === decided.id || s.ids.includes(decided.id)) ? why : null;
    default:
      return null;
  }
}
