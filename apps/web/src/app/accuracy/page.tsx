import type { Metadata } from "next";
import Link from "next/link";
import { Disclosure } from "@/components/otto/disclosure";
import { Logo } from "@/components/otto/logo";
import { Simulated } from "@/components/otto/simulated";
import { accuracyReport } from "@/lib/accuracy";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Reading accuracy" };

// Read the env (fixtures or not) per request, not at build time.
export const dynamic = "force-dynamic";

function share(part: number, whole: number): string {
  return whole === 0 ? "" : `${Math.round((part / whole) * 100)}%`;
}

const COLS = "grid grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_minmax(0,1.3fr)] items-center gap-4";

export default function AccuracyPage() {
  const report = accuracyReport();
  const columns = [
    { key: "phoneRight", label: "Phone right" },
    { key: "cloudRight", label: "Cloud right" },
    { key: "bothAgree", label: "Both agree" },
  ] as const;
  const photos = report.rows.reduce((sum, r) => sum + r.photos, 0);
  const wrong = report.rows.reduce((sum, r) => sum + r.wrongAccepted, 0);

  return (
    <main className="mx-auto w-full max-w-4xl px-5 pb-16">
      <div className="flex h-16 items-center">
        <Logo />
      </div>

      <header className="mt-8">
        <h1 className="title">Reading accuracy</h1>
        <p className="mt-2 max-w-2xl text-ink-2">A weight goes forward only when the phone and a cloud model read the same digits.</p>
      </header>

      {report.rows.length === 0 ? (
        <p className="mt-8 rounded-[20px] bg-surface p-6 text-ink-2">No run is published yet. Results appear here once a real set of scale photos has been read.</p>
      ) : (
        <>
          <section aria-label="Wrong weights accepted" className="mt-8 rounded-[20px] bg-surface p-5 sm:p-8">
            <p className="text-ink-2">Wrong weights accepted</p>
            <p className={cn("figure num mt-3", wrong > 0 && "text-bad")}>{wrong}</p>
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
              <span>
                Out of <span className="num">{photos}</span> photos
              </span>
              {report.sample ? <Simulated>Sample numbers, not a real run</Simulated> : report.runAt ? <span>Run of {formatDate(report.runAt)}</span> : null}
            </p>
          </section>

          <section aria-labelledby="by-source" className="mt-6 rounded-[20px] bg-surface p-2 sm:p-3">
            <h2 id="by-source" className="px-3 pt-3 pb-2 text-lg font-semibold">
              By kind of photo
            </h2>
            <div className="overflow-x-auto">
              <div className="min-w-[640px]">
                <div className={cn(COLS, "px-3 pt-1 pb-1 text-sm text-ink-2")}>
                  <span>Photos taken</span>
                  <span className="text-right">Photos</span>
                  {columns.map((col) => (
                    <span key={col.key} className="text-right">
                      {col.label}
                    </span>
                  ))}
                  <span className="text-right whitespace-nowrap">Wrong accepted</span>
                </div>
                <ul>
                  {report.rows.map((row) => (
                    <li key={row.source} className={cn(COLS, "min-h-14 rounded-[14px] px-3 py-2 hover:bg-surface-2")}>
                      <span className="font-medium">{row.source}</span>
                      <span className="num text-right">{row.photos}</span>
                      {columns.map((col) => (
                        <span key={col.key} className="text-right">
                          <span className="num">{row[col.key]}</span>{" "}
                          <span className="num text-sm text-ink-2">{share(row[col.key], row.photos)}</span>
                        </span>
                      ))}
                      <span className={cn("num text-right font-semibold", row.wrongAccepted > 0 && "text-bad")}>{row.wrongAccepted}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        </>
      )}

      <Disclosure label="Why?" className="mt-6">
        The phone reads the scale display. A cloud model reads the same photo on its own. Plain code compares them, and when they disagree nothing is
        guessed: the owner retakes the photo. Photos used for these tests stay out of the public repo; only the counts are published.
      </Disclosure>

      <p className="mt-10">
        <Link href="/" className="font-medium text-gold-deep hover:underline hover:underline-offset-4">
          Back to Otto
        </Link>
      </p>
    </main>
  );
}
