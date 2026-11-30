"use client";

import { CircleCheck } from "lucide-react";
import { useState } from "react";
import styles from "./styles";

/** One Otto AI draft waiting for the owner, at true size. Approve, Edit and Reject work; nothing is sent. */
export function ApprovalCard() {
  const [state, setState] = useState<"open" | "approved" | "rejected" | "edit">("open");
  const [why, setWhy] = useState(false);

  return (
    <div data-ui className={styles.approval}>
      <p className={styles.approvalMeta}>
        <span aria-hidden className={styles.dotGold} /> Otto AI draft · needs you
      </p>
      <p className={styles.approvalTitle}>Give the pendant to Shafeeq</p>
      <p className={styles.approvalEffect}>Saves the 2 Feb wedding. Biswajit and Shafeeq both said OK.</p>

      <dl className={styles.approvalLines}>
        <div>
          <dt>Challan drafted</dt>
          <dd>
            4.000<span className="unit">{" "}g</span> to Shafeeq
          </dd>
        </div>
        <div>
          <dt>Biswajit now due</dt>
          <dd>15 Jan, necklace only</dd>
        </div>
      </dl>

      {why ? (
        <p className={styles.approvalWhy}>
          On 3 Jan Biswajit said the pendant is not started. The fitting is on 22 Jan and hallmarking takes three days, so one pair of hands is not enough.
        </p>
      ) : null}

      {state === "open" || state === "edit" ? (
        <>
          {state === "edit" ? <p className={styles.approvalWhy}>In the app you change the plan here, and Otto AI asks both karigars again before it comes back to you.</p> : null}
          <div className={styles.approvalActions}>
            <button type="button" className={styles.btnInk} onClick={() => setState("approved")}>
              Approve
            </button>
            <button type="button" className={styles.btnSoft} onClick={() => setState("edit")}>
              Edit
            </button>
            <button type="button" className={styles.btnSoft} onClick={() => setState("rejected")}>
              Reject
            </button>
          </div>
          <button type="button" className={styles.textButton} aria-expanded={why} onClick={() => setWhy((w) => !w)}>
            {why ? "Hide why" : "Why?"}
          </button>
        </>
      ) : (
        <div role="status" className={styles.confirmDone}>
          <CircleCheck aria-hidden size={20} className={state === "approved" ? styles.good : styles.quiet} />
          <div>
            <p className={styles.confirmDoneText}>
              {state === "approved" ? "Approved by you. Shafeeq gets the challan to confirm." : "Rejected. Nothing is sent. Otto AI will draft another plan."}
            </p>
            <button type="button" className={styles.textButton} onClick={() => setState("open")}>
              Try again
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
