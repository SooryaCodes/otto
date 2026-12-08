export interface LanguageSheet {
  code: string;
  /** The language named in its own script, for the spine. */
  name: string;
  english: string;
  title: string;
  given: string;
  ok: string;
  problem: string;
  locked: string;
  goldWithMe: string;
}

/** Five tints of the one gold, light to deep, one per sheet. */
const TONES = ["#f6eedc", "#f1e5cb", "#ecdcb9", "#e7d3a8", "#e2ca97"];

/**
 * The same weighing in five languages. One sheet is open; the others fold into spines that show
 * the language's name in its own script. Radios drive it: no script needed, arrow keys work.
 */
export function Languages({ sheets, weight, held, initial }: { sheets: LanguageSheet[]; weight: string; held: string; initial: string }) {
  return (
    <div className="lp-langs" role="radiogroup" aria-label="Languages">
      {sheets.map((s, i) => (
        <div key={s.code} lang={s.code} className="lp-lang" style={{ "--lp-tone": TONES[i % TONES.length] } as React.CSSProperties}>
          <label className="lp-lang-spine">
            <input
              type="radio"
              name="lang-sheet"
              value={s.code}
              defaultChecked={s.code === initial}
              className="sr-only"
              aria-label={`${s.name}, ${s.english}`}
            />
            <span>{s.name}</span>
          </label>
          <div className="lp-lang-sheet" data-ui>
            <div className="grid h-full gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
              <div>
                <p className="text-sm text-ink-2" lang="en">
                  {s.english}
                </p>
                <p className="display mt-3 text-[28px] leading-snug sm:text-[34px]">{s.title}</p>
                <p className="mt-6 text-ink-2">{s.given}</p>
                <p className="display num mt-1 text-[48px] leading-none tracking-[-0.02em] sm:text-[60px]">
                  {weight}
                  <span className="unit"> g</span>
                </p>
                <div className="mt-6 grid max-w-sm gap-2 min-[440px]:grid-cols-2">
                  <span className="flex min-h-12 items-center justify-center rounded-full bg-ink px-3 text-center font-semibold text-ground">{s.ok}</span>
                  <span className="flex min-h-12 items-center justify-center rounded-full bg-surface/70 px-3 text-center font-semibold">{s.problem}</span>
                </div>
              </div>
              {/* After his OK: the same weight, locked, and what he now holds. */}
              <div className="self-end rounded-[16px] bg-surface/70 p-5">
                <p className="flex items-center gap-2 font-semibold">
                  <span aria-hidden className="size-2 shrink-0 rounded-full bg-good" />
                  {s.locked}
                </p>
                <p className="mt-4 text-[15px] text-ink-2">{s.goldWithMe}</p>
                <p className="display num mt-1 text-[32px] leading-none">
                  {held}
                  <span className="unit"> g</span>
                </p>
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
