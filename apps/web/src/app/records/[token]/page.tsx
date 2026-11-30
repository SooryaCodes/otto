import { Landmark, Lock } from "lucide-react";
import type { Metadata } from "next";
import { Grams } from "@/components/otto/grams";
import { Logo } from "@/components/otto/logo";
import { Pill } from "@/components/otto/pill";
import { ScalePhoto } from "@/components/otto/scale-photo";
import { Simulated } from "@/components/otto/simulated";
import { ApiError, getApi, type RecordView } from "@/lib/api";
import { formatDate, formatDay, karat } from "@/lib/format";
import { directionLabel, riskLabel, riskTone, verdictLabel, verdictTone } from "@/lib/labels";
import { load } from "@/lib/load";

export const metadata: Metadata = { title: "Signed record", robots: { index: false } };

export default async function RecordPage({ params }: PageProps<"/records/[token]">) {
  const { token } = await params;
  const res = await load(() => getApi().getRecord(token));

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pt-5 pb-16">
      <div className="flex items-center justify-between gap-3">
        <Logo />
        <Simulated>Simulated lender connection</Simulated>
      </div>

      {!res.ok ? (
        <div className="mt-20 flex flex-col items-center gap-3 text-center">
          <Lock className="size-6 text-gold" aria-hidden />
          <p className="text-lg font-medium">
            {res.error instanceof ApiError && res.error.code === "CONSENT_ENDED"
              ? "This record link has ended. The karigar's consent is over."
              : res.error instanceof ApiError && res.error.status < 500 && res.error.code !== "NETWORK"
                ? "This record link does not work."
                : "The record could not load. Try again."}
          </p>
          {res.error instanceof ApiError ? <p className="text-sm text-muted-foreground">{res.error.message}</p> : null}
        </div>
      ) : (
        <RecordBody data={res.data} />
      )}
    </main>
  );
}

function RecordBody({ data }: { data: RecordView }) {
  return (
    <>
      <div className="mt-10 text-center">
        <Landmark className="mx-auto size-6 text-gold" aria-hidden />
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">{data.party.name}&apos;s signed record</h1>
        <p className="mt-2 text-muted-foreground">
          Shared with {data.consent.viewer} until {formatDate(data.consent.until)}, with the karigar&apos;s consent. Every entry below was confirmed by both sides.
        </p>
      </div>

      <section aria-label="Summary" className="mt-8 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3">
        <Stat label="Pure gold held now" value={<Grams value={data.balance.heldFine} />} />
        <Stat label="Pure gold given, all time" value={<Grams value={data.balance.issuedFine} />} />
        <Stat label="Pure gold returned, all time" value={<Grams value={data.balance.returnedFine} />} />
        {data.summary ? (
          <>
            <Stat label="Locked weighings" value={<span className="num">{data.summary.lockedWeighings}</span>} />
            <Stat label="Disputes" value={<span className="num">{data.summary.disputes}</span>} />
            <Stat label="On Otto since" value={<span className="text-xl">{formatDate(data.summary.since)}</span>} />
          </>
        ) : null}
      </section>

      <section aria-labelledby="lots" className="mt-10">
        <h2 id="lots" className="text-lg font-semibold">
          Lots
        </h2>
        <ul className="mt-2 divide-y rounded-xl border bg-card">
          {data.lots.map((lot) => (
            <li key={lot.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
              <div className="min-w-0">
                <p className="font-medium">{lot.item}</p>
                <p className="text-muted-foreground">
                  {lot.ref} · {karat(lot.purityPpt)} · issued <Grams value={lot.issued} /> · back <Grams value={lot.returned} />
                </p>
              </div>
              <div className="flex gap-2">
                {lot.loss?.verdict ? <Pill tone={verdictTone[lot.loss.verdict]}>{verdictLabel[lot.loss.verdict]}</Pill> : null}
                {lot.status === "open" ? <Pill tone={riskTone[lot.risk]}>{riskLabel[lot.risk]}</Pill> : <Pill>Closed</Pill>}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="entries" className="mt-10">
        <h2 id="entries" className="text-lg font-semibold">
          Signed entries
        </h2>
        <ul className="mt-2 divide-y">
          {data.entries.map((e) => (
            <li key={e.id} className="flex items-center gap-3 py-3 text-sm">
              <ScalePhoto src={e.photoUrl} alt={`Scale photo, ${e.weight ?? ""} g`} className="size-14 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {directionLabel[e.direction]} · {e.lot.item}
                </p>
                <p className="text-muted-foreground">
                  {e.lot.ref} · {formatDay(e.createdAt.slice(0, 10))}
                </p>
              </div>
              <Grams value={e.weight} className="font-semibold" />
            </li>
          ))}
        </ul>
      </section>
      <p className="mt-10 text-center text-xs text-muted-foreground">
        A lender connection is simulated in this version. No data leaves Otto without the karigar&apos;s consent.
      </p>
    </>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="border-t-2 border-foreground/85 pt-3">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </div>
  );
}
