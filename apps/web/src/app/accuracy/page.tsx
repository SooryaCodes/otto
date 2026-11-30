import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/otto/logo";
import { Simulated } from "@/components/otto/simulated";
import { accuracyReport } from "@/lib/accuracy";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Reading accuracy" };

// Read the env (fixtures or not) per request, not at build time.
export const dynamic = "force-dynamic";

function share(part: number, whole: number): string {
  return whole === 0 ? "" : `${Math.round((part / whole) * 100)}%`;
}

export default function AccuracyPage() {
  const report = accuracyReport();
  const columns = [
    { key: "phoneRight", label: "Phone right" },
    { key: "cloudRight", label: "Cloud right" },
    { key: "bothAgree", label: "Both agree" },
  ] as const;

  return (
    <main className="mx-auto w-full max-w-4xl px-4 pt-5 pb-16">
      <Logo />
      <div className="mt-10 text-center">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">How accurate is the reading?</h1>
        <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">
          The phone reads the scale display. A cloud model reads the same photo on its own. A weight goes forward only when both agree to
          the last digit; plain code decides. The column that matters most is the last one: wrong weights accepted. It must be zero.
        </p>
        {report.sample ? (
          <p className="mt-4">
            <Simulated>Sample numbers, not a real run</Simulated>
          </p>
        ) : report.runAt ? (
          <p className="mt-4 text-sm text-muted-foreground">Run of {formatDate(report.runAt)}</p>
        ) : null}
      </div>

      {report.rows.length === 0 ? (
        <p className="mx-auto mt-10 max-w-md rounded-xl border bg-card p-6 text-center text-muted-foreground">
          No run is published yet. Results from the eval harness appear here once a real set of scale photos has been read.
        </p>
      ) : (
        <div className="mt-10 overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b-2 border-foreground/80 text-left text-muted-foreground">
                <th className="px-4 py-3 font-normal">Dataset source</th>
                <th className="px-4 py-3 text-right font-normal">Photos</th>
                {columns.map((col) => (
                  <th key={col.key} className="px-4 py-3 text-right font-normal">
                    {col.label}
                  </th>
                ))}
                <th className="px-4 py-3 text-right font-normal">Wrong weights accepted</th>
              </tr>
            </thead>
            <tbody>
              {report.rows.map((row) => (
                <tr key={row.source} className="border-b last:border-0">
                  <td className="px-4 py-3 font-medium">{row.source}</td>
                  <td className="num px-4 py-3 text-right">{row.photos}</td>
                  {columns.map((col) => (
                    <td key={col.key} className="px-4 py-3 text-right">
                      <span className="num">{row[col.key]}</span>{" "}
                      <span className="num text-xs text-muted-foreground">{share(row[col.key], row.photos)}</span>
                    </td>
                  ))}
                  <td className={row.wrongAccepted === 0 ? "num px-4 py-3 text-right font-semibold" : "num px-4 py-3 text-right font-semibold text-alert"}>
                    {row.wrongAccepted}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mx-auto mt-8 max-w-2xl text-center text-sm text-muted-foreground">
        When the two readings disagree, nothing is guessed: the owner is asked to retake the photo. Photos used for these tests stay out of the
        public repo; only the counts are published.
      </p>
      <p className="mt-6 text-center">
        <Link href="/" className="text-sm font-medium text-gold hover:underline">
          Back to Otto
        </Link>
      </p>
    </main>
  );
}
