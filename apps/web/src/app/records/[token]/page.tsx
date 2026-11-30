import { Lock, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { Grams } from "@/components/otto/grams";
import { Logo } from "@/components/otto/logo";
import { Simulated } from "@/components/otto/simulated";
import { ApiError, getApi, type RecordView } from "@/lib/api";
import { formatDate, percentFromBp } from "@/lib/format";
import { load } from "@/lib/load";

export const metadata: Metadata = { title: "Signed record", robots: { index: false } };

export default async function RecordPage({ params }: PageProps<"/records/[token]">) {
  const { token } = await params;
  const res = await load(() => getApi().getRecord(token));

  return (
    <main className="mx-auto w-full max-w-2xl px-5 pb-16">
      <div className="flex h-16 items-center justify-between gap-3">
        <Logo />
        <Simulated>Simulated lender connection</Simulated>
      </div>

      {!res.ok ? (
        <div className="mt-24 flex flex-col items-center gap-4 text-center">
          <Lock className="size-7 text-gold" aria-hidden />
          <p className="text-lg font-medium">
            {res.error instanceof ApiError && res.error.code === "CONSENT_ENDED"
              ? "This record link has ended. The karigar's consent is over."
              : res.error instanceof ApiError && res.error.status < 500 && res.error.code !== "NETWORK"
                ? "This record link does not work."
                : "The record could not load. Try again."}
          </p>
        </div>
      ) : (
        <RecordBody data={res.data} />
      )}
    </main>
  );
}

function RecordBody({ data }: { data: RecordView }) {
  const disputes = data.disputes.total === 0 ? "None" : data.disputes.open > 0 ? `${data.disputes.total}, ${data.disputes.open} open` : `${data.disputes.total}, all closed`;
  return (
    <>
      <header className="mt-8">
        <h1 className="title">{data.party.name}</h1>
        <p className="mt-2 text-ink-2">
          Signed record, shared with {data.consent.viewer} until {formatDate(data.consent.until)}.
        </p>
      </header>

      <section aria-label="Summary" className="mt-8 grid gap-8 rounded-[20px] bg-surface p-5 sm:grid-cols-2 sm:p-8">
        <div>
          <p className="text-ink-2">Gold handled</p>
          <p className="figure mt-3">
            <Grams value={data.goldHandled} />
          </p>
          <p className="mt-2 text-sm text-ink-2">Given and confirmed, all time</p>
        </div>
        <div>
          <p className="text-ink-2">On time</p>
          <p className="figure mt-3">{data.onTimePercent == null ? <span className="text-ink-3">None yet</span> : <span className="num">{data.onTimePercent}%</span>}</p>
          <p className="mt-2 text-sm text-ink-2">
            {data.lotsDelivered === 1 ? "Of 1 lot delivered" : `Of ${data.lotsDelivered} lots delivered`}
          </p>
        </div>
      </section>

      <dl className="mt-6 rounded-[20px] bg-surface p-2 sm:p-3">
        <Row label="Wastage">
          {data.wastage ? (
            <>
              <span className="num">{percentFromBp(data.wastage.lossBp)}</span>
              <span className="text-ink-2"> against </span>
              <span className="num">{percentFromBp(data.wastage.agreedBp)}</span>
              <span className="text-ink-2"> agreed</span>
            </>
          ) : (
            <span className="text-ink-3">No piece back yet</span>
          )}
        </Row>
        <Row label="Disputes">{disputes}</Row>
        <Row label="On Otto since">{data.since ? formatDate(data.since) : <span className="text-ink-3">Not yet</span>}</Row>
        <Row label="Shared until">{formatDate(data.consent.until)}</Row>
      </dl>

      {data.everyEntrySignedByBothSides ? (
        <p className="mt-6 flex items-center gap-2 text-ink-2">
          <ShieldCheck aria-hidden className="size-5 shrink-0 text-good" />
          Every entry was confirmed by both sides.
        </p>
      ) : null}
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 rounded-[14px] px-3">
      <dt className="text-ink-2">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}
