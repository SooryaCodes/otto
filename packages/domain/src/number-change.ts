/**
 * A person's WhatsApp number is where his OK comes from, so changing it is an entry both sides
 * sign. The owner proposes a new number; it takes effect only when the karigar confirms from his
 * old number (a button tap) or at the bench with his PIN. If the old phone is lost, the owner can
 * force it with a written reason, which is logged and told to both numbers.
 */

export type NumberChangeStatus = 'pending' | 'confirmed' | 'refused' | 'forced' | 'cancelled';

/** Digits only, so "+91 10000 00001" and "911000000001" are the same number. */
export function numberDigits(n: string | null | undefined): string {
  return (n ?? '').replace(/[^0-9]/g, '');
}

export function sameNumber(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = numberDigits(a);
  return x.length > 0 && x === numberDigits(b);
}

/**
 * What a proposed number means for this person:
 * same: nothing to do; first: he has no number yet, so there is no old phone to confirm from and it
 * is set at once (as when he was added); confirm: it waits for him.
 */
export function planNumberChange(current: string | null, proposed: string | null): 'same' | 'first' | 'confirm' {
  if (numberDigits(current) === numberDigits(proposed)) return 'same';
  if (!numberDigits(current)) return 'first';
  return 'confirm';
}

/** A forced change needs a reason a person wrote, not a word or two. */
export const MIN_FORCE_REASON = 10;

export type NumberChangeAnswer =
  | { via: 'whatsapp'; decision: 'ok' | 'problem'; fromNumber: string }
  | { via: 'bench'; decision: 'ok' | 'problem'; pinOk: boolean }
  | { via: 'forced'; reason: string };

export type NumberChangeOutcome =
  | { ok: true; status: Exclude<NumberChangeStatus, 'pending' | 'cancelled'>; applies: boolean }
  | { ok: false; code: 'NOT_PENDING' | 'WRONG_NUMBER' | 'BAD_PIN' | 'REASON_TOO_SHORT' };

/**
 * Decides a pending number change. A tap counts only from the old number (the one the change
 * moves away from), never from the new one, so whoever holds the new phone cannot approve it.
 * `applies` says whether the person's number now changes.
 */
export function decideNumberChange(change: { status: NumberChangeStatus; fromNumber: string | null }, answer: NumberChangeAnswer): NumberChangeOutcome {
  if (change.status !== 'pending') return { ok: false, code: 'NOT_PENDING' };
  if (answer.via === 'forced') {
    if (answer.reason.trim().length < MIN_FORCE_REASON) return { ok: false, code: 'REASON_TOO_SHORT' };
    return { ok: true, status: 'forced', applies: true };
  }
  if (answer.via === 'whatsapp' && !sameNumber(change.fromNumber, answer.fromNumber)) return { ok: false, code: 'WRONG_NUMBER' };
  if (answer.via === 'bench' && !answer.pinOk) return { ok: false, code: 'BAD_PIN' };
  return answer.decision === 'ok' ? { ok: true, status: 'confirmed', applies: true } : { ok: true, status: 'refused', applies: false };
}
