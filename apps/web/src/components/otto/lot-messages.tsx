import type { MessageMeterView, MonthMeterView, VoiceIntent, VoiceNote } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { Disclosure } from "./disclosure";
import { Money } from "./money";
import { Simulated } from "./simulated";

/** Paise per 1,000 messages as rupees for one message: 11500 -> "₹0.115". */
function perMessage(paisePer1000: number): string {
  return `₹${(paisePer1000 / 100_000).toFixed(3)}`;
}

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** What each rate means, and where it came from. */
export function MeterRates({ meter }: { meter: MessageMeterView | MonthMeterView }) {
  const r = meter.rates;
  return (
    <dl className="space-y-1.5">
      <div className="flex flex-wrap gap-x-2">
        <dt>Template (utility):</dt>
        <dd className="num">{perMessage(r.utilityPaisePer1000)} each</dd>
      </div>
      <div className="flex flex-wrap gap-x-2">
        <dt>Service message:</dt>
        <dd className="num">
          the first {r.serviceFreePerMonth.toLocaleString("en-IN")} a month free, then {perMessage(r.servicePaisePer1000)} each
        </dd>
      </div>
      <div className="flex flex-wrap gap-x-2">
        <dt>GST:</dt>
        <dd className="num">{(r.gstBp / 100).toFixed(0)}% on the charge</dd>
      </div>
      <div className="pt-1.5">
        <dt className="sr-only">Source</dt>
        <dd>{r.source}</dd>
      </div>
    </dl>
  );
}

/**
 * What this lot's WhatsApp messages cost: templates and service messages, free and charged, the
 * total before and with GST. All numbers come from the API's meter.
 */
export function MessageMeterCard({ meter }: { meter: MessageMeterView }) {
  const { utility, service } = meter;
  return (
    <section aria-labelledby="messages" className="rounded-[20px] bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="messages" className="text-lg font-semibold">
          WhatsApp messages
        </h2>
        {meter.simulated ? <Simulated /> : null}
      </div>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div>
          <p className="text-sm text-ink-2">Cost with GST</p>
          <p className="mt-1 text-3xl font-semibold">
            <Money paise={meter.totalWithGstPaise} text={meter.totalWithGstText} />
          </p>
          <p className="mt-1 text-sm text-ink-2">
            <Money paise={meter.totalPaise} text={meter.totalText} /> before GST
          </p>
        </div>
        <dl className="flex flex-wrap gap-x-10 gap-y-4 text-[15px]">
          <div>
            <dt className="text-sm text-ink-2">Templates</dt>
            <dd className="mt-1">
              <span className="num font-semibold">{utility.count}</span> · <Money paise={utility.costPaise} />
            </dd>
          </div>
          <div>
            <dt className="text-sm text-ink-2">Service messages</dt>
            <dd className="mt-1">
              <span className="num font-semibold">{service.count}</span> · <Money paise={service.costPaise} />
              <span className="block text-sm text-ink-2">
                {service.freeCount} free, {service.chargedCount} charged
              </span>
            </dd>
          </div>
          {meter.withheld > 0 ? (
            <div>
              <dt className="text-sm text-ink-2">Not sent</dt>
              <dd className="mt-1">
                <span className="num font-semibold">{meter.withheld}</span>
                <span className="block text-sm text-ink-2">link given by hand</span>
              </dd>
            </div>
          ) : null}
        </dl>
      </div>
      <Disclosure label="Details" className="mt-4">
        <MeterRates meter={meter} />
        <p className="mt-2">
          Not sent means the person had not agreed to WhatsApp messages, or the 24-hour window had closed for a reply. The workshop gives them the link
          instead.
        </p>
      </Disclosure>
    </section>
  );
}

const intentLabel: Record<VoiceIntent, string> = {
  ok: "OK. Only a tap locks a weight.",
  problem: "Problem",
  unclear: "Not clear",
  complaint: "Complaint",
  stop: "Stop messages",
};

/** Voice notes on this lot: the audio, what was heard, what Otto understood and the read-back it sent. */
export function VoiceNotes({ notes }: { notes: VoiceNote[] }) {
  if (notes.length === 0) return null;
  return (
    <section aria-labelledby="voice" className="rounded-[20px] bg-surface p-2 sm:p-3">
      <h2 id="voice" className="px-3 pt-3 pb-2 text-lg font-semibold">
        Voice notes
      </h2>
      <ul>
        {notes.map((v) => (
          <li key={v.id} className="rounded-[14px] px-3 py-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <p className="font-medium">{v.party.name}</p>
              <p className="flex items-center gap-3 text-sm text-ink-2">
                {formatDateTime(v.at)}
                {v.simulated ? <Simulated /> : null}
              </p>
            </div>
            {v.audioUrl ? (
              <audio controls preload="none" src={v.audioUrl} className="mt-3 h-10 w-full max-w-md">
                <a href={v.audioUrl}>Download the voice note</a>
              </audio>
            ) : (
              <p className="mt-2 text-sm text-ink-3">The audio was not kept.</p>
            )}
            <dl className="mt-4 grid gap-x-6 gap-y-3 text-[15px] sm:grid-cols-[150px_minmax(0,1fr)]">
              <dt className="text-ink-2">Heard</dt>
              <dd className="break-words">{v.transcript ?? <span className="text-ink-3">No transcript</span>}</dd>
              <dt className="text-ink-2">Otto understood</dt>
              <dd>{intentLabel[v.intent]}</dd>
              <dt className="text-ink-2">Read back</dt>
              <dd className="break-words">
                {v.readBack ? (
                  <>
                    {v.readBack.body}
                    <span className="block text-sm text-ink-2">
                      Sent {formatDateTime(v.readBack.at)} · {v.readBack.status}
                    </span>
                  </>
                ) : (
                  <span className="text-ink-3">Nothing sent</span>
                )}
              </dd>
              {v.sha256 ? (
                <>
                  <dt className="text-ink-2">SHA-256</dt>
                  <dd className="min-w-0">
                    <span className="num" title={v.sha256}>
                      {v.sha256.slice(0, 12)}…
                    </span>
                    <Disclosure label="Full hash" className="mt-0.5">
                      <span className="num break-all">{v.sha256}</span>
                      {v.bytes ? (
                        <span className="block">
                          {v.mime ?? "audio"}, {v.bytes.toLocaleString("en-IN")} bytes
                        </span>
                      ) : null}
                    </Disclosure>
                  </dd>
                </>
              ) : null}
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The month so far, small, for the board. */
export function monthLine(meter: MonthMeterView): string {
  return `${count(meter.utility.count, "template", "templates")}, ${count(meter.service.count, "service message", "service messages")} (${meter.service.freeCount} free)`;
}
