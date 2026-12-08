/**
 * WhatsApp rules that decide how a message goes out, and what it costs.
 *
 * - Inside the 24-hour customer service window (opened by the person's last message to us),
 *   a follow-up goes as free-form text: a service message.
 * - Outside it, only an approved template can start the conversation, and only to a person who
 *   opted in on that number: a utility message.
 * - Anyone else gets nothing on WhatsApp; the workshop hands them the signed link instead.
 *
 * Prices are integers: rates are paise per 1,000 messages (so 11.5 paise a message is 11,500),
 * costs are summed in thousandths of a paise and rounded to paise once, at the end.
 */

export const SERVICE_WINDOW_HOURS = 24;
const WINDOW_MS = SERVICE_WINDOW_HOURS * 3_600_000;

function toMs(at: Date | string): number {
  return typeof at === 'string' ? Date.parse(at) : at.getTime();
}

/** When the person's service window closes, or null if it is closed already. */
export function windowOpenUntil(lastInboundAt: Date | string | null | undefined, now: Date | string = new Date()): Date | null {
  if (!lastInboundAt) return null;
  const until = toMs(lastInboundAt) + WINDOW_MS;
  return until > toMs(now) ? new Date(until) : null;
}

export function inServiceWindow(lastInboundAt: Date | string | null | undefined, now: Date | string = new Date()): boolean {
  return windowOpenUntil(lastInboundAt, now) !== null;
}

function phoneDigits(phone: string | null | undefined): string {
  return (phone ?? '').replace(/[^0-9]/g, '');
}

/**
 * The window belongs to the number that wrote in, which is the one on file. A message to any other
 * number (a new number not confirmed yet, or an old one being told it was replaced) is outside the
 * window, however recently the person wrote from the number on file.
 */
export function windowOpenFor(sendTo: string | null | undefined, numberOnFile: string | null | undefined, lastInboundAt: Date | string | null | undefined, now: Date | string = new Date()): boolean {
  const to = phoneDigits(sendTo);
  return to.length > 0 && to === phoneDigits(numberOnFile) && inServiceWindow(lastInboundAt, now);
}

export type MessageCategory = 'utility' | 'service';

/**
 * session: free-form text or reply buttons inside the window (service).
 * template: an approved utility template (outside the window, opted in).
 * link_only: not sent on WhatsApp; the workshop gives the person the signed link.
 * skip: a reply that only makes sense inside the window (a read-back, the notice); nothing is sent.
 */
export type SendRoute = 'session' | 'template' | 'link_only' | 'skip';
export type RouteReason = 'IN_WINDOW' | 'OPTED_IN' | 'NO_OPT_IN' | 'NO_NUMBER' | 'WINDOW_CLOSED';

export interface RouteInput {
  hasNumber: boolean;
  inWindow: boolean;
  optedIn: boolean;
  /** Whether this kind of message has an approved template. Replies like a read-back do not. */
  hasTemplate: boolean;
}

export interface RouteDecision {
  route: SendRoute;
  category: MessageCategory | null;
  reason: RouteReason;
}

export function chooseRoute(i: RouteInput): RouteDecision {
  if (!i.hasNumber) return { route: i.hasTemplate ? 'link_only' : 'skip', category: null, reason: 'NO_NUMBER' };
  if (i.inWindow) return { route: 'session', category: 'service', reason: 'IN_WINDOW' };
  if (!i.hasTemplate) return { route: 'skip', category: null, reason: 'WINDOW_CLOSED' };
  if (!i.optedIn) return { route: 'link_only', category: null, reason: 'NO_OPT_IN' };
  return { route: 'template', category: 'utility', reason: 'OPTED_IN' };
}

export interface MessageRates {
  /** Utility template, paise per 1,000 messages. */
  utilityPaisePer1000: number;
  /** Service message beyond the free allowance, paise per 1,000 messages. */
  servicePaisePer1000: number;
  /** Service messages free each calendar month, per business number. */
  serviceFreePerMonth: number;
  /** GST on Meta's charge, in basis points (1800 = 18%). */
  gstBp: number;
}

export interface MeterInput {
  id: string;
  category: MessageCategory;
  at: Date | string;
}

export interface PricedMessage extends MeterInput {
  /** Thousandths of a paise. */
  costMilliPaise: number;
  free: boolean;
  month: string;
}

/** The calendar month (UTC) a message is billed in, as YYYY-MM. */
export function billingMonth(at: Date | string): string {
  return new Date(toMs(at)).toISOString().slice(0, 7);
}

/**
 * Prices every message in time order. Each month's first `serviceFreePerMonth` service messages are
 * free; utility templates are always charged (inside the window too, since 1 Oct 2026).
 * Pass every message of the workshop's number for the months involved, then group by lot or month.
 */
export function priceMessages(messages: readonly MeterInput[], rates: MessageRates): PricedMessage[] {
  const sorted = [...messages].sort((a, b) => toMs(a.at) - toMs(b.at) || a.id.localeCompare(b.id));
  const serviceUsed = new Map<string, number>();
  return sorted.map((m) => {
    const month = billingMonth(m.at);
    if (m.category === 'utility') return { ...m, month, free: false, costMilliPaise: rates.utilityPaisePer1000 };
    const used = (serviceUsed.get(month) ?? 0) + 1;
    serviceUsed.set(month, used);
    const free = used <= rates.serviceFreePerMonth;
    return { ...m, month, free, costMilliPaise: free ? 0 : rates.servicePaisePer1000 };
  });
}

/** Thousandths of a paise to paise, half up. */
export function milliToPaise(milli: number): number {
  return Math.floor((milli + 500) / 1000);
}

export interface MessageMeter {
  utility: { count: number; costPaise: number };
  service: { count: number; freeCount: number; chargedCount: number; costPaise: number };
  totalPaise: number;
  totalWithGstPaise: number;
}

/** Counts and costs for a set of priced messages (a lot's, or a month's). */
export function meterOf(priced: readonly PricedMessage[], gstBp: number): MessageMeter {
  let utilityCount = 0;
  let utilityMilli = 0;
  let serviceCount = 0;
  let freeCount = 0;
  let serviceMilli = 0;
  for (const m of priced) {
    if (m.category === 'utility') {
      utilityCount += 1;
      utilityMilli += m.costMilliPaise;
    } else {
      serviceCount += 1;
      if (m.free) freeCount += 1;
      serviceMilli += m.costMilliPaise;
    }
  }
  const totalMilli = utilityMilli + serviceMilli;
  return {
    utility: { count: utilityCount, costPaise: milliToPaise(utilityMilli) },
    service: { count: serviceCount, freeCount, chargedCount: serviceCount - freeCount, costPaise: milliToPaise(serviceMilli) },
    totalPaise: milliToPaise(totalMilli),
    totalWithGstPaise: Math.floor((totalMilli * (10_000 + gstBp) + 5_000_000) / 10_000_000),
  };
}
