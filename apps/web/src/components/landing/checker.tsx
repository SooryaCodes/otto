"use client";

import { checkWeighing, formatWeight, type CheckResult } from "@otto/domain";
import { useState, useSyncExternalStore } from "react";
import styles from "./styles";

/** Sample readings a visitor can pick. Each pair is what the phone and the cloud model read from one scale photo. */
export const CHECKER_PRESETS = [
  { label: "Both agree", phone: "62.000", cloud: "62.000" },
  { label: "One digit misread", phone: "62.000", cloud: "62.800" },
  { label: "Two decimals", phone: "62.000", cloud: "62.00" },
  { label: "Blurred photo", phone: "62.000", cloud: "" },
  { label: "Empty scale", phone: "0.000", cloud: "0.000" },
] as const;

const noop = () => () => {};
const yes = () => true;
const no = () => false;

const REASONS: Record<string, string> = {
  wrong_decimals: "it does not show three decimals",
  no_number: "there is no number in it",
  too_many_digits: "it has too many digits",
  empty: "it is empty",
};

export interface Verdict {
  ok: boolean;
  weight?: string;
  reasons: string[];
}

/** Runs the real Checker from @otto/domain on two readings of one fresh photo. */
export function runChecker(phone: string, cloud: string): Verdict {
  const now = new Date();
  const result: CheckResult = checkWeighing(
    {
      direction: "issue",
      phoneReading: phone.trim() === "" ? null : phone,
      cloudReading: cloud.trim() === "" ? null : cloud,
      photoHash: "landing-sample-photo",
      capturedAt: now,
    },
    { now, isPhotoSeen: () => false },
  );
  const reasons = result.findings
    .filter((f) => f.severity === "block")
    .map((f) => f.message.replace(/ \((\w+)\)\./, (_, code: string) => `: ${REASONS[code] ?? code}.`));
  return result.ok && result.weightMg !== undefined ? { ok: true, weight: formatWeight(result.weightMg), reasons: [] } : { ok: false, reasons };
}

/**
 * Try the Checker. The visitor picks or types what the phone and the cloud model
 * read, and sees the verdict the real rules give. Without JavaScript the form
 * submits to the page and the server runs the same function.
 */
export function Checker({ initialPhone, initialCloud }: { initialPhone: string; initialCloud: string }) {
  const [phone, setPhone] = useState(initialPhone);
  const [cloud, setCloud] = useState(initialCloud);
  // False on the server and while hydrating, true once scripts run: the Check button is only for pages without JavaScript.
  const live = useSyncExternalStore(noop, yes, no);

  const verdict = runChecker(phone, cloud);
  const active = CHECKER_PRESETS.find((p) => p.phone === phone && p.cloud === cloud)?.label;

  return (
    <div className={styles.checker}>
      <ul className={styles.presets} aria-label="Sample readings">
        {CHECKER_PRESETS.map((p) => (
          <li key={p.label}>
            <a
              href={`/?phone=${encodeURIComponent(p.phone)}&cloud=${encodeURIComponent(p.cloud)}#checker`}
              className={styles.preset}
              aria-current={active === p.label ? "true" : undefined}
              onClick={(e) => {
                e.preventDefault();
                setPhone(p.phone);
                setCloud(p.cloud);
              }}
            >
              {p.label}
            </a>
          </li>
        ))}
      </ul>

      <form data-ui className={styles.checkerPanel} action="/#checker" method="get" onSubmit={(e) => e.preventDefault()}>
        <div className={styles.readings}>
          <label className={styles.reading}>
            <span className={styles.readingLabel}>Phone read</span>
            <span className={styles.readingField}>
              <input
                name="phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                inputMode="decimal"
                autoComplete="off"
                spellCheck={false}
                maxLength={12}
                placeholder="Nothing"
                aria-describedby="checker-verdict"
              />
              <span aria-hidden className={styles.readingUnit}>g</span>
            </span>
          </label>
          <label className={styles.reading}>
            <span className={styles.readingLabel}>Cloud read</span>
            <span className={styles.readingField}>
              <input
                name="cloud"
                value={cloud}
                onChange={(e) => setCloud(e.target.value)}
                inputMode="decimal"
                autoComplete="off"
                spellCheck={false}
                maxLength={12}
                placeholder="Nothing"
                aria-describedby="checker-verdict"
              />
              <span aria-hidden className={styles.readingUnit}>g</span>
            </span>
          </label>
        </div>

        <div id="checker-verdict" role="status" aria-live="polite" className={styles.verdict} data-ok={verdict.ok}>
          <p key={verdict.ok ? "ok" : verdict.reasons[0]} className={styles.verdictWord}>
            <span aria-hidden className={styles.verdictDot} />
            {verdict.ok ? (
              <>
                Accepted <span className={styles.verdictWeight}>{verdict.weight} g</span>
              </>
            ) : (
              "Blocked"
            )}
          </p>
          <p className={styles.verdictReason}>
            {verdict.ok ? "Both readings agree to the last digit." : verdict.reasons[0]}
          </p>
          <p className={styles.verdictNext}>
            {verdict.ok
              ? `Next: the karigar gets “Check this weight: ${verdict.weight} g” on WhatsApp, with OK and Problem.`
              : "Next: nothing reaches the karigar. The giver takes a new photo."}
          </p>
        </div>

        {live ? null : (
          <button type="submit" className={styles.checkButton}>
            Check
          </button>
        )}
      </form>
    </div>
  );
}
