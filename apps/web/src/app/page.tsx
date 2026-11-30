import { ArrowRight, CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ApprovalCard } from "@/components/landing/approval";
import { Checker } from "@/components/landing/checker";
import { credits, pictures, repoUrl, team, type Picture } from "@/components/landing/data";
import { BenchFragment, BoardFragment, KarigarFragment } from "@/components/landing/fragments";
import { HeroConfirm } from "@/components/landing/hero-confirm";
import styles from "@/components/landing/styles";
import { Languages, type LanguageSheet } from "@/components/landing/languages";
import { Reveal } from "@/components/landing/reveal";
import { getSampleLinks } from "@/lib/demo";
import { siteDescription, siteName, siteTitle } from "@/lib/site";
import bn from "@/messages/bn.json";
import en from "@/messages/en.json";
import hi from "@/messages/hi.json";
import ml from "@/messages/ml.json";
import ta from "@/messages/ta.json";

export const metadata: Metadata = {
  title: { absolute: siteTitle },
  description: siteDescription,
  alternates: { canonical: "/" },
  openGraph: { type: "website", url: "/", siteName, title: siteTitle, description: siteDescription, locale: "en_IN" },
  twitter: { card: "summary_large_image", title: siteTitle, description: siteDescription },
};

type Messages = typeof en;

function languageSheet(code: string, name: string, english: string, m: Messages): LanguageSheet {
  return {
    code,
    name,
    english,
    rows: [
      { figure: "62.000", unit: "g", title: m.confirm.title, note: `${m.common.direction.issue} · ${m.common.kind.piece}`, status: m.common.status.pending, tone: "watch" },
      { figure: "35.000", unit: "g", title: m.common.direction.return, note: m.common.kind.piece, status: m.common.status.locked, tone: "good" },
      { figure: "3.240", unit: "g", title: m.common.kind.scrap, note: m.common.direction.return, status: m.common.status.locked, tone: "good" },
      { figure: "113.859", unit: "g", title: m.account.goldWithMe, note: `${m.account.openLots}: 2`, status: m.common.risk.on_track, tone: "good" },
      { figure: "₹21,700", title: m.account.youReceive, note: m.account.settlements, status: m.account.settlementStatus.pending, tone: "watch" },
    ],
  };
}

const languageSheets: LanguageSheet[] = [
  languageSheet("ml", "മലയാളം", "Malayalam", ml as Messages),
  languageSheet("bn", "বাংলা", "Bengali", bn as Messages),
  languageSheet("hi", "हिन्दी", "Hindi", hi as Messages),
  languageSheet("ta", "தமிழ்", "Tamil", ta as Messages),
  languageSheet("en", "English", "English", en),
];

const steps = [
  { word: "Seconds", name: "Photograph", clause: "First, the giver photographs the scale. The phone and a cloud model each read it.", grow: 3, tone: "wash" },
  { word: "Instant", name: "Check", clause: "Then plain code accepts the weight only if both readings agree.", grow: 1.4, tone: "stone" },
  { word: "One tap", name: "Confirm", clause: "Then the other side says OK or Problem on WhatsApp, in his language.", grow: 4, tone: "gold" },
  { word: "For good", name: "Locked", clause: "Last, the entry joins a chain nobody can edit alone.", grow: 5.5, tone: "ink" },
] as const;

const faqs = [
  {
    q: "Who can see a karigar's record?",
    a: "Each side sees the entries it signed. The karigar's full record is his. He shares it with a lender himself, and every share ends on a date he sets. Otto never asks for Aadhaar.",
  },
  {
    q: "What if the network drops?",
    a: "The scale photo waits on the phone and goes when the network returns. Every WhatsApp message also carries a signed link, so a weight can be confirmed in any browser.",
  },
  {
    q: "What if a karigar has no smartphone?",
    a: "At the workshop he confirms on the bench tablet with his own PIN, so he needs no phone at all.",
  },
  {
    q: "What if two scales disagree?",
    a: "First the usual gap between the two scales is checked. Beyond it, both weigh again on a third scale they named at set-up. Every weighing is kept.",
  },
  {
    q: "What is simulated today?",
    a: "Weighing, the Checker, confirming, the locked chain and the bill arithmetic work in the sample workshop, on sample data. Karigar replies, the bank feed, the GST and e-way portals and the lender connection are simulated and labelled. Translations are drafts until a native speaker from the trade checks them.",
  },
];

interface Plan {
  name: string;
  price: string;
  period: string;
  rows: string[];
  action: { label: string; href: string };
  chosen?: boolean;
}

const planRows = ["Who it is for", "How weights are signed", "His own account, in his language", "Papers for every delivery", "Settlements", "Otto AI"];

function plans(accountHref: string): Plan[] {
  return [
    {
      name: "Karigar",
      price: "Free",
      period: "always",
      rows: ["Goldsmiths who take gold", "WhatsApp, a link or a PIN", "Always", "Not needed", "He approves each line", "Reminders in his language"],
      action: { label: "See his account", href: accountHref },
    },
    {
      name: "Workshop",
      price: "₹999",
      period: "a month",
      rows: ["Units with workers at the bench", "Owner app and bench tablet", "For every worker", "Challan, labour bill, sale bill", "Drafted for both sides", "Drafts, asks you first"],
      action: { label: "Try the sample workshop", href: "/demo" },
      chosen: true,
    },
    {
      name: "Jeweller",
      price: "₹2,999",
      period: "a month",
      rows: ["Shops that give gold out", "Owner app at the counter", "For every karigar", "Challan and sale bill", "Drafted for both sides", "Drafts, customer updates too"],
      action: { label: "Open the sample board", href: "/demo" },
    },
  ];
}

function Photo({ picture, className, sizes, preload = false, eager = false }: { picture: Picture; className?: string; sizes: string; preload?: boolean; eager?: boolean }) {
  return (
    <Image
      src={picture.src}
      width={picture.width}
      height={picture.height}
      alt={picture.alt}
      sizes={sizes}
      preload={preload}
      loading={preload ? undefined : eager ? "eager" : "lazy"}
      className={className}
    />
  );
}

export default async function Home({ searchParams }: PageProps<"/">) {
  const sampleLinks = await getSampleLinks();
  const params = await searchParams;
  const initialPhone = typeof params.phone === "string" ? params.phone.slice(0, 12) : "62.000";
  const initialCloud = typeof params.cloud === "string" ? params.cloud.slice(0, 12) : "62.000";
  const planList = plans(sampleLinks.account);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Otto",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Android, Web",
    description: siteDescription,
    creator: { "@type": "Organization", name: "Zevora Labs" },
    offers: [
      { "@type": "Offer", name: "Karigar", price: "0", priceCurrency: "INR" },
      { "@type": "Offer", name: "Workshop", price: "999", priceCurrency: "INR" },
      { "@type": "Offer", name: "Jeweller", price: "2999", priceCurrency: "INR" },
    ],
  };

  return (
    <div id="landing" className={styles.page}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Reveal rootId="landing" />
      <a href="#main" className={styles.skip}>
        Skip to content
      </a>

      <div className={styles.sheet}>
        <header className={styles.bar}>
          <Link href="/" className={styles.wordmark} aria-label="Otto, home">
            <Image src="/otto.png" alt="" width={256} height={234} className={styles.wordmarkOwl} preload />
            <span>Otto</span>
          </Link>
          <nav aria-label="Main" className={styles.tab}>
            <a href="#how">How it works</a>
            <a href="#checker">The Checker</a>
            <a href="#pricing">Pricing</a>
          </nav>
          <Link href="/login" className={styles.signIn}>
            Sign in
          </Link>
        </header>

        <main id="main">
          {/* Hero: the masthead mosaic, then the title on the axis. */}
          <section className={styles.hero} aria-labelledby="hero-title">
            <div className={styles.heroText}>
              <h1 id="hero-title" className={styles.heroTitle}>
                <span className={styles.line}>
                  <span style={{ "--i": 0 } as React.CSSProperties}>Gold moves on trust.</span>
                </span>
                <span className={styles.line}>
                  <span style={{ "--i": 1 } as React.CSSProperties}>We make it signed.</span>
                </span>
              </h1>
              <div className={styles.heroLead}>
                <p className={styles.standfirst}>
                  Otto records every gram of gold handed between a jeweller, a workshop and a karigar, signed by both sides.
                </p>
                <Link href="/demo" className={styles.btnPrimary}>
                  Try the sample workshop <ArrowRight aria-hidden size={18} />
                </Link>
              </div>
            </div>

            <div className={styles.mosaic}>
              <div className={`${styles.cell} ${styles.cellA}`}>
                <Photo picture={pictures.ringTools} sizes="(min-width: 1024px) 17vw, 1px" className={styles.cover} eager />
              </div>
              <div className={`${styles.cell} ${styles.cellB} ${styles.drift}`}>
                <Photo picture={pictures.engraving} sizes="(min-width: 1024px) 34vw, 67vw" className={styles.cover} preload />
              </div>
              <div className={`${styles.cell} ${styles.cellC}`}>
                <HeroConfirm />
              </div>
              <div className={`${styles.cell} ${styles.cellD} ${styles.fieldInk}`} />
              <div className={`${styles.cell} ${styles.cellE} ${styles.fieldGold}`} />
              <div className={`${styles.cell} ${styles.cellF}`}>
                <Photo picture={pictures.bangles} sizes="(min-width: 1024px) 17vw, 34vw" className={styles.cover} preload />
              </div>
              <div className={`${styles.cell} ${styles.cellG} ${styles.fieldStone}`} />
              <div className={`${styles.cell} ${styles.cellH}`}>
                <Photo picture={pictures.tola} sizes="(min-width: 1024px) 17vw, 1px" className={styles.cover} eager />
              </div>
            </div>
          </section>

          {/* The moment. */}
          <section id="moment" className={`${styles.section} ${styles.moment}`} aria-labelledby="moment-title">
            <div className={styles.momentText}>
              <h2 id="moment-title" className={styles.h2} data-reveal>
                The only proof is a notebook line
              </h2>
              <p className={styles.statement} data-reveal style={{ "--i": 1 } as React.CSSProperties}>
                It is 9 PM in a Thrissur workshop. A karigar has 124.300 g of a jeweller&apos;s gold on his bench and a bridal necklace due in ten days. If the numbers ever disagree, it is his word against theirs, and he has less power.
              </p>
            </div>
            <figure className={styles.momentPhoto} data-reveal style={{ "--i": 2 } as React.CSSProperties}>
              <Photo picture={pictures.kollam} sizes="(min-width: 1024px) 34vw, 62vw" className={styles.cover} />
              <figcaption className={styles.caption}>A goldsmith at work in Kollam, Kerala.</figcaption>
            </figure>
            <p className={styles.momentNote} data-reveal style={{ "--i": 3 } as React.CSSProperties}>
              About 8.1 kg of gold went missing with karigars in eight cases around Mumbai in two years. None of the reports mentions a receipt or a register.
              <span className={styles.source}>Free Press Journal, 2024 to 2026</span>
            </p>
          </section>

          {/* How it works: the four steps as one bar, sized by how long each takes. */}
          <section id="how" className={`${styles.section} ${styles.how}`} aria-labelledby="how-title">
            <h2 id="how-title" className={styles.h2Wide} data-reveal>
              Every handover, four steps
            </h2>
            <ol data-ui className={styles.steps}>
              {steps.map((s, i) => (
                <li key={s.name} className={styles.step} data-tone={s.tone} style={{ "--grow": s.grow, "--i": i } as React.CSSProperties} data-reveal>
                  <div className={styles.stepBlock}>
                    <p className={styles.stepWord}>{s.word}</p>
                    <p className={styles.stepName}>{s.name}</p>
                    {s.tone === "ink" ? (
                      <p className={styles.stepChain}>
                        <CircleCheck aria-hidden size={16} /> Chain checked, all entries verified
                      </p>
                    ) : null}
                  </div>
                  <p className={styles.stepClause}>{s.clause}</p>
                </li>
              ))}
            </ol>
          </section>

          {/* The live thing. */}
          <section id="checker" className={`${styles.section} ${styles.checkerSection}`} aria-labelledby="checker-title">
            <div className={styles.checkerIntro}>
              <h2 id="checker-title" className={styles.h2} data-reveal>
                Try the Checker
              </h2>
              <p className={styles.checkerLead} data-reveal style={{ "--i": 1 } as React.CSSProperties}>
                The phone and a cloud model each read the scale photo. Plain code accepts the weight only when both readings agree to the last digit. No model can overrule it.
              </p>
            </div>
            <div className={styles.checkerBody} data-reveal style={{ "--i": 2 } as React.CSSProperties}>
              <Checker initialPhone={initialPhone} initialCloud={initialCloud} />
            </div>
          </section>

          {/* Each side. */}
          <section id="sides" className={`${styles.section} ${styles.sides}`} aria-labelledby="sides-title">
            <h2 id="sides-title" className={styles.h2Wide} data-reveal>
              One record, three sides
            </h2>
            <div className={styles.stack}>
              <article className={styles.side} data-tone="wash">
                <h3 className={styles.sideName}>For the jeweller</h3>
                <p className={styles.sideText}>Every karigar on one board: gold out in pure weight, dates at risk, and what is owed. Issue and receive at the counter by photo.</p>
                <div className={styles.sideField}>
                  <BoardFragment />
                </div>
              </article>
              <article className={styles.side} data-tone="stone">
                <h3 className={styles.sideName}>For the workshop</h3>
                <p className={styles.sideText}>Both sides in one place: the shops you work for and the workers at your bench. Workers sign at the scale with a PIN; papers draft themselves.</p>
                <div className={styles.sideField}>
                  <BenchFragment />
                </div>
              </article>
              <article className={styles.side} data-tone="ink">
                <h3 className={styles.sideName}>For the karigar</h3>
                <p className={styles.sideText}>His own account with every jeweller, in his language, any time. Free, always. His record is his, shared only until a date he sets.</p>
                <div className={styles.sideField}>
                  <KarigarFragment />
                </div>
              </article>
            </div>
          </section>

          {/* Otto AI asks first. */}
          <section id="otto-ai" className={`${styles.section} ${styles.agent}`} aria-labelledby="agent-title">
            <ul className={styles.agentFacts} data-reveal>
              <li>Models propose.</li>
              <li>Code decides.</li>
              <li>People approve.</li>
            </ul>
            <div className={styles.agentText}>
              <h2 id="agent-title" className={styles.h2} data-reveal>
                Otto AI asks first
              </h2>
              <p className={styles.statement} data-reveal style={{ "--i": 1 } as React.CSSProperties}>
                <Image src="/otto.png" alt="Otto AI, a gold owl with a jeweller's loupe" width={256} height={234} className={styles.dropCap} />
                Otto AI drafts the reminders, the re-plans, the bills and the settlements. It never sends one on its own. Before money moves, a bill goes out, a date changes or a record is shared, it asks the person it affects, and waits.
              </p>
            </div>
            <div className={styles.agentCard} data-reveal style={{ "--i": 2 } as React.CSSProperties}>
              <ApprovalCard />
            </div>
          </section>

          {/* Languages. */}
          <section id="languages" className={`${styles.section} ${styles.languages}`} aria-labelledby="lang-title">
            <div className={styles.langHead}>
              <h2 id="lang-title" className={styles.h2Two} data-reveal>
                <span className={styles.soft}>His language, his account.</span>
                <span>The numbers never change.</span>
              </h2>
              <Link href={sampleLinks.account} className={styles.btnSecondary}>
                Open a karigar&apos;s account
              </Link>
            </div>
            <div data-reveal style={{ "--i": 1 } as React.CSSProperties}>
              <Languages sheets={languageSheets} initial="bn" />
            </div>
            <p className={styles.langFoot}>Five languages in the app today, eleven planned. Translations are drafts until a native speaker from the trade checks them.</p>
          </section>

          {/* Pricing. */}
          <section id="pricing" className={`${styles.section} ${styles.pricing}`} aria-labelledby="pricing-title">
            <table className={styles.priceTable}>
              <caption className={styles.srOnly}>Otto prices for karigars, workshops and jewellers</caption>
              <thead>
                <tr>
                  <th scope="col" className={styles.priceCorner}>
                    <h2 id="pricing-title" className={styles.h2}>
                      Free for karigars
                    </h2>
                  </th>
                  {planList.map((p) => (
                    <th key={p.name} scope="col" data-chosen={p.chosen ? "" : undefined}>
                      <span className={styles.planName}>{p.name}</span>
                      <span className={styles.planPrice}>{p.price}</span>
                      <span className={styles.planPeriod}>{p.period}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {planRows.map((row, r) => (
                  <tr key={row}>
                    <th scope="row">{row}</th>
                    {planList.map((p) => (
                      <td key={p.name} data-chosen={p.chosen ? "" : undefined}>
                        {p.rows[r]}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className={styles.priceActions}>
                  <th scope="row">
                    <span className={styles.srOnly}>Start</span>
                  </th>
                  {planList.map((p) => (
                    <td key={p.name} data-chosen={p.chosen ? "" : undefined}>
                      <Link href={p.action.href} className={p.chosen ? styles.btnPrimary : styles.btnSecondary}>
                        {p.action.label}
                      </Link>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>

            <div className={styles.planBlocks}>
              <h2 className={styles.h2}>Free for karigars</h2>
              {planList.map((p) => (
                <div key={p.name} className={styles.planBlock} data-chosen={p.chosen ? "" : undefined}>
                  <p className={styles.planName}>{p.name}</p>
                  <p className={styles.planPrice}>{p.price}</p>
                  <p className={styles.planPeriod}>{p.period}</p>
                  <dl>
                    {planRows.map((row, r) => (
                      <div key={row}>
                        <dt>{row}</dt>
                        <dd>{p.rows[r]}</dd>
                      </div>
                    ))}
                  </dl>
                  <Link href={p.action.href} className={p.chosen ? styles.btnPrimary : styles.btnSecondary}>
                    {p.action.label}
                  </Link>
                </div>
              ))}
            </div>
            <p className={styles.priceNote}>Jewellery shop software today costs ₹9,970 to ₹75,000 a year, and none of it lets a karigar see his own balance.</p>
          </section>

          {/* FAQ: a band per question, every answer open. */}
          <section id="faq" className={styles.faq} aria-labelledby="faq-title">
            <div className={styles.faqHead}>
              <h2 id="faq-title" className={styles.faqTitle} data-reveal>
                Fair questions
              </h2>
            </div>
            {faqs.map((f) => (
              <div key={f.q} className={styles.faqBand}>
                <h3 className={styles.faqQ} data-reveal>
                  {f.q}
                </h3>
                <p className={styles.faqA} data-reveal style={{ "--i": 1 } as React.CSSProperties}>
                  {f.a}
                </p>
              </div>
            ))}
          </section>

          {/* Close: three photographs, then the field with the action and the team. */}
          <section id="start" className={styles.close} aria-labelledby="close-title">
            <div className={styles.strip}>
              <Photo picture={pictures.tools} sizes="(min-width: 768px) 34vw, 100vw" className={styles.cover} />
              <Photo picture={pictures.margao} sizes="(min-width: 768px) 34vw, 50vw" className={styles.cover} />
              <Photo picture={pictures.scale} sizes="(min-width: 768px) 34vw, 50vw" className={styles.cover} />
            </div>
            <div className={styles.closeField}>
              <div className={styles.closeText}>
                <h2 id="close-title" className={styles.h2} data-reveal>
                  Sign your first weight
                </h2>
                <p className={styles.closeStatement} data-reveal style={{ "--i": 1 } as React.CSSProperties}>
                  Gold moves on trust. <Link href="/demo">Open the sample workshop</Link> and watch one weight get signed by both sides.
                </p>
                <p className={styles.closeTeam} data-reveal style={{ "--i": 2 } as React.CSSProperties}>
                  Built by Zevora Labs: {team.slice(0, -1).join(", ")} and {team.at(-1)}. Our family runs a gold job-work unit in Kerala, so we built Otto from inside the trade.
                </p>
              </div>
              <Image src="/otto.png" alt="" width={256} height={234} className={styles.closeOwl} />
            </div>
          </section>
        </main>
      </div>

      <footer className={styles.footer}>
        <div className={styles.footCols}>
          <div>
            <p className={styles.footFirst}>Otto</p>
            <p>Every gram of gold, signed by both sides.</p>
            <p>Zevora Labs, Kerala</p>
          </div>
          <nav aria-label="Try it">
            <p className={styles.footFirst}>Try it</p>
            <Link href="/demo">Sample workshop</Link>
            <Link href={sampleLinks.account}>A karigar&apos;s account</Link>
            <Link href="/accuracy">Reading accuracy</Link>
            <Link href="/login">Sign in</Link>
          </nav>
          <div>
            <p className={styles.footFirst}>Open</p>
            <a href={repoUrl}>Code on GitHub</a>
            <p>Every name and number shown is a placeholder.</p>
          </div>
          <div className={styles.footCredits}>
            <p className={styles.footFirst}>Pictures</p>
            <ul>
              {credits.map((c) => (
                <li key={c.src}>
                  <a href={c.page}>{c.title}</a>, {c.creator}, <a href={c.licenseUrl}>{c.license}</a>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className={styles.footMark}>
          <svg viewBox="0 4 216 120" role="img" aria-label="Otto" className={styles.footWord}>
            <text x="0" y="118">
              Otto
            </text>
          </svg>
          <div className={styles.footClose}>
            <p className={styles.footLine}>Otto reads the same from both sides.</p>
            <p>© 2026 Zevora Labs. Sample data only.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
