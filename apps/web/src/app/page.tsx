import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { startDemo } from "@/app/actions";
import { ChapterBar } from "@/components/landing/chapter-bar";
import { ConfirmCard, type ConfirmWords } from "@/components/landing/confirm-card";
import { Languages, type LanguageSheet } from "@/components/landing/languages";
import { Reveal } from "@/components/landing/reveal";
import { Stages } from "@/components/landing/stages";
import "@/components/landing/landing.css";
import { Art } from "@/components/otto/art";
import { getSampleLinks } from "@/lib/demo";
import { siteDescription, siteName, siteTitle } from "@/lib/site";
import bn from "@/messages/bn.json";
import en from "@/messages/en.json";
import hi from "@/messages/hi.json";
import ml from "@/messages/ml.json";
import ta from "@/messages/ta.json";
import heldOut from "@/data/replies-holdout.json";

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

/** Colour chapters: each section's ground and ink, from the one gold ramp. The bar takes them as it passes. */
const CHAPTER = {
  hero: { ground: "#F6F3EE", ink: "#1C140B" },
  proof: { ground: "#1C140B", ink: "#F6F3EE" },
  how: { ground: "#F3EAD6", ink: "#1C140B" },
  languages: { ground: "#FFFFFF", ink: "#1C140B" },
  sides: { ground: "#EFEAE2", ink: "#1C140B" },
  limits: { ground: "#F6F3EE", ink: "#1C140B" },
  start: { ground: "#A8812A", ink: "#1C140B" },
  footer: { ground: "#1C140B", ink: "#F6F3EE" },
} as const;

function chapter(name: keyof typeof CHAPTER) {
  return { "data-ground": CHAPTER[name].ground, "data-ink": CHAPTER[name].ink };
}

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

function sheet(code: string, name: string, english: string, m: Messages): LanguageSheet {
  return {
    code,
    name,
    english,
    title: m.confirm.title,
    given: m.common.direction.issue,
    ok: m.confirm.okButton,
    problem: m.confirm.problemButton,
    locked: m.common.status.locked,
    goldWithMe: m.account.goldWithMe,
  };
}

const sheets: LanguageSheet[] = [
  sheet("ml", "മലയാളം", "Malayalam", ml as Messages),
  sheet("bn", "বাংলা", "Bengali", bn as Messages),
  sheet("hi", "हिन्दी", "Hindi", hi as Messages),
  sheet("ta", "தமிழ்", "Tamil", ta as Messages),
  sheet("en", "English", "English", en),
];

/** The held-out reply test (eval/results/replies-holdout.json): replies the word lists were never tuned on. */
const TEST_LANGS = [
  { code: "ml", name: "മലയാളം", english: "Malayalam" },
  { code: "bn", name: "বাংলা", english: "Bengali" },
  { code: "hi", name: "हिन्दी", english: "Hindi" },
  { code: "ta", name: "தமிழ்", english: "Tamil" },
  { code: "en", name: "English", english: "English" },
] as const;
type TestRow = { replies: number; accuracyPercent: number; falseOk: number };
const testRows = TEST_LANGS.map((l) => {
  const r = (heldOut.report as Record<string, TestRow>)[l.code]!;
  return { ...l, replies: r.replies, right: Math.round((r.replies * r.accuracyPercent) / 100), falseOk: r.falseOk };
});
const testTotal = testRows.reduce((t, r) => ({ replies: t.replies + r.replies, right: t.right + r.right, falseOk: t.falseOk + r.falseOk }), {
  replies: 0,
  right: 0,
  falseOk: 0,
});
const testDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(
  new Date(heldOut.generatedAt),
);

const workshopGets = [
  "Every karigar on one board: gold out in pure weight, dates at risk, money owed.",
  "Weigh out and back by photo, at the scale or on the bench tablet.",
  "Otto AI drafts reminders, new plans, bills and settlements, and asks you before anything goes out.",
  "Papers ready: the e-way check, HUIDs and files for your CA.",
];

const karigarGets = [
  "His own account, in his language, from a WhatsApp link. No app, no password.",
  "OK or Problem on every weight: typed, tapped or spoken.",
  "What he holds and what he is owed, any time. He approves or questions each settlement.",
  "His record is his. He shares it with a bank until a date he sets.",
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
    a: `Otto asks again. In the test above, ${testTotal.replies - testTotal.right} of ${testTotal.replies} replies were marked unclear and asked again, and none was taken as an OK.`,
  },
  {
    q: "What if a karigar has no smartphone?",
    a: "He confirms on the workshop's bench tablet with his own PIN, so he needs no phone at all.",
  },
  {
    q: "Who can see a karigar's record?",
    a: "He can, always. Each side sees the entries it signed. He shares his record with a bank himself, and every share ends on a date he sets. Otto never asks for Aadhaar.",
  },
  {
    q: "Are the translations checked?",
    a: "Not yet. Malayalam, Bengali, Hindi and Tamil are drafts until a native speaker from the trade checks them. The numbers never change with the language.",
  },
];

export default async function Home() {
  const sampleLinks = await getSampleLinks();
  const art = await getTranslations({ locale: "en", namespace: "art" });
  const card = confirmWords(ml as Messages, "ml");
  const mlm = ml as Messages;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Otto",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Android, Web",
    description: siteDescription,
    creator: { "@type": "Organization", name: "Zevora Labs" },
  };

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
      <ChapterBar />

      <main id="main">
        {/* 1. The moment, and the product that answers it, live. */}
        {/*
          One scene in two halves. Left: who, when, and what Otto is. Right: the workshop's hands on the scale,
          and in front of it, on the bench, the page Manoj opens. On a phone the page comes first and the
          painting sits under it, so the live card is on the first screen.
        */}
        <section {...chapter("hero")} aria-labelledby="hero-title" className="lp-chapter lp-hero bg-ground">
          <div className="lp-frame grid gap-x-12 gap-y-10 lg:grid-cols-12">
            <div className="lp-hero-copy lg:col-span-6">
              <h1 id="hero-title" className="lp-h1">
                <span className="lp-soft block">Manoj, 9 PM, Thrissur.</span>
                <span className="block">124.300 g on his bench.</span>
              </h1>
              <p className="lp-lead mt-7 max-w-[34ch]">
                Otto is a gold ledger both sides sign. The workshop weighs, Manoj checks the scale photo on WhatsApp, taps OK, and the weight is locked for
                good.
              </p>
              <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-2">
                <form action={startDemo}>
                  <button type="submit" className="lp-btn lp-btn-ink">
                    Try the sample workshop <ArrowRight aria-hidden className="size-[18px]" />
                  </button>
                </form>
                <Link href={sampleLinks.account} className="lp-link">
                  See a karigar&apos;s account <ArrowRight aria-hidden className="size-4" />
                </Link>
              </div>
              <p className="lp-note mt-10 hidden max-w-[40ch] text-ink-2 lg:block">
                <a href="#proof" className="lp-proof-link">
                  <span className="num font-semibold text-ink">{testTotal.falseOk}</span> of {testTotal.replies} test replies taken as an OK by mistake.
                </a>
              </p>
            </div>
            <div className="lp-hero-scene lg:col-span-6 lg:col-start-7">
              <Art name="hero-scale" alt={art("heroScale")} preload sizes="(min-width: 1024px) 620px, (min-width: 560px) 520px, 100vw" delay={120} className="lp-hero-art" />
              <div className="lp-hero-card">
                <ConfirmCard words={card} weight={WEIGHT} />
              </div>
              <p className="lp-hero-caption lp-note text-ink-2">This is the page Manoj opens. Tap OK or Problem.</p>
            </div>
          </div>
        </section>

        {/* 2. Proof before promises: the reply test, as its own slip. */}
        <section id="proof" {...chapter("proof")} aria-labelledby="proof-title" className="lp-chapter scroll-mt-16 bg-ink text-ground" data-tall>
          <div className="lp-frame grid items-end gap-x-12 gap-y-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <h2 id="proof-title" className="lp-h2" data-reveal>
                An OK is never guessed
              </h2>
              <p className="lp-lead mt-5 max-w-[40ch] text-ground" data-reveal style={{ "--i": 1 } as React.CSSProperties}>
                Karigars answer in their own words, typed or spoken. We tested Otto on {testTotal.replies} replies in five languages that it had never seen.
              </p>
              <p
                className="mt-10 font-[family-name:var(--font-display)] text-[clamp(140px,17vw,250px)] leading-[0.8] font-semibold tracking-[-0.04em] text-[#D8B45C]"
                data-reveal
                style={{ "--i": 2 } as React.CSSProperties}
              >
                {testTotal.falseOk}
              </p>
              <p className="lp-lead mt-4 text-ground" data-reveal style={{ "--i": 3 } as React.CSSProperties}>
                replies taken as an OK by mistake.
              </p>
            </div>
            <div className="lg:col-span-5 lg:col-start-8" data-reveal style={{ "--i": 2 } as React.CSSProperties}>
              <div data-ui className="rounded-[20px] bg-[#FFFDF8] p-5 text-ink sm:p-7">
                <p className="font-semibold">Reply test, {testDate}</p>
                <p className="text-sm text-ink-2">Replies the word lists were never tuned on</p>
                <table className="mt-5 w-full text-[15px]">
                  <thead>
                    <tr className="text-left text-sm text-ink-2">
                      <th scope="col" className="pb-2 font-normal">
                        Language
                      </th>
                      <th scope="col" className="pb-2 text-right font-normal">
                        Replies
                      </th>
                      <th scope="col" className="pb-2 text-right font-normal">
                        Read right
                      </th>
                      <th scope="col" className="pb-2 text-right font-normal">
                        False OK
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {testRows.map((r) => (
                      <tr key={r.code}>
                        <th scope="row" className="py-1.5 text-left font-normal">
                          <span lang={r.code} className="font-[family-name:var(--font-display)] font-semibold">{r.name}</span>
                        </th>
                        <td className="num py-1.5 text-right">{r.replies}</td>
                        <td className="num py-1.5 text-right">{r.right}</td>
                        <td className="num py-1.5 text-right">{r.falseOk}</td>
                      </tr>
                    ))}
                    <tr className="font-semibold">
                      <th scope="row" className="pt-3 text-left">
                        All five
                      </th>
                      <td className="num pt-3 text-right">{testTotal.replies}</td>
                      <td className="num pt-3 text-right">{testTotal.right}</td>
                      <td className="num pt-3 text-right">{testTotal.falseOk}</td>
                    </tr>
                  </tbody>
                </table>
                <p className="mt-5 rounded-[14px] bg-surface-2 p-4 text-[15px]">
                  The other {testTotal.replies - testTotal.right} were marked unclear, so Otto asked again. Nothing is locked on a guess.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 3. How it works: one handover, four stops. */}
        <section id="how" {...chapter("how")} aria-labelledby="how-title" className="scroll-mt-16">
          <Stages />
        </section>

        {/* 4. Five languages, one weight. */}
        <section id="languages" {...chapter("languages")} aria-labelledby="lang-title" className="lp-chapter bg-surface">
          <div className="lp-frame">
            <div className="grid items-end gap-x-12 gap-y-5 lg:grid-cols-12">
              <h2 id="lang-title" className="lp-h2 lg:col-span-7" data-reveal>
                His language. The same numbers.
              </h2>
              <p className="lp-lead lg:col-span-5" data-reveal style={{ "--i": 1 } as React.CSSProperties}>
                Malayalam, Bengali, Hindi, Tamil and English today. Every word changes to his; the weight never does.
              </p>
            </div>
            <div className="mt-12" data-reveal style={{ "--i": 2 } as React.CSSProperties}>
              <Languages sheets={sheets} weight={WEIGHT} held="31.868" initial="bn" />
            </div>
          </div>
        </section>

        {/* 5. What each side gets: the same record, read from both ends. */}
        <section id="sides" {...chapter("sides")} aria-labelledby="sides-title" className="scroll-mt-16 bg-surface-2">
          <div className="lp-frame pt-[clamp(72px,10vw,144px)] pb-12 text-center">
            <h2 id="sides-title" className="lp-h2 mx-auto max-w-[18ch]" data-reveal>
              Otto reads the same from both sides
            </h2>
            <p className="lp-lead mx-auto mt-5 max-w-[44ch]" data-reveal style={{ "--i": 1 } as React.CSSProperties}>
              One record of every gram. The workshop and the karigar each hold it, and neither can change it alone.
            </p>
          </div>
          <div className="grid lg:grid-cols-2">
            <article aria-labelledby="side-workshop" className="lp-edge-l bg-surface-2 pt-6 pr-[var(--lp-margin)] pb-[clamp(56px,8vw,112px)] lg:pr-12">
              <div className="ml-auto max-w-[560px]">
                <h3 id="side-workshop" className="display text-[26px]">
                  The workshop
                </h3>
                <ul className="lp-lead mt-5 space-y-3">
                  {workshopGets.map((t) => (
                    <li key={t} className="flex gap-3">
                      <span aria-hidden className="mt-[0.6em] size-2 shrink-0 rounded-full bg-gold" />
                      {t}
                    </li>
                  ))}
                </ul>
                <div data-ui className="mt-10 rounded-[20px] bg-surface p-5 text-[15px] sm:p-6">
                  <p className="text-ink-2">Gold out with karigars</p>
                  <p className="display num mt-1 text-[40px] leading-none tracking-[-0.02em]">
                    105.341<span className="unit"> g</span>
                  </p>
                  <ul className="mt-5 space-y-2.5">
                    {[
                      ["Selvam", "37.872", "On track", "bg-good"],
                      ["Manoj", "31.868", "On track", "bg-good"],
                      ["Biswajit", "21.801", "Watch", "bg-watch"],
                      ["Ramesh", "13.800", "Late", "bg-bad"],
                    ].map(([name, g, s, dot]) => (
                      <li key={name} className="flex items-center justify-between gap-3">
                        <span className="font-medium">{name}</span>
                        <span className="flex items-center gap-5">
                          <span className="num font-semibold">{g}{"\u202F"}g</span>
                          <span className="flex w-20 items-center gap-2 text-sm">
                            <span aria-hidden className={`size-2 rounded-full ${dot}`} />
                            {s}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </article>
            <article aria-labelledby="side-karigar" className="lp-edge-r bg-gold-wash pt-14 pb-[clamp(56px,8vw,112px)] pl-[var(--lp-margin)] lg:pt-6 lg:pl-12">
              <div className="max-w-[560px]">
                <h3 id="side-karigar" className="display text-[26px]">
                  The karigar
                </h3>
                <ul className="lp-lead mt-5 space-y-3">
                  {karigarGets.map((t) => (
                    <li key={t} className="flex gap-3">
                      <span aria-hidden className="mt-[0.6em] size-2 shrink-0 rounded-full bg-gold" />
                      {t}
                    </li>
                  ))}
                </ul>
                <div data-ui lang="ml" className="mt-10 rounded-[20px] bg-surface p-5 text-[15px] sm:p-6">
                  <p className="text-ink-2">{mlm.account.goldWithMe}</p>
                  <p className="display num mt-1 text-[40px] leading-none tracking-[-0.02em]">
                    31.868<span className="unit"> g</span>
                  </p>
                  <div className="mt-5 rounded-[14px] bg-surface-2 p-4">
                    <p className="text-sm text-ink-2">{mlm.account.youReceive}</p>
                    <p className="num mt-0.5 text-2xl font-semibold">₹7,171.06</p>
                  </div>
                  <div className="mt-3 grid gap-2 min-[440px]:grid-cols-2">
                    <span className="flex min-h-11 items-center justify-center rounded-full bg-ink px-3 text-center text-sm font-semibold text-ground">
                      {mlm.account.approve}
                    </span>
                    <span className="flex min-h-11 items-center justify-center rounded-full bg-surface-2 px-3 text-center text-sm font-semibold">
                      {mlm.account.question}
                    </span>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* 6. The honest limits, after the evidence. */}
        <section id="questions" {...chapter("limits")} aria-labelledby="limits-title" className="lp-chapter bg-ground">
          <div className="lp-frame grid gap-x-12 gap-y-8 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <div className="lg:sticky lg:top-28">
                <h2 id="limits-title" className="lp-h2" data-reveal>
                  The honest limits
                </h2>
                <p className="lp-lead mt-5" data-reveal style={{ "--i": 1 } as React.CSSProperties}>
                  What works, what is a sample, and what is not built yet.
                </p>
              </div>
            </div>
            <div className="lp-faq space-y-2 lg:col-span-8">
              {limits.map((f, i) => (
                <details key={f.q} name="limits" open={i === 0}>
                  <summary>
                    {f.q}
                    <span aria-hidden className="lp-plus" />
                  </summary>
                  <p className="max-w-[60ch] px-6 pb-6 text-base leading-relaxed">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* 7. The one action: the product's own first screen, already open. */}
        <section id="start" {...chapter("start")} aria-labelledby="start-title" className="lp-chapter bg-[#A8812A] text-ink" data-tall>
          <div className="lp-frame grid items-end gap-x-12 gap-y-10 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <h2 id="start-title" className="lp-h1" data-reveal>
                Sign your first weight
              </h2>
              <p className="lp-lead mt-6 max-w-[36ch]" data-reveal style={{ "--i": 1 } as React.CSSProperties}>
                You open a made-up workshop as its owner. Answer as the karigar would, and watch his weight lock.
              </p>
            </div>
            <div className="lg:col-span-5 lg:col-start-8">
              <div data-ui className="mx-auto max-w-[440px] rounded-[24px] bg-surface p-6 sm:p-8 lg:mr-0">
                <Art name="pouches" size="spot" enter={false} />
                <p className="display mt-3 text-[28px] leading-tight">Try the sample workshop</p>
                <p className="mt-2 text-ink-2">Made-up karigars, lots and weighings. You open it as its owner.</p>
                <form action={startDemo} className="mt-6">
                  <button type="submit" className="lp-btn lp-btn-ink w-full">
                    Open the sample workshop <ArrowRight aria-hidden className="size-[18px]" />
                  </button>
                </form>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer {...chapter("footer")} className="bg-ink text-ground">
        <div className="lp-frame pt-20 pb-10">
          <div className="grid gap-10 md:grid-cols-12">
            <div className="md:col-span-5">
              <p className="lp-lead">Every gram of gold, signed by both sides.</p>
              <p className="lp-note mt-3 max-w-[44ch] text-ground/75">
                Built by Zevora Labs in Kerala. Our family runs a gold job-work unit, so Otto is built from inside the trade.
              </p>
            </div>
            <nav aria-label="Try it" className="flex flex-col items-start md:col-span-3">
              <Link href="/demo" className="inline-flex min-h-11 items-center hover:underline hover:underline-offset-4">
                Sample workshop
              </Link>
              <Link href={sampleLinks.account} className="inline-flex min-h-11 items-center hover:underline hover:underline-offset-4">
                A karigar&apos;s account
              </Link>
              <Link href="/n" className="inline-flex min-h-11 items-center hover:underline hover:underline-offset-4">
                Privacy notice
              </Link>
              <Link href="/login" className="inline-flex min-h-11 items-center hover:underline hover:underline-offset-4">
                Sign in
              </Link>
            </nav>
            <div className="flex flex-col items-start md:col-span-4">
              <a href="https://github.com/SooryaCodes/otto" className="inline-flex min-h-11 items-center hover:underline hover:underline-offset-4">
                Code on GitHub
              </a>
              <p className="lp-note mt-2 text-ground/75">Every name and number on this page is made up.</p>
            </div>
          </div>
          <p
            aria-hidden
            className="mt-16 text-center font-[family-name:var(--font-display)] text-[clamp(96px,24vw,360px)] leading-[0.8] font-semibold tracking-[-0.04em] text-ground"
          >
            Otto
          </p>
          <p className="lp-note mt-8 text-center text-ground/75">© 2026 Zevora Labs. Otto reads the same from both sides.</p>
        </div>
      </footer>
    </div>
  );
}
