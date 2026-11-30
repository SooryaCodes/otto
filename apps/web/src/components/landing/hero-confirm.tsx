"use client";

import { CircleCheck, Lock, TriangleAlert } from "lucide-react";
import { useState } from "react";
import styles from "./styles";

/**
 * The confirm message a karigar opens from WhatsApp, at true size. It works:
 * OK or Problem shows what happens next. Nothing is sent anywhere.
 */
export function HeroConfirm() {
  const [answer, setAnswer] = useState<"ok" | "problem" | null>(null);
  return (
    <div data-ui className={styles.confirmCard}>
      <p className={styles.confirmMeta}>
        <Lock aria-hidden size={12} /> Secure link from WhatsApp
      </p>
      <p className={styles.confirmTitle}>Check this weight</p>
      <div className={styles.confirmRow}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/sample-photo?reading=62.000" alt="Scale photo showing 62.000" width={400} height={300} className={styles.confirmThumb} />
        <div>
          <p className={styles.confirmNote}>Gold given to you · Bridal necklace</p>
          <p className={styles.confirmWeight}>
            62.000<span className="unit">{" "}g</span>
          </p>
        </div>
      </div>
      <div className={styles.confirmActions}>
        {answer ? (
          <div role="status" className={styles.confirmDone}>
            {answer === "ok" ? <CircleCheck aria-hidden size={20} className={styles.good} /> : <TriangleAlert aria-hidden size={20} className={styles.bad} />}
            <div>
              <p className={styles.confirmDoneText}>{answer === "ok" ? "Locked, signed by both of you." : "Problem sent. Nothing is locked."}</p>
              <button type="button" onClick={() => setAnswer(null)} className={styles.textButton}>
                Try again
              </button>
            </div>
          </div>
        ) : (
          <>
            <button type="button" onClick={() => setAnswer("ok")} className={styles.btnInk}>
              OK, this is right
            </button>
            <button type="button" onClick={() => setAnswer("problem")} className={styles.btnSoft}>
              Problem
            </button>
          </>
        )}
      </div>
    </div>
  );
}
