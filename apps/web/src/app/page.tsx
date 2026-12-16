import { ArrowRight, Download } from "lucide-react";
import type { Metadata } from "next";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { startDemo } from "@/app/actions";
import type { ConfirmWords } from "@/components/landing/confirm-card";
import { LiveConfirm, type LiveLanguage } from "@/components/landing/live-confirm";
import { Reveal } from "@/components/landing/reveal";
import "@/components/landing/landing.css";
import { getSampleLinks } from "@/lib/demo";
import { replyTestDate, replyTotal } from "@/lib/reply-test";
import { siteDescription, siteName, siteTitle } from "@/lib/site";
import bn from "@/messages/bn.json";
import en from "@/messages/en.json";
import hi from "@/messages/hi.json";
import ml from "@/messages/ml.json";
import ta from "@/messages/ta.json";
import accountHi from "../../public/landing/app/account-hi.jpg";
import accountMl from "../../public/landing/app/account-ml.jpg";
import confirmBn from "../../public/landing/app/confirm-bn.jpg";
import confirmMl from "../../public/landing/app/confirm-ml.jpg";
import lockedScreen from "../../public/landing/app/locked.jpg";
import needsYou from "../../public/landing/app/needs-you.jpg";
import payments from "../../public/landing/app/payments.jpg";
import today from "../../public/landing/app/today.jpg";
import weigh from "../../public/landing/app/weigh.jpg";
import bangles from "../../public/landing/bangles.png";
import bench from "../../public/landing/bench.jpg";
import karigar from "../../public/landing/karigar.jpg";
import notebook from "../../public/landing/notebook.jpg";
import padlock from "../../public/landing/padlock.png";
import papers from "../../public/landing/papers.png";

export const metadata: Metadata = {
  title: { absolute: siteTitle },
  description: siteDescription,
  alternates: { canonical: "/" },
  openGraph: { type: "website", url: "/", siteName, title: siteTitle, description: siteDescription, locale: "en_IN" },
  twitter: { card: "summary_large_image", title: siteTitle, description: siteDescription },
};

type Messages = typeof en;

/** The sample's one weighing for the live card: Manoj's 22K bangles, lot L-0024, in the fixtures. */
const WEIGHT = "124.300";
const LOT = "L-0024 · 22K bangles, set of 2";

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

const asked = replyTotal.replies - replyTotal.right;

/** The Android demo build: it opens on the same live sample workshop as this site. */
const APK_URL = "https://github.com/SooryaCodes/otto/releases/latest";

function AndroidButton({ tone = "soft" }: { tone?: "soft" | "white" | "gold" }) {
  return (
    <a href={APK_URL} className={`lp-btn lp-btn-${tone}`}>
      <Download aria-hidden className="size-[18px]" /> Get the Android app
    </a>
  );
}

const limits = [
  {
    q: "Is there an Android app?",
    a: "Yes. The workshop's app runs on Android 8 or newer. Download the demo build from GitHub, tap Use the sample workshop, and it opens on the same live sample as this site.",
  },
  {
    q: "What is real today, and what is a sample?",
    a: "Weighing, the check of both readings, OK and Problem, the locked record, settlements and the bill arithmetic all run in the sample workshop, on made-up names and numbers. In the sample you answer for the karigar yourself. Banks, and the GST and e-way portals, are not connected yet.",
  },
  {
    q: "How sure is the reading of the scale?",
    a: "A weight is accepted only when the phone and a cloud model read the same digits. If they differ, nothing is saved and you weigh again. Accuracy on real workshop photos is not published yet; that comes next.",
  },
  {
    q: "What if his reply is unclear?",
    a: `Otto asks him again. In the reply test, ${asked} of ${replyTotal.replies} replies were marked unclear and asked again, and none was taken as an OK.`,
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
    a: "An Android phone at the scale for weighing, and any browser for the board. The scale you already have is enough.",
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

/** A phone with a real screen of the app in it. */
function Phone({ src, alt, sizes = "290px", priority }: { src: StaticImageData; alt: string; sizes?: string; priority?: boolean }) {
  return (
    <div className="lp-phone">
      <Image src={src} alt={alt} sizes={sizes} priority={priority} placeholder="blur" />
    </div>
  );
}

function SampleButton({ label = "Open the sample workshop", small }: { label?: string; small?: boolean }) {
  return (
    <form action={startDemo}>
      <button type="submit" className={`lp-btn lp-btn-ink${small ? " lp-btn-sm" : ""}`}>
        {label} <ArrowRight aria-hidden className="size-[18px]" />
      </button>
    </form>
  );
}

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

      <header className="lp-frame">
        <nav aria-label="Main" className="lp-nav">
          <Link href="/" className="lp-mark">
            Otto
          </Link>
          <div className="lp-top-links lp-nav-mid">
            <a href="#how">How it works</a>
            <a href="#karigar">For karigars</a>
            <a href="#questions">Questions</a>
          </div>
          <div className="lp-top-links flex items-center gap-5">
            <Link href="/login">Sign in</Link>
            <SampleButton label="Try it now" small />
          </div>
        </nav>

        <div id="main" className="lp-hero">
          <h1 className="lp-display">Know where all your gold is.</h1>
          <p className="lp-lead">
            Otto is the gold ledger for job-work workshops. Photograph the scale, your karigar says OK on WhatsApp in his own language, and that
            weight is locked for both of you.
          </p>
          <div className="lp-hero-actions">
            <SampleButton />
            <AndroidButton />
          </div>
          <p className="lp-hero-facts">
            Android app for the workshop, web board for any browser. Nothing to install for the karigar.{" "}
            <Link href={sampleLinks.account} className="underline underline-offset-4">
              See a karigar&apos;s page
            </Link>
          </p>

          <div className="lp-stage">
            <Image src={bench} alt="A goldsmith's bench with a pair of gold bangles on a pocket scale" sizes="(max-width: 1320px) 100vw, 1240px" priority placeholder="blur" />
            <div className="lp-stage-phones">
              <Phone src={today} alt="The workshop's Today screen: 192.230 g of pure gold out with three karigars" sizes="(max-width: 700px) 43vw, 290px" priority />
              <Phone src={confirmMl} alt="The karigar's page in Malayalam, asking him to check a weight" sizes="(max-width: 700px) 43vw, 290px" priority />
            </div>
            <p className="lp-stage-note">
              <Image src={padlock} alt="" width={48} height={48} />
              <span className="font-semibold">His OK locks the weight.</span>
            </p>
          </div>
        </div>
      </header>

      <main>
        {/* The problem, from the owner's side of the scale. */}
        <section id="problem" aria-labelledby="problem-title" className="lp-section lp-frame">
          <div className="lp-head">
            <h2 id="problem-title" className="lp-h2" data-reveal>
              A notebook can&apos;t settle an argument.
            </h2>
            <p className="lp-lead" data-reveal style={i(1)}>
              Gold goes out to the bench every morning on trust. It comes back days later, a little lighter, and the two sides never wrote down
              the same number.
            </p>
          </div>

          <div className="lp-bento">
            <div className="lp-tile lp-tile-photo lp-c7 lp-r2" data-reveal>
              <Image src={notebook} alt="An old account notebook with handwritten gram weights, several crossed out" fill sizes="(max-width: 1100px) 100vw, 720px" placeholder="blur" />
              <div className="lp-tile-cap">
                <h3 className="lp-heading">One side writes it down.</h3>
                <p className="lp-body">
                  Weights live in the owner&apos;s notebook and the karigar&apos;s memory. When a number is crossed out, nobody can show whose
                  number was right.
                </p>
              </div>
            </div>

            <div className="lp-tile lp-c5" data-reveal style={i(1)}>
              <h3 className="lp-heading">Two scales never agree.</h3>
              <p className="lp-body">
                A steady gap between your scale and his is calibration, not theft. Without a record you both signed, it still turns into a fight.
              </p>
              <p className="lp-figure lp-big">
                0.2 to 0.3<small>g</small>
              </p>
              <p className="lp-src">The usual gap, from the job-work unit Otto is built in.</p>
            </div>

            <div className="lp-tile lp-tile-ink lp-c5" data-reveal style={i(2)}>
              <h3 className="lp-heading">Sometimes the gold just goes.</h3>
              <p className="lp-body">In eight reported cases around Mumbai, karigars left with the workshop&apos;s gold. Not one report mentions a written record.</p>
              <p className="lp-figure lp-big">
                8.1<small>kg</small>
              </p>
              <p className="lp-src">Free Press Journal reports, Jan 2024 to Jan 2026.</p>
            </div>

            <div className="lp-tile lp-tile-wash lp-c6" data-reveal>
              <h3 className="lp-heading">Every lot loses a little in the making.</h3>
              <p className="lp-body">
                The karigar&apos;s allowance is about 1.3 g in every 100 g. Past that, it is somebody&apos;s loss, and the notebook can&apos;t say
                whose.
              </p>
              <p className="lp-figure lp-big">
                1.3<small>g per 100 g</small>
              </p>
              <p className="lp-src">IIMA and XLRI, 2023: 123 karigars in seven hubs.</p>
            </div>

            <div className="lp-tile lp-c6" data-reveal style={i(1)}>
              <h3 className="lp-heading">The man holding the gold never sees the number.</h3>
              <p className="lp-body">
                Tally, Marg and the jewellery billing apps keep the owner&apos;s books. Not one lets the karigar see his own balance or agree to a
                weight, so he never signs anything.
              </p>
              <p className="lp-figure lp-big">0 apps</p>
              <p className="lp-src">Tally, Marg, SwarnApp, Online Munim and JewelAcc, checked Nov 2026.</p>
            </div>
          </div>
        </section>

        {/* How one weighing works, on the real screens. */}
        <section id="how" aria-labelledby="how-title" className="lp-section lp-frame">
          <div className="lp-head">
            <h2 id="how-title" className="lp-h2" data-reveal>
              Weigh it. He says OK. It locks.
            </h2>
            <p className="lp-lead" data-reveal style={i(1)}>
              Every handover of gold, out to the bench or back from it, goes through the same three steps. It takes less time than writing it in
              the book.
            </p>
          </div>

          <ol className="lp-steps">
            <li className="lp-tile lp-tile-2" data-reveal>
              <h3 className="lp-heading">You photograph the scale.</h3>
              <p className="lp-body">Pick the lot and the karigar, point the phone at the display. Otto reads the digits and keeps the photo with the weight.</p>
              <div className="lp-tile-phone">
                <Phone src={weigh} alt="The Weigh screen: what you are weighing and which lot" />
              </div>
            </li>
            <li className="lp-tile lp-tile-wash" data-reveal style={i(1)}>
              <h3 className="lp-heading">He checks it in his language.</h3>
              <p className="lp-body">A WhatsApp link opens the weight and the photo. One tap for OK, one for Problem. No app, no password.</p>
              <div className="lp-tile-phone">
                <Phone src={confirmBn} alt="The karigar's page in Bengali, with OK and Problem" />
              </div>
            </li>
            <li className="lp-tile lp-tile-2" data-reveal style={i(2)}>
              <h3 className="lp-heading">The weight is locked.</h3>
              <p className="lp-body">His OK seals it into the lot&apos;s record. Nobody can quietly change it later, you included.</p>
              <div className="lp-tile-phone">
                <Phone src={lockedScreen} alt="An accepted weighing: 62.000 g, both said OK, locked" />
              </div>
            </li>
          </ol>
        </section>

        {/* What the owner gets: the workshop on one phone. */}
        <section id="workshop" aria-labelledby="workshop-title" className="lp-section lp-frame">
          <div className="lp-head">
            <h2 id="workshop-title" className="lp-h2" data-reveal>
              The whole workshop on one phone.
            </h2>
            <p className="lp-lead" data-reveal style={i(1)}>
              Lots, karigars, purity, papers and labour, kept the way job work really runs: gold given per karigar, delivered in parts, paid by the
              gram.
            </p>
          </div>

          <div className="lp-bento">
            <div className="lp-tile lp-tile-wash lp-c7" data-reveal>
              <h3 className="lp-heading">See who holds your gold, right now.</h3>
              <p className="lp-body">Pure gold out with each karigar, biggest first. Lots running late are flagged before the due date, not after.</p>
              <div className="lp-tile-phone">
                <Phone src={today} alt="The Today screen: gold out per karigar and what needs you" />
              </div>
            </div>

            <div className="lp-tile lp-c5" data-reveal style={i(1)}>
              <h3 className="lp-heading">Pure gold, not just weight.</h3>
              <p className="lp-body">22K at 91.6 touch is a different number from the one on the scale. Every account is kept in pure gold, so it adds up.</p>
              <p className="lp-figure lp-big">
                45.910<small>g pure</small>
              </p>
              <p className="lp-src">The pure gold in a 50.120 g lot of 22K given to Ravi.</p>
              <div className="lp-sum" aria-label="Lot 19: 50.120 g given at 91.6 touch is 45.910 g of pure gold">
                <p className="lp-sum-row">
                  <span>Given to Ravi</span>
                  <span>50.120 g</span>
                </p>
                <p className="lp-sum-row">
                  <span>Touch</span>
                  <span>91.60</span>
                </p>
                <p className="lp-sum-row">
                  <span>Pure gold given</span>
                  <span>45.910 g</span>
                </p>
              </div>
            </div>

            <div className="lp-tile lp-tile-2 lp-c4" data-reveal>
              <h3 className="lp-heading">Otto AI drafts. You send.</h3>
              <p className="lp-body">Reminders for late lots, labour bills and challans are written for you. Nothing leaves until you tap Approve.</p>
              <div className="lp-tile-phone">
                <Phone src={needsYou} alt="Needs you: a reminder drafted by Otto AI, waiting for Approve and send" />
              </div>
            </div>

            <div className="lp-tile lp-c4" data-reveal style={i(1)}>
              <h3 className="lp-heading">A record that checks itself.</h3>
              <p className="lp-body">Each entry is chained to the one before it. Change any old entry and the check fails, so anyone can see the record is whole.</p>
              <Image src={padlock} alt="" className="lp-obj" sizes="230px" />
            </div>

            <div className="lp-tile lp-c4" data-reveal style={i(2)}>
              <h3 className="lp-heading">When he says Problem.</h3>
              <p className="lp-body">He says what is wrong, typed or by voice. It becomes a dispute with its own steps, not an argument at the bench.</p>
              <ul className="lp-flow">
                <li data-done="">He taps Problem and says why</li>
                <li data-done="">You see it, with the photo</li>
                <li>You weigh again, together</li>
                <li>Both say OK to the new weight</li>
              </ul>
            </div>

            <div className="lp-tile lp-tile-2 lp-c7" data-reveal>
              <h3 className="lp-heading">Labour paid, and agreed.</h3>
              <p className="lp-body">
                Advances, part payments and TDS come to one figure he has seen. Each payment waits for his OK too, so settlement day is short.
              </p>
              <div className="lp-tile-phone">
                <Phone src={payments} alt="A karigar's settlement: labour, advances, and payments he said OK to" />
              </div>
            </div>

            <div className="lp-tile lp-c5" data-reveal style={i(1)}>
              <h3 className="lp-heading">Papers for the shop and your CA.</h3>
              <p className="lp-body">
                Delivery challan and labour bill, or a sale bill when you hallmark, with HSN or SAC, GST and TDS filled in from signed weights only.
              </p>
              <Image src={papers} alt="" className="lp-obj" sizes="230px" />
            </div>
          </div>
        </section>

        {/* Every way in: the app at the scale, the board in a browser, a link for the karigar. */}
        <section id="get" aria-labelledby="get-title" className="lp-section lp-frame">
          <div className="lp-head">
            <h2 id="get-title" className="lp-h2" data-reveal>
              One ledger, on every screen.
            </h2>
            <p className="lp-lead" data-reveal style={i(1)}>
              The owner weighs on Android, runs the workshop from any browser, and the karigar signs from a link. All of it on the same live
              record.
            </p>
          </div>

          <div className="lp-bento">
            <div className="lp-tile lp-tile-ink lp-c7 lp-r2" data-reveal>
              <h3 className="lp-heading">The Android app, at the scale.</h3>
              <p className="lp-body">
                Weigh in one tap. The phone reads the display, a cloud model reads it again, and nothing is saved unless both agree. Photos wait
                offline and sync later.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <AndroidButton tone="gold" />
                <span className="lp-src !mt-0">Android 8 or newer. Opens on the live sample workshop.</span>
              </div>
              <div className="lp-tile-phone lp-tile-phone-2">
                <Phone src={today} alt="The Android app's Today screen: gold out with each karigar" sizes="230px" />
                <Phone src={weigh} alt="The Android app's Weigh screen" sizes="230px" />
              </div>
            </div>

            <div className="lp-tile lp-tile-wash lp-c5" data-reveal style={i(1)}>
              <h3 className="lp-heading">The board, in any browser.</h3>
              <p className="lp-body">Every karigar, lot, dispute, payment and paper, on a laptop at the counter. No sign-up to try it.</p>
              <div className="mt-auto pt-6">
                <SampleButton small />
              </div>
            </div>

            <div className="lp-tile lp-c5" data-reveal style={i(2)}>
              <h3 className="lp-heading">For the karigar, a link.</h3>
              <p className="lp-body">It opens from WhatsApp in his language, with his weight and the photo. No app and no password.</p>
              <Link href={sampleLinks.account} className="lp-btn lp-btn-soft lp-btn-sm mt-auto self-start">
                See a karigar&apos;s page <ArrowRight aria-hidden className="size-[16px]" />
              </Link>
            </div>

            <div className="lp-tile lp-tile-2 lp-c6" data-reveal>
              <h3 className="lp-heading">At the bench, a PIN.</h3>
              <p className="lp-body">A karigar without a smartphone signs on the workshop&apos;s shared tablet with his own PIN.</p>
            </div>

            <div className="lp-tile lp-c6" data-reveal style={i(1)}>
              <h3 className="lp-heading">Open, and checkable.</h3>
              <p className="lp-body">Every line of Otto is on GitHub, and every locked record carries a hash anyone can check.</p>
              <a href="https://github.com/SooryaCodes/otto" className="lp-btn lp-btn-soft lp-btn-sm mt-6 self-start">
                Code on GitHub <ArrowRight aria-hidden className="size-[16px]" />
              </a>
            </div>
          </div>
        </section>

        {/* The karigar's side of the scale. */}
        <section id="karigar" aria-labelledby="karigar-title" className="lp-section lp-frame">
          <div className="lp-head">
            <h2 id="karigar-title" className="lp-h2" data-reveal>
              The karigar sees it too.
            </h2>
            <p className="lp-lead" data-reveal style={i(1)}>
              The man at the bench sees what he holds, from a link on WhatsApp. When both sides see the same number, there is nothing left to argue
              about.
            </p>
          </div>

          <div className="lp-bento">
            <div className="lp-tile lp-tile-photo lp-c5" data-reveal>
              <Image src={karigar} alt="A goldsmith at his bench, reading his phone" fill sizes="(max-width: 1100px) 100vw, 520px" className="object-[50%_30%]" placeholder="blur" />
              <div className="lp-tile-cap">
                <h3 className="lp-heading">Nothing to install.</h3>
                <p className="lp-body">No app, no password. If he has no smartphone, he signs on the bench tablet with his own PIN.</p>
              </div>
            </div>

            <div className="lp-tile lp-tile-wash lp-c7" data-reveal style={i(1)}>
              <h3 className="lp-heading">What he holds, in pure gold.</h3>
              <p className="lp-body">
                Malayalam, Hindi, Bengali, Tamil or English, each person picks his own. The words change. The numbers never do.
              </p>
              <div className="lp-tile-phone lp-tile-phone-2">
                <Phone src={accountMl} alt="A karigar's account in Malayalam: 4.562 g of pure gold with him" sizes="230px" />
                <Phone src={accountHi} alt="The same account in Hindi, with the same 4.562 g" sizes="230px" />
              </div>
            </div>

            <div id="try" className="lp-tile lp-tile-2 lp-c12" data-reveal>
              <LiveConfirm
                initial="ml"
                weight={WEIGHT}
                languages={languages}
                intro={
                  <>
                    <h3 className="lp-h2">Try his OK.</h3>
                    <p className="lp-lead mt-4 max-w-[40ch]">
                      This is the page he opens from WhatsApp. Pick his language, then tap OK or Problem. Nothing is sent anywhere.
                    </p>
                  </>
                }
              />
            </div>
          </div>
        </section>

        {/* The proof, then what is not done yet. */}
        <section id="proof" aria-labelledby="proof-title" className="lp-section lp-frame">
          <div className="lp-tile lp-tile-ink" style={{ padding: "clamp(32px, 5vw, 72px)" }} data-reveal>
            <h2 id="proof-title" className="lp-h2 max-w-[18ch]">
              {replyTotal.falseOk === 0 ? "Zero" : replyTotal.falseOk} false OKs in {replyTotal.replies} replies.
            </h2>
            <p className="lp-lead mt-5 max-w-[56ch] text-[var(--lp-on-ink-2)]">
              A wrong OK would lock a wrong weight, so the reply reader is tested on replies it never saw while it was built: ten in each of five
              languages, on {replyTestDate}. The replies were written by us, not yet by working karigars.
            </p>
            <div className="lp-proof">
              <div>
                <p className="lp-figure">{replyTotal.falseOk}</p>
                <p>replies wrongly taken as an OK</p>
              </div>
              <div>
                <p className="lp-figure">{replyTotal.right}</p>
                <p>of {replyTotal.replies} read right the first time</p>
              </div>
              <div>
                <p className="lp-figure">{asked}</p>
                <p>marked unclear and asked again</p>
              </div>
            </div>
            <Link href="/accuracy" className="lp-btn lp-btn-white mt-10 self-start">
              How we test <ArrowRight aria-hidden className="size-[18px]" />
            </Link>
          </div>
        </section>

        <section id="questions" aria-labelledby="questions-title" className="lp-section lp-frame">
          <div className="lp-head">
            <h2 id="questions-title" className="lp-h2" data-reveal>
              Questions owners ask first.
            </h2>
            <p className="lp-lead" data-reveal style={i(1)}>
              Straight answers, before you try it.
            </p>
          </div>
          <div className="lp-faq">
            {limits.map((l, n) => (
              <div key={l.q} data-reveal style={i(n % 2)}>
                <h3>{l.q}</h3>
                <p>{l.a}</p>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="start-title" className="lp-section lp-frame">
          <div className="lp-cta" data-reveal>
            <div>
              <h2 id="start-title" className="lp-h2">
                See it in a sample workshop.
              </h2>
              <p className="lp-lead">Three karigars, open lots, papers and payments, all on made-up data. No sign-up. Or get the Android app, which opens on the same sample.</p>
              <div className="lp-hero-actions !justify-start">
                <SampleButton />
                <AndroidButton tone="white" />
              </div>
            </div>
            <Image src={bangles} alt="A pair of gold bangles on a pocket scale reading 50.120" sizes="400px" />
          </div>
        </section>
      </main>

      <footer className="lp-foot lp-frame">
        <div className="lp-foot-cols">
          <div>
            <p className="lp-mark">Otto</p>
            <p className="lp-foot-soft mt-2 max-w-[44ch]">
              The gold ledger for job-work workshops. Built by Zevora Labs in Kerala, from inside a family gold job-work unit.
            </p>
          </div>
          <nav aria-label="Try it" className="flex flex-col items-start">
            <p className="mb-1 font-semibold">Try it</p>
            <Link href={sampleLinks.account}>A karigar&apos;s page</Link>
            <Link href="/login">Sign in</Link>
            <a href="#try">Try his OK</a>
            <a href="https://github.com/SooryaCodes/otto/releases/latest">Android app</a>
          </nav>
          <nav aria-label="Read" className="flex flex-col items-start">
            <p className="mb-1 font-semibold">Read</p>
            <Link href="/accuracy">How we test</Link>
            <Link href="/n">Privacy notice</Link>
            <a href="https://github.com/SooryaCodes/otto">Code on GitHub</a>
          </nav>
        </div>
        <p className="lp-note lp-foot-soft mt-5 px-2">© 2026 Zevora Labs. Names and weights on this page come from the sample workshop.</p>
      </footer>
    </div>
  );
}
