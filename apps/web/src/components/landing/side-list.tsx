"use client";

import { type KeyboardEvent, useRef, useState } from "react";

export interface SideRow {
  name: string;
  side: string;
  text: string;
}

/**
 * What each side gets, one capability per line. The chosen line lies on the gold and says one more
 * sentence; hover, focus, a tap or the arrow keys choose. The first line is open without script.
 */
export function SideList({ rows }: { rows: SideRow[] }) {
  const [on, setOn] = useState(0);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  function move(e: KeyboardEvent<HTMLUListElement>) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const next = (on + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length;
    setOn(next);
    buttons.current[next]?.focus();
  }

  return (
    <ul className="lp-sides" onKeyDown={move}>
      {rows.map((r, i) => (
        <li key={r.name}>
          <button
            ref={(el) => {
              buttons.current[i] = el;
            }}
            type="button"
            aria-expanded={i === on}
            onClick={() => setOn(i)}
            onFocus={() => setOn(i)}
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") setOn(i);
            }}
            className="lp-side"
          >
            <span className="lp-side-name">{r.name}</span>
            <span className="lp-side-who">{r.side}</span>
            <span className="lp-side-text">{r.text}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
