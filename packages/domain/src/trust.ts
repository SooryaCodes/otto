/**
 * Rules that protect the person on the other side of the scale: a guardian's OK before anyone under
 * 18 is issued gold or confirms anything, the privacy notice before a first confirmation, WhatsApp
 * opt-in tied to the number it was given for, and a 90-day clock on every complaint.
 */
import { NOTICE_VERSION } from './privacy.js';
import { type IsoDate, addDays, daysBetween } from './planner.js';

export type GuardianStatus = 'pending' | 'confirmed' | 'refused';

/** Only the digits of a phone number, so "+91 10000 00001" and "911000000001" compare equal. */
export function digitsOf(phone: string | null | undefined): string {
  return (phone ?? '').replace(/[^0-9]/g, '');
}

export function sameNumber(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = digitsOf(a);
  return x.length > 0 && x === digitsOf(b);
}

export type GuardianProblem = 'GUARDIAN_NAME_NEEDED' | 'GUARDIAN_NUMBER_NEEDED' | 'GUARDIAN_SAME_NUMBER';

/**
 * What is missing before a person under 18 can be added: a guardian's name and their own WhatsApp
 * number (not the minor's, or the minor could agree for himself).
 */
export function guardianProblems(input: { under18: boolean; guardianName?: string | null; guardianWhatsapp?: string | null; whatsapp?: string | null }): GuardianProblem[] {
  if (!input.under18) return [];
  const problems: GuardianProblem[] = [];
  if (!input.guardianName?.trim()) problems.push('GUARDIAN_NAME_NEEDED');
  if (digitsOf(input.guardianWhatsapp).length < 8) problems.push('GUARDIAN_NUMBER_NEEDED');
  else if (sameNumber(input.guardianWhatsapp, input.whatsapp)) problems.push('GUARDIAN_SAME_NUMBER');
  return problems;
}

export type GateCode = 'GUARDIAN_PENDING' | 'GUARDIAN_REFUSED' | 'NOTICE_NEEDED';
export type GateResult = { ok: true } | { ok: false; code: GateCode; message: string };

export interface PersonState {
  under18: boolean;
  guardianStatus: GuardianStatus | null;
  /** The notice version this person last read, or null. */
  noticeVersion: string | null;
}

function guardianGate(p: Pick<PersonState, 'under18' | 'guardianStatus'>): GateResult {
  if (!p.under18 || p.guardianStatus === 'confirmed') return { ok: true };
  if (p.guardianStatus === 'refused') return { ok: false, code: 'GUARDIAN_REFUSED', message: 'The guardian said no. Nothing can be confirmed for this person.' };
  return { ok: false, code: 'GUARDIAN_PENDING', message: "This person is under 18. Their guardian's OK is needed first." };
}

/** Gold can be issued to a person under 18 only after their guardian agrees. */
export function issueGate(p: Pick<PersonState, 'under18' | 'guardianStatus'>): GateResult {
  return guardianGate(p);
}

/**
 * Before a person confirms anything (a weight, a settlement, a share): a guardian's OK if they are
 * under 18, then the current privacy notice, shown and read.
 */
export function confirmGate(p: PersonState, currentNoticeVersion: string = NOTICE_VERSION): GateResult {
  const guardian = guardianGate(p);
  if (!guardian.ok) return guardian;
  if (p.noticeVersion !== currentNoticeVersion) return { ok: false, code: 'NOTICE_NEEDED', message: 'Please read how your data is used before your first OK.' };
  return { ok: true };
}

export type OptInStatus = 'in' | 'out' | 'none';

/**
 * An opt-in counts only for the number it was given on. A new number needs a new opt-in, so a
 * changed number never inherits someone else's agreement.
 */
export function optInStatus(record: { status: 'in' | 'out' | null; phone: string | null }, currentNumber: string | null | undefined): OptInStatus {
  if (!record.status || !sameNumber(record.phone, currentNumber)) return 'none';
  return record.status;
}

/** DPDP Rules 2025: a grievance must be answered within 90 days. */
export const GRIEVANCE_ANSWER_DAYS = 90;

export function grievanceDueDate(raisedOn: IsoDate): IsoDate {
  return addDays(raisedOn, GRIEVANCE_ANSWER_DAYS);
}

export type GrievanceState = 'open' | 'answered' | 'overdue';

/** Days left on the clock (negative when late), and whether it is overdue. An answer stops the clock. */
export function grievanceClock(input: { dueDate: IsoDate; answeredOn: IsoDate | null; today: IsoDate }): { daysLeft: number; overdue: boolean; state: GrievanceState; answeredLate: boolean } {
  if (input.answeredOn) {
    const answeredLate = input.answeredOn > input.dueDate;
    return { daysLeft: daysBetween(input.answeredOn, input.dueDate), overdue: false, state: 'answered', answeredLate };
  }
  const daysLeft = daysBetween(input.today, input.dueDate);
  return { daysLeft, overdue: daysLeft < 0, state: daysLeft < 0 ? 'overdue' : 'open', answeredLate: false };
}
