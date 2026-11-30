"use client";

import { useState } from "react";
import styles from "./styles";

export interface LanguageRow {
  figure: string;
  unit?: string;
  title: string;
  note: string;
  status: string;
  tone: "good" | "watch" | "quiet";
}

export interface LanguageSheet {
  code: string;
  name: string;
  english: string;
  rows: LanguageRow[];
}

/** The same karigar account in each language. Only the words change; every number stays as it is. */
export function Languages({ sheets, initial }: { sheets: LanguageSheet[]; initial: string }) {
  const [code, setCode] = useState(initial);
  const sheet = sheets.find((s) => s.code === code) ?? sheets[0]!;

  return (
    <div className={styles.langBody}>
      <div role="tablist" aria-label="Language" className={styles.langTabs}>
        {sheets.map((s) => (
          <button
            key={s.code}
            type="button"
            role="tab"
            id={`lang-tab-${s.code}`}
            aria-selected={s.code === code}
            aria-controls="lang-panel"
            className={styles.langTab}
            onClick={() => setCode(s.code)}
            onKeyDown={(e) => {
              if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
              e.preventDefault();
              const i = sheets.findIndex((x) => x.code === code);
              const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
              const next = sheets[(i + step + sheets.length) % sheets.length]!;
              setCode(next.code);
              document.getElementById(`lang-tab-${next.code}`)?.focus();
            }}
            tabIndex={s.code === code ? 0 : -1}
          >
            <span lang={s.code} className={styles.langName}>
              {s.name}
            </span>
            <span className={styles.langEnglish}>{s.english}</span>
          </button>
        ))}
      </div>

      <ul id="lang-panel" role="tabpanel" aria-labelledby={`lang-tab-${code}`} data-ui className={styles.langRows} lang={code}>
        {sheet.rows.map((row) => (
          <li key={row.figure + row.unit} className={styles.langRow}>
            <span className={styles.langFigure} lang="en">
              {row.figure}
              {row.unit ? <span className="unit">{" "}{row.unit}</span> : null}
            </span>
            <span className={styles.langText}>
              <span className={styles.langTitle}>{row.title}</span>
              <span className={styles.langNote}>{row.note}</span>
            </span>
            <span className={styles.langStatus}>
              <span aria-hidden className={styles.langDot} data-tone={row.tone} />
              {row.status}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
