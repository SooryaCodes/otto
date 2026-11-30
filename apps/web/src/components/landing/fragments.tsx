import { Avatar } from "@/components/otto/avatar";
import styles from "./styles";

/**
 * Product fragments for the three sides, built from the app's own pieces at
 * true size. Sample people and numbers only; the totals add up.
 */

const board = [
  { id: "k-selvam", name: "Selvam", fine: "151.200", share: 31.1 },
  { id: "k-biswajit", name: "Biswajit", fine: "124.300", share: 25.6 },
  { id: "k-ravi", name: "Ravi", fine: "112.310", share: 23.1 },
  { id: "k-manoj", name: "Manoj", fine: "98.400", share: 20.2 },
];
const boardTones = ["var(--gold-deep)", "var(--gold)", "#c9a65a", "#e0cc9c"];

/** The jeweller's board: pure gold out, split by karigar, and the one thing that needs him. */
export function BoardFragment() {
  return (
    <div data-ui className={styles.frag}>
      <p className={styles.fragLabel}>Pure gold out with karigars</p>
      <p className={styles.fragFigure}>
        486.210<span className="unit">{" "}g</span>
      </p>
      <div className={styles.boardBar} aria-hidden>
        {board.map((k, i) => (
          <span key={k.id} style={{ flexGrow: k.share, background: boardTones[i] }} />
        ))}
      </div>
      <ul className={styles.fragRows}>
        {board.map((k, i) => (
          <li key={k.id}>
            <span aria-hidden className={styles.swatch} style={{ background: boardTones[i] }} />
            <span className={styles.fragName}>{k.name}</span>
            <span className={styles.fragValue}>
              {k.fine}
              <span className="unit">{" "}g</span>
            </span>
          </li>
        ))}
      </ul>
      <div className={styles.fragNeeds}>
        <span aria-hidden className={styles.dotWatch} />
        <span>
          <span className={styles.fragName}>Bridal necklace at risk</span>
          <span className={styles.fragNote}>Due 15 Jan · Otto AI has a re-plan</span>
        </span>
      </div>
    </div>
  );
}

const bench = [
  { id: "k-biswajit", name: "Biswajit", lang: "বাংলা" },
  { id: "k-manoj", name: "Manoj", lang: "മലയാളം" },
  { id: "k-selvam", name: "Selvam", lang: "தமிழ்" },
  { id: "k-ramesh", name: "Ramesh", lang: "हिन्दी" },
];

/** The bench tablet at the workshop scale: tap your name, then your PIN. */
export function BenchFragment() {
  return (
    <div data-ui className={styles.frag}>
      <p className={styles.fragTitle}>Who is taking it?</p>
      <p className={styles.fragNote}>Weighed by the owner just now · 35.000 g</p>
      <ul className={styles.benchTiles}>
        {bench.map((k, i) => (
          <li key={k.id} data-active={i === 0 ? "" : undefined}>
            <Avatar name={k.name} id={k.id} className="size-9 text-sm" />
            <span>
              <span className={styles.fragName}>{k.name}</span>
              <span className={styles.fragNote}>{k.lang}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className={styles.benchPin} aria-hidden>
        <span data-on="" />
        <span data-on="" />
        <span />
        <span />
      </div>
      <p className={styles.fragNote}>Biswajit, enter your PIN to say OK.</p>
    </div>
  );
}

/** The karigar's own account on his phone: what he holds, what waits for him, who can see his record. */
export function KarigarFragment() {
  return (
    <div data-ui className={styles.frag}>
      <p className={styles.fragTitle}>Biswajit</p>
      <p className={styles.fragNote}>My account · signed by both sides</p>
      <div className={styles.heldCard}>
        <p className={styles.fragLabel}>Pure gold with me</p>
        <p className={styles.fragFigure}>
          113.859<span className="unit">{" "}g</span>
        </p>
      </div>
      <ul className={styles.fragList}>
        <li>
          <span className={styles.fragName}>Waiting for you</span>
          <span className={styles.fragNote}>Check this weight · 35.000 g</span>
        </li>
        <li>
          <span className={styles.fragName}>You receive ₹21,700</span>
          <span className={styles.fragNote}>November settlement, 62.000 g at ₹350</span>
        </li>
        <li>
          <span className={styles.fragName}>Record shared with a lender</span>
          <span className={styles.fragNote}>Until 31 Mar 2027 · you can end it</span>
        </li>
      </ul>
    </div>
  );
}
