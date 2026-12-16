import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { startDemo } from "@/app/actions";
import { Reveal } from "@/components/landing/reveal";
import { SiteTop } from "@/components/landing/site-top";
import "@/components/landing/landing.css";
import { accuracyReport } from "@/lib/accuracy";
import { formatDate } from "@/lib/format";
import { replyMisses, replyRows, replyTestDate, replyTotal } from "@/lib/reply-test";

export const metadata: Metadata = {
  title: "How we test",
  description: "What Otto has been tested on, the numbers, the replies it got wrong, and what is not tested yet.",
  alternates: { canonical: "/accuracy" },
};

// Read the env (fixtures or not) per request, not at build time.
export const dynamic = "force-dynamic";

const CODE = "https://github.com/SooryaCodes/otto/tree/main/eval";
const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

function share(part: number, whole: number): string {
  return whole === 0 ? "" : `${Math.round((part / whole) * 100)}%`;
}

export default function AccuracyPage() {
  const report = accuracyReport();
  const photos = report.rows.reduce((sum, r) => sum + r.photos, 0);
  const wrong = report.rows.reduce((sum, r) => sum + r.wrongAccepted, 0);
  const i = (n: number) => ({ "--i": n }) as React.CSSProperties;

  return (
    <div id="accuracy" className="lp">
      <Reveal rootId="accuracy" />
      <SiteTop>
        <Link href="/login">Sign in</Link>
      </SiteTop>

      <header className="lp-frame pt-[clamp(72px,10vw,160px)] pb-[clamp(72px,8vw,128px)]">
        <h1 className="lp-display">How we test Otto</h1>
        <p className="lp-lead mt-8 max-w-[52ch]">
          Two things decide whether a weight is right: how the scale is read, and what the karigar replies. Here is what we have tested, the replies we
          got wrong, and what is not tested yet.
        </p>
      </header>

      <main>
        {/* The reply test: the number, how it was made, and every miss. */}
        <section aria-labelledby="replies-title" className="lp-section lp-ink">
          <div className="lp-frame">
            <h2 id="replies-title" className="lp-display lp-proof-title" data-reveal>
              <span className="block">Zero false OKs</span>
              <span className="lp-indent">in {replyTotal.replies} replies</span>
            </h2>
            <div className="mt-16 grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-[8%]">
              <div className="lp-body grid content-start gap-5" data-reveal style={i(1)}>
                <p>
                  We wrote {replyTotal.replies} short replies the way karigars answer, ten in each language, some typed and some spoken. They were written
                  after Otto&apos;s word lists were set, and were never used to change them. They are invented: no real messages and no real people.
                </p>
                <p>
                  A reply counts as right only when Otto reads it the way it was meant. The number that must stay at zero is a reply taken as an OK when it
                  was not one, because an OK locks the weight.
                </p>
                <p className="text-[var(--lp-on-ink-2)]">
                  Last run {replyTestDate}.{" "}
                  <a href={`${CODE}/replies`} className="font-semibold text-[var(--lp-on-ink)] underline underline-offset-4">
                    The test and its replies are in the public code
                  </a>
                  .
                </p>
              </div>
              <table className="lp-table !mt-0" data-reveal style={i(2)}>
                <caption className="sr-only">The reply test, by language</caption>
                <thead>
                  <tr>
                    <th scope="col">Language</th>
                    <th scope="col">Replies</th>
                    <th scope="col">Read right</th>
                    <th scope="col">
                      <span className="lp-hide-phone">Taken as OK by mistake</span>
                      <span className="lp-phone-only">False OK</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {replyRows.map((r) => (
                    <tr key={r.code}>
                      <th scope="row">
                        <span lang={r.code} className="lp-script">
                          {r.name}
                        </span>
                      </th>
                      <td>{r.replies}</td>
                      <td>{r.right}</td>
                      <td>{r.falseOk}</td>
                    </tr>
                  ))}
                  <tr>
                    <th scope="row">All five</th>
                    <td>{replyTotal.replies}</td>
                    <td>{replyTotal.right}</td>
                    <td>{replyTotal.falseOk}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <h3 className="lp-heading mt-[clamp(96px,10vw,160px)]" data-reveal>
              The {WORDS[replyMisses.length] ?? replyMisses.length} replies it got wrong
            </h3>
            <p className="lp-body mt-4 max-w-[56ch] text-[var(--lp-on-ink-2)]" data-reveal style={i(1)}>
              Each one was read as unclear, so Otto asked the karigar again instead of guessing. None was locked.
            </p>
            <table className="lp-table !mt-10" data-reveal style={i(2)}>
              <caption className="sr-only">Replies the test got wrong</caption>
              <thead>
                <tr>
                  <th scope="col">His reply</th>
                  <th scope="col" className="lp-hide-phone">
                    Language
                  </th>
                  <th scope="col">He meant</th>
                  <th scope="col">Otto read</th>
                </tr>
              </thead>
              <tbody className="lp-misses">
                {replyMisses.map((m) => (
                  <tr key={`${m.lang}-${m.text}`}>
                    <th scope="row">
                      <span lang={m.lang} className="lp-script">
                        {m.text}
                      </span>
                    </th>
                    <td className="lp-hide-phone">{m.language}</td>
                    <td>{m.meant}</td>
                    <td>{m.readAs}, asked again</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Reading the scale: the rule, and the honest state of the numbers. */}
        <section aria-labelledby="scale-title" className="lp-section lp-frame">
          <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-[8%]">
            <div>
              <h2 id="scale-title" className="lp-display" data-reveal>
                Reading the scale
              </h2>
              <p className="lp-lead mt-8" data-reveal style={i(1)}>
                A weight goes forward only when the phone and a cloud model read the same digits. Plain code compares the two; when they disagree nothing is
                guessed, and the owner takes the photo again.
              </p>
            </div>
            {report.rows.length === 0 ? (
              <div className="lp-body grid content-start gap-5 lg:pt-4" data-reveal style={i(2)}>
                <p className="lp-heading">Not tested on real workshop photos yet.</p>
                <p>
                  The next run uses real weighings from a workshop, with each weight confirmed by both sides, and counts each kind of photo on its own:
                  open photo sets of scale displays, our own photos in hard light, and the workshop&apos;s.
                </p>
                <p>
                  The figure we will publish first is the one that must be zero: wrong weights accepted. The photos stay private; only the counts are shown
                  here.
                </p>
              </div>
            ) : (
              <div data-reveal style={i(2)}>
                <p className="lp-heading">
                  {wrong} wrong {wrong === 1 ? "weight" : "weights"} accepted, out of {photos} photos
                </p>
                <p className="lp-note mt-2 text-ink-2">
                  {report.sample ? "Sample numbers, not a real run." : report.runAt ? `Run of ${formatDate(report.runAt)}.` : null}
                </p>
                <table className="lp-table lp-table-paper !mt-8">
                  <caption className="sr-only">Scale reading, by kind of photo</caption>
                  <thead>
                    <tr>
                      <th scope="col">Photos taken</th>
                      <th scope="col">Photos</th>
                      <th scope="col" className="lp-hide-phone">
                        Phone right
                      </th>
                      <th scope="col" className="lp-hide-phone">
                        Cloud right
                      </th>
                      <th scope="col">Both agree</th>
                      <th scope="col">Wrong accepted</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.rows.map((row) => (
                      <tr key={row.source}>
                        <th scope="row">{row.source}</th>
                        <td>{row.photos}</td>
                        <td className="lp-hide-phone">{share(row.phoneRight, row.photos)}</td>
                        <td className="lp-hide-phone">{share(row.cloudRight, row.photos)}</td>
                        <td>{share(row.bothAgree, row.photos)}</td>
                        <td>{row.wrongAccepted}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        <section aria-labelledby="try-title" className="lp-section !pt-0 lp-frame text-center">
          <h2 id="try-title" className="lp-display" data-reveal>
            See it for yourself
          </h2>
          <p className="lp-lead mx-auto mt-6 max-w-[44ch]" data-reveal style={i(1)}>
            The sample workshop runs the same reading and the same reply check, on made-up names.
          </p>
          <form action={startDemo} className="mt-10" data-reveal style={i(2)}>
            <button type="submit" className="lp-btn lp-btn-ink">
              Open the sample workshop <ArrowRight aria-hidden className="size-[18px]" />
            </button>
          </form>
        </section>
      </main>

      <footer className="lp-frame flex flex-wrap items-center justify-between gap-4 pb-10">
        <Link href="/" className="lp-link">
          Back to Otto
        </Link>
        <p className="lp-note text-ink-2">© 2026 Zevora Labs</p>
      </footer>
    </div>
  );
}
