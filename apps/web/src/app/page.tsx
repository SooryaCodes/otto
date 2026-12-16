import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { startDemo } from "@/app/actions";
import Image from "next/image";
import type { ConfirmWords } from "@/components/landing/confirm-card";
import { LiveConfirm, type LiveLanguage } from "@/components/landing/live-confirm";
import { Reveal } from "@/components/landing/reveal";
import { SideList, type SideRow } from "@/components/landing/side-list";
import "@/components/landing/landing.css";
import goldsmithKollam from "../../public/photos/goldsmith-kollam.jpg";
import handsEngraving from "../../public/photos/hands-engraving-goa.jpg";
import ringMandrel from "../../public/photos/ring-mandrel-goa.jpg";
import toolsDrawer from "../../public/photos/tools-drawer-goa.jpg";
import { getSampleLinks } from "@/lib/demo";
import { siteDescription, siteName, siteTitle } from "@/lib/site";
import bn from "@/messages/bn.json";
import en from "@/messages/en.json";
import hi from "@/messages/hi.json";
import ml from "@/messages/ml.json";
import ta from "@/messages/ta.json";
import { replyRows, replyTestDate, replyTotal } from "@/lib/reply-test";

export const metadata: Metadata = {
  title: { absolute: siteTitle },
  description: siteDescription,
  alternates: { canonical: "/" },
  openGraph: { type: "website", url: "/", siteName, title: siteTitle, description: siteDescription, locale: "en_IN" },
  twitter: { card: "summary_large_image", title: siteTitle, description: siteDescription },
};

type Messages = typeof en;

/** The sample's one weighing, used the whole way down: Manoj's 22K bangles, lot L-0024, in the fixtures. */
const WEIGHT = "124.300";
const LOT = "L-0024 · 22K bangles, set\u00A0of\u00A02";

function confirmWords(m: Messages, lang: string): ConfirmWords {
  return {
    lang,
    secureLink: m.common.secureLink,
    title: m.confirm.title,
    subtitle: m.confirm.subtitle,
    given: m.common.direction.issue,
    lot: `${m.common.lot.replace("{ref}", LOT.split(" · ")[0]!)} · ${LOT.split(" · ")[1]}`,
    ok: m.confirm.okButton,
    problem: m.confirm.problemButton,
    problemTitle: m.confirm.problemTitle,
    notePlaceholder: m.confirm.notePlaceholder,
    sendProblem: m.confirm.sendProblem,
    doneLocked: m.confirm.doneLocked,
    doneProblem: m.confirm.doneProblem,
    photoAlt: m.confirm.photoAlt,
    en: { title: en.confirm.title, ok: en.common.ok, problem: en.common.problem },
  };
}

const languages: LiveLanguage[] = [
  { code: "ml", name: "മലയാളം", english: "Malayalam", words: confirmWords(ml as Messages, "ml") },
  { code: "bn", name: "বাংলা", english: "Bengali", words: confirmWords(bn as Messages, "bn") },
  { code: "hi", name: "हिन्दी", english: "Hindi", words: confirmWords(hi as Messages, "hi") },
  { code: "ta", name: "தமிழ்", english: "Tamil", words: confirmWords(ta as Messages, "ta") },
  { code: "en", name: "English", english: "English", words: confirmWords(en, "en") },
];

const testRows = replyRows;
const testTotal = replyTotal;
const testDate = replyTestDate;

/** The four stops of one weighing, each as wide as it lasts: the lock is the longest, because it is for good. */
const STOPS = [
  { when: "A few seconds", grow: 12, tone: "#E9DDC3", text: "First, the workshop photographs the scale." },
  { when: "Two seconds", grow: 12, tone: "#D9C190", text: "Then the phone and a cloud model read the same digits. Only a match is kept." },
  { when: "When he is free", grow: 26, tone: "#A8812A", text: "Then the karigar gets it on WhatsApp, in his language, and taps OK or Problem." },
  { when: "For good", grow: 50, tone: "#1C140B", on: "#F6F3EE", text: "Last, the weight is locked. Neither side can change it alone." },
];

const SIDES: SideRow[] = [
  { name: "Every karigar on one board", side: "Workshop", text: "Gold out in pure weight, dates at risk and money owed, for every karigar at once." },
  { name: "Weigh by photo", side: "Workshop", text: "Out and back, at the scale or on the bench tablet. The photo is kept with the weight." },
  { name: "Otto AI drafts, you approve", side: "Workshop", text: "Reminders, new plans, bills and settlements. Nothing goes out without you." },
  { name: "Papers for your CA", side: "Workshop", text: "The e-way check, HUIDs and the files your CA asks for, from signed entries only." },
  { name: "His own account", side: "Karigar", text: "In his language, from a WhatsApp link. No app, no password." },
  { name: "OK or Problem on every weight", side: "Karigar", text: "Typed, tapped or spoken. A problem goes to a dispute with its own steps, never to an argument." },
  { name: "What he holds and is owed", side: "Karigar", text: "Any time. He approves or questions each settlement before it is paid." },
  { name: "His record, his to share", side: "Karigar", text: "With a bank, until a date he sets. Otto never asks for Aadhaar." },
];

const limits = [
  {
    q: "What is real today, and what is a sample?",
    a: "Weighing, the check of both readings, OK and Problem, the locked chain, settlements and the bill arithmetic all run in the sample workshop, on made-up names and numbers. In the sample you answer for the karigar yourself. Banks, and the GST and e-way portals, are not connected yet.",
  },
  {
    q: "How sure is the reading of the scale?",
    a: "A weight is accepted only when the phone and a cloud model read the same digits. If they differ, nothing is saved and the giver weighs again. We have not yet published accuracy on real workshop photos; that comes next.",
  },
  {
    q: "What if a reply is unclear?",
    a: `Otto asks again. In the reply test, ${testTotal.replies - testTotal.right} of ${testTotal.replies} replies were marked unclear and asked again, and none was taken as an OK.`,
  },
  {
    q: "Does a karigar need an app?",
    a: "No. He gets a WhatsApp message with a secure link to his own page, in his language. There is no password to remember.",
  },
  {
    q: "What if a karigar has no smartphone?",
    a: "He confirms on the workshop's bench tablet with his own PIN, so he needs no phone at all.",
  },
  {
    q: "What does the workshop need?",
    a: "An Android phone at the scale for weighing, and any browser for the board. The scale it already has is enough.",
  },
  {
    q: "Who can see a karigar's record?",
    a: "He can, always. Each side sees the entries it signed. He shares his record with a bank himself, and every share ends on a date he sets.",
  },
  {
    q: "Are the translations checked?",
    a: "Not yet. Malayalam, Bengali, Hindi and Tamil are drafts until a native speaker from the trade checks them. The numbers never change with the language.",
  },
];

/** The photographs on this page: real pictures of the trade, credited in the footer. None is of a workshop that uses Otto. */
const PHOTO_CREDITS = [
  { what: "Goldsmith at work, Kollam", who: "Fotokannan", licence: "CC BY-SA 4.0", href: "https://commons.wikimedia.org/w/index.php?curid=97334663" },
  { what: "Engraving a ring, Goa", who: "SerChevalerie", licence: "CC0", href: "https://commons.wikimedia.org/w/index.php?curid=162959344" },
  { what: "Ring mandrel, Goa", who: "SerChevalerie", licence: "CC0", href: "https://commons.wikimedia.org/w/index.php?curid=162959392" },
  { what: "Goldsmith's tools, Goa", who: "SerChevalerie", licence: "CC0", href: "https://commons.wikimedia.org/w/index.php?curid=162959350" },
];

export default async function Home() {
  const sampleLinks = await getSampleLinks();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Otto",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Android, Web",
    description: siteDescription,
    creator: { "@type": "Organization", name: "Zevora Labs" },
  };
  const i = (n: number) => ({ "--i": n }) as React.CSSProperties;

  return (
    <div id="landing" className="lp">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Reveal rootId="landing" />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-ground"
      >
        Skip to content
      </a>

      {/* 1. Words only: what Otto is, hanging from the 42% axis under a composed void. */}
      <header className="lp-frame lp-hero">
        <nav aria-label="Main" className="lp-top">
          <Link href="/" className="lp-mark">
            Otto
          </Link>
          <div className="lp-top-links lp-top-axis">
            <a href="#how">How it works</a>
            <a href="#questions">Questions</a>
          </div>
          <div className="lp-top-links">
            <Link href="/login">Sign in</Link>
          </div>
        </nav>
        <div aria-hidden />
        <div id="main" className="lp-hero-foot">
          <h1 className="lp-h1">
            <span className="lp-line">
              <span>Every gram,</span>
            </span>
            <span className="lp-line">
              <span>signed by both.</span>
            </span>
          </h1>
          <div className="lp-hero-copy">
            <p className="lp-lead">
              Otto is the gold ledger for job-work workshops. The karigar checks every weight on WhatsApp, in his own language, and his OK locks it.
            </p>
            <div className="lp-hero-actions">
              <form action={startDemo}>
                <button type="submit" className="lp-btn lp-btn-ink">
                  Open the sample workshop <ArrowRight aria-hidden className="size-[18px]" />
                </button>
              </form>
              <Link href={sampleLinks.account} className="lp-link">
                See a karigar&apos;s account
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main>
        {/* The trade it is for: real hands at a real bench. */}
        <figure className="lp-photos" aria-label="A goldsmith's bench">
          <div className="lp-photo">
            <Image src={handsEngraving} alt="An old goldsmith's hands engraving a gold ring at a wooden bench" sizes="(min-width: 768px) 72vw, 100vw" placeholder="blur" />
          </div>
          <div className="lp-photo">
            <Image src={ringMandrel} alt="A ring mandrel and an engraving tool on a worn bench" sizes="(min-width: 768px) 28vw, 100vw" placeholder="blur" />
          </div>
        </figure>

        {/* 2. The four stops of one weighing, each as wide as it lasts. */}
        <section id="how" aria-labelledby="how-title" className="lp-section lp-frame">
          <h2 id="how-title" className="lp-display" data-reveal>
            How a weight gets locked
          </h2>
          <div className="lp-stages-bar" aria-hidden data-reveal>
            {STOPS.map((s, n) => (
              <div key={s.when} className="lp-stage" style={{ "--grow": s.grow, "--tone": s.tone, "--on": s.on, "--i": n } as React.CSSProperties}>
                {s.when}
              </div>
            ))}
          </div>
          <div className="lp-stage-clauses">
            {STOPS.map((s, n) => (
              <p
                key={s.when}
                data-when={s.when}
                className="lp-body"
                data-reveal
                style={{ "--grow": s.grow, "--tone": s.tone, "--on": s.on, "--i": n + 1 } as React.CSSProperties}
              >
                <span className="sr-only">{s.when}: </span>
                <span>{s.text}</span>
              </p>
            ))}
          </div>
        </section>

        {/* 3. His word is the OK. */}
        <section id="words" aria-labelledby="words-title" className="lp-frame lp-words">
          <div className="lp-words-top">
            <h2 id="words-title" className="lp-heading" data-reveal>
              His word is the OK
            </h2>
            <p className="lp-lead" data-reveal style={i(1)}>
              A karigar answers the way he talks: <span lang="ml">ശരി</span> in Malayalam, <span lang="bn">ঠিক আছে</span> in Bengali,{" "}
              <span lang="hi">ठीक है</span> in Hindi, <span lang="ta">சரி</span> in Tamil, or a voice note. Otto reads the reply, and only a clear yes locks the
              weight. Anything unclear is asked again.
            </p>
          </div>
          <div className="lp-specimens" aria-hidden>
            <div className="lp-specimen" data-reveal style={i(1)}>
              <span lang="ml" className="lp-specimen-glyph">
                ശരി
              </span>
              <p className="lp-note">He writes, in Malayalam</p>
            </div>
            <div className="lp-specimen" data-reveal style={i(2)}>
              <span className="lp-specimen-glyph">OK</span>
              <p className="lp-note">Otto reads it as</p>
            </div>
          </div>
        </section>

        {/* 4. Proof: the held-out reply test. */}
        <section id="proof" aria-labelledby="proof-title" className="lp-section lp-ink">
          <div className="lp-frame">
            <h2 id="proof-title" className="lp-display lp-proof-title" data-reveal>
              <span className="block">Zero false OKs</span>
              <span className="lp-indent">in {testTotal.replies} replies</span>
            </h2>
            <table className="lp-table" data-reveal style={i(1)}>
              <caption className="lp-note mt-6 text-left text-[var(--lp-on-ink-2)] [caption-side:bottom]">
                Tested {testDate} on replies the word lists were never tuned on.{" "}
                <Link href="/accuracy" className="font-semibold text-[var(--lp-on-ink)] underline underline-offset-4">
                  How we test
                </Link>
              </caption>
              <thead>
                <tr>
                  <th scope="col">Language</th>
                  <th scope="col">Replies</th>
                  <th scope="col">Read right</th>
                  <th scope="col" className="lp-hide-phone">
                    Asked again
                  </th>
                  <th scope="col">
                    <span className="lp-hide-phone">Taken as OK by mistake</span>
                    <span className="lp-phone-only">False OK</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {testRows.map((r) => (
                  <tr key={r.code}>
                    <th scope="row">
                      <span lang={r.code} className="lp-script">
                        {r.name}
                      </span>
                      {r.name !== r.english ? <span className="lp-hide-phone ml-3 text-[var(--lp-on-ink-2)]">{r.english}</span> : null}
                    </th>
                    <td>{r.replies}</td>
                    <td>{r.right}</td>
                    <td className="lp-hide-phone">{r.replies - r.right}</td>
                    <td>{r.falseOk}</td>
                  </tr>
                ))}
                <tr>
                  <th scope="row">All five</th>
                  <td>{testTotal.replies}</td>
                  <td>{testTotal.right}</td>
                  <td className="lp-hide-phone">{testTotal.replies - testTotal.right}</td>
                  <td>{testTotal.falseOk}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* 5. Live: the page he opens, in the language you pick. */}
        <section id="try" aria-labelledby="try-title" className="lp-section lp-frame">
          <LiveConfirm
            weight={WEIGHT}
            initial="ml"
            languages={languages}
            intro={
              <>
                <h2 id="try-title" className="lp-display" data-reveal>
                  Answer as he would
                </h2>
                <p className="lp-lead mt-6 max-w-[40ch]" data-reveal style={i(1)}>
                  This is the page Manoj opens from WhatsApp. Pick his language (Malayalam, Bengali, Hindi, Tamil or English), check the weight, and tap OK or Problem.
                </p>
              </>
            }
          />
        </section>

        {/* A karigar at work: the people the record is for. */}
        <figure className="lp-photo lp-bleed" style={{ "--focus": "50% 30%" } as React.CSSProperties}>
          <Image src={goldsmithKollam} alt="A goldsmith in a blue shirt working over a small flame at his bench in Kollam, Kerala" sizes="100vw" placeholder="blur" />
        </figure>

        {/* 6. What each side gets. */}
        <section id="sides" aria-labelledby="sides-title" className="lp-section lp-frame">
          <h2 id="sides-title" className="lp-display" data-reveal>
            What each side gets
          </h2>
          <p className="lp-lead mt-6 max-w-[44ch]" data-reveal style={i(1)}>
            One record of every gram. The workshop and the karigar each hold it, and neither can change it alone.
          </p>
          <div data-reveal style={i(2)}>
            <SideList rows={SIDES} />
          </div>
        </section>

        {/* 7. The honest limits, after the evidence. */}
        <section id="questions" aria-labelledby="questions-title" className="lp-section lp-frame">
          <div className="lp-faq">
            <div>
              <h2 id="questions-title" className="lp-heading" data-reveal>
                The honest limits
              </h2>
              <div className="lp-photo lp-faq-photo" data-reveal style={i(1)}>
                <Image src={toolsDrawer} alt="A drawer of a goldsmith's tools: gravers, punches and a brush" sizes="(min-width: 1024px) 22vw, 90vw" placeholder="blur" />
              </div>
            </div>
            <div className="lp-faq-text" data-reveal style={i(1)}>
              {limits.map((f) => (
                <p key={f.q}>
                  <b>{f.q}</b> {f.a}
                </p>
              ))}
            </div>
          </div>
        </section>

        {/* 8. One question, two doors into the sample. */}
        <section aria-labelledby="ask-title" className="lp-ask">
          <h2 id="ask-title" className="sr-only">
            Which side are you on?
          </h2>
          <p aria-hidden className="lp-ask-line">
            Which side
          </p>
          <div className="lp-ask-mid">
            <div className="lp-ask-row">
              <form action={startDemo}>
                <button type="submit" className="lp-btn lp-btn-ink">
                  The workshop
                </button>
              </form>
              <span className="lp-body">or</span>
              <Link href={sampleLinks.account} className="lp-btn lp-btn-paper">
                The karigar
              </Link>
            </div>
            <p className="lp-body">Both open the sample workshop: made-up names, nothing sent to anyone.</p>
          </div>
          <p aria-hidden className="lp-ask-line">
            are you on?
          </p>
        </section>
      </main>

      <footer className="lp-foot">
        <div className="lp-frame lp-foot-cols">
          <div>
            <p className="font-semibold">Every gram of gold, signed by both sides.</p>
            <p className="lp-foot-soft mt-2 max-w-[40ch]">Built by Zevora Labs in Kerala. Our family runs a gold job-work unit, so Otto is built from inside the trade.</p>
          </div>
          <nav aria-label="Try it" className="flex flex-col items-start">
            <p className="mb-1 font-semibold">Try it</p>
            <Link href="/demo">Sample workshop</Link>
            <Link href={sampleLinks.account}>A karigar&apos;s account</Link>
            <Link href="/login">Sign in</Link>
          </nav>
          <nav aria-label="Read" className="flex flex-col items-start">
            <p className="mb-1 font-semibold">Read</p>
            <Link href="/accuracy">How we test</Link>
            <Link href="/n">Privacy notice</Link>
            <a href="https://github.com/SooryaCodes/otto">Code on GitHub</a>
          </nav>
          <div className="lp-photo-credit">
            <p className="mb-1 font-semibold">Photographs</p>
            <p className="lp-foot-soft">
              {PHOTO_CREDITS.map((c, n) => (
                <span key={c.href}>
                  {c.what} by{" "}
                  <a href={c.href} className="!inline !min-h-0">
                    {c.who}
                  </a>
                  , {c.licence}
                  {n < PHOTO_CREDITS.length - 1 ? ". " : ", via Wikimedia Commons."}
                </span>
              ))}
            </p>
          </div>
        </div>
        <div aria-hidden />
        <div className="lp-frame">
          <svg className="lp-wordmark" viewBox="0 0 1000 392" role="img" aria-label="Otto">
            <text x="0" y="380" textLength="1000" lengthAdjust="spacing" fontSize="560" fontWeight="600" style={{ fontFamily: "var(--font-display)" }}>
              Otto
            </text>
          </svg>
          <p className="lp-note lp-foot-soft mt-5">© 2026 Zevora Labs. Names and weights on this page come from the sample workshop.</p>
        </div>
      </footer>
    </div>
  );
}
