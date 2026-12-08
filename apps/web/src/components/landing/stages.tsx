import { CircleCheck, ShieldCheck } from "lucide-react";
import { Art, type ArtName } from "@/components/otto/art";

interface Stage {
  n: 1 | 2 | 3 | 4;
  name: string;
  clause: string;
  art: ArtName;
  fragment: React.ReactNode;
}

const WEIGHT = "124.300";

/** A small piece of the product at true size, as it looks at that stage. */
function Fragment({ children }: { children: React.ReactNode }) {
  return (
    <div data-ui className="w-full max-w-[400px] rounded-[20px] bg-surface p-5 text-[15px]">
      {children}
    </div>
  );
}

const stages: Stage[] = [
  {
    n: 1,
    name: "Photograph",
    clause: "First, the workshop photographs the scale. The phone reads the weight on the spot, and a cloud model reads the same photo.",
    art: "scale-rest",
    fragment: (
      <Fragment>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/sample-photo?reading=${WEIGHT}`}
          alt={`A scale showing ${WEIGHT} grams`}
          width={400}
          height={300}
          className="aspect-[4/3] w-full rounded-[14px] bg-surface-2 object-cover"
        />
        <p className="mt-3 font-medium">Given to Manoj · 22K bangles</p>
        <p className="text-sm text-ink-2">Photo taken 9:02 PM</p>
      </Fragment>
    ),
  },
  {
    n: 2,
    name: "Check",
    clause: "Then plain code puts the two readings side by side. The weight is accepted only if they agree to the last digit. No model can overrule it.",
    art: "touchstone",
    fragment: (
      <Fragment>
        <dl className="space-y-3">
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-ink-2">Phone read</dt>
            <dd className="num text-lg font-semibold">{WEIGHT}{"\u202F"}g</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-ink-2">Cloud read</dt>
            <dd className="num text-lg font-semibold">{WEIGHT}{"\u202F"}g</dd>
          </div>
        </dl>
        <p className="mt-4 flex items-center gap-2 rounded-[14px] bg-surface-2 px-4 py-3 font-medium">
          <span aria-hidden className="size-2 shrink-0 rounded-full bg-good" />
          Both agree. Accepted.
        </p>
        <p className="mt-3 text-sm text-ink-2">One digit apart, and the giver weighs again.</p>
      </Fragment>
    ),
  },
  {
    n: 3,
    name: "Confirm",
    clause: "Then the other side gets it on WhatsApp, with the photo, in his own language. He taps OK or Problem, or says it in a voice note.",
    art: "handover",
    fragment: (
      <Fragment>
        <p className="text-sm text-ink-2">WhatsApp · Sample workshop</p>
        <p lang="ml" className="mt-2 rounded-[14px] bg-surface-2 p-4 leading-relaxed">
          നിങ്ങൾക്ക് {WEIGHT} g സ്വർണം തന്നു. ലോട്ട് L-0024. ഇത് ശരിയാണോ?
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <span className="flex h-11 items-center justify-center rounded-full bg-ink font-semibold text-ground">ശരി · OK</span>
          <span className="flex h-11 items-center justify-center rounded-full bg-surface-2 font-semibold">പ്രശ്നം</span>
        </div>
        <p className="mt-3 flex items-center gap-2 text-sm text-ink-2">
          <CircleCheck aria-hidden className="size-4 text-good" /> Manoj said OK at 9:04 PM
        </p>
      </Fragment>
    ),
  },
  {
    n: 4,
    name: "Locked",
    clause: "Last, the entry joins a chain that nobody can edit alone. A correction is a new entry, and both sides sign that too.",
    art: "slips",
    fragment: (
      <Fragment>
        <p className="display num text-[34px] leading-none">
          {WEIGHT}
          <span className="unit">{"\u202F"}g</span>
        </p>
        <p className="mt-2 flex items-center gap-2 font-medium">
          <span aria-hidden className="size-2 shrink-0 rounded-full bg-good" />
          Locked, signed by both sides
        </p>
        <p className="mt-4 flex items-center gap-2 rounded-[14px] bg-surface-2 px-4 py-3 font-medium">
          <ShieldCheck aria-hidden className="size-5 text-good" /> All 15 entries verified
        </p>
      </Fragment>
    ),
  },
];

/**
 * How it works: one handover in four stops. The left field says the stage, the right shows the
 * product at that stage. Radios drive it, so it works with no script and with the arrow keys.
 */
export function Stages() {
  return (
    <div className="lp-stages grid lg:grid-cols-2">
      {stages.map((s) => (
        <input key={s.n} type="radio" name="stage" id={`stage-${s.n}`} defaultChecked={s.n === 1} className="sr-only" aria-label={s.name} />
      ))}

      {/* The heading, the four stops right under it, then what happens at the chosen stop: one group, centred in its field. */}
      <div className="lp-edge-l flex flex-col justify-center bg-gold-wash py-14 pr-[var(--lp-margin)] lg:py-20 lg:pr-12">
        <h2 id="how-title" className="lp-h2" data-reveal>
          Every handover, four steps
        </h2>
        <div role="presentation" className="mt-9 grid max-w-[560px] grid-cols-4 gap-2 sm:gap-3">
          {stages.map((s) => (
            <label key={s.n} htmlFor={`stage-${s.n}`} className="lp-stop" data-upto={[1, 2, 3, 4].filter((k) => k >= s.n).join(" ")}>
              <span className="lp-stop-bar" />
              <span className="lp-stop-name">{s.name}</span>
            </label>
          ))}
        </div>
        {/* As tall as the longest step, so the stops never jump when the words change. */}
        <div className="lp-clauses mt-8 max-w-[30ch] text-[clamp(20px,1.8vw,26px)] leading-[1.4]">
          {stages.map((s) => (
            <p key={s.n} data-stage={s.n} className="lp-clause">
              {s.clause}
            </p>
          ))}
        </div>
      </div>
      {/* The product at this stage: right on wide screens, under the stops on a phone. */}
      <div className="lp-edge-r flex min-h-[420px] items-center justify-center bg-surface-3 py-12 pl-[var(--lp-margin)] lg:min-h-[620px] lg:pl-12">
        {stages.map((s) => (
          <div key={s.n} data-stage={s.n} className="lp-stage w-full">
            <div className="flex flex-col items-center gap-6">
              <Art name={s.art} size="empty" enter={false} />
              {s.fragment}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
