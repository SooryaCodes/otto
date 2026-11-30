import summary from "@/data/accuracy.json";
import { isFakeApi, type AccuracyReport, type AccuracyRow } from "@/lib/api";

/**
 * Scale-reading accuracy is not an API endpoint: it comes from the eval
 * harness summary committed to src/data/accuracy.json. In fixtures mode,
 * when no real run is published, sample rows stand in and are labelled.
 */
const SAMPLE_ROWS: AccuracyRow[] = [
  { source: "Workshop scale, daylight", photos: 120, phoneRight: 114, cloudRight: 118, bothAgree: 113, wrongAccepted: 0 },
  { source: "Workshop scale, tube light", photos: 80, phoneRight: 71, cloudRight: 77, bothAgree: 70, wrongAccepted: 0 },
  { source: "Counter scale, glare", photos: 60, phoneRight: 47, cloudRight: 55, bothAgree: 45, wrongAccepted: 0 },
  { source: "Phone held at an angle", photos: 40, phoneRight: 29, cloudRight: 34, bothAgree: 27, wrongAccepted: 0 },
];

export function accuracyReport(): AccuracyReport {
  const rows = (summary.rows ?? []) as AccuracyRow[];
  if (rows.length > 0) return { runAt: summary.runAt, rows, sample: false };
  if (isFakeApi()) return { runAt: null, rows: SAMPLE_ROWS, sample: true };
  return { runAt: null, rows: [], sample: false };
}
