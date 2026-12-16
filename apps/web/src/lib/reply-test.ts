import heldOut from "@/data/replies-holdout.json";

/**
 * The held-out reply test (eval/results/replies-holdout.json): replies written after the word lists were set and
 * never used to change them. Shown on the landing page and on /accuracy.
 */
export const REPLY_LANGS = [
  { code: "ml", name: "മലയാളം", english: "Malayalam" },
  { code: "bn", name: "বাংলা", english: "Bengali" },
  { code: "hi", name: "हिन्दी", english: "Hindi" },
  { code: "ta", name: "தமிழ்", english: "Tamil" },
  { code: "en", name: "English", english: "English" },
] as const;

type Row = { replies: number; accuracyPercent: number; falseOk: number };

export const replyRows = REPLY_LANGS.map((l) => {
  const r = (heldOut.report as Record<string, Row>)[l.code]!;
  return { ...l, replies: r.replies, right: Math.round((r.replies * r.accuracyPercent) / 100), falseOk: r.falseOk };
});

export const replyTotal = replyRows.reduce((t, r) => ({ replies: t.replies + r.replies, right: t.right + r.right, falseOk: t.falseOk + r.falseOk }), {
  replies: 0,
  right: 0,
  falseOk: 0,
});

export const replyTestDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(
  new Date(heldOut.generatedAt),
);

const WORD = { ok: "OK", problem: "Problem", unclear: "unclear" } as const;

/** The replies it got wrong, and what it read each one as. */
export const replyMisses = heldOut.misses.map((m) => ({
  ...m,
  language: REPLY_LANGS.find((l) => l.code === m.lang)?.english ?? m.lang,
  meant: WORD[m.expected as keyof typeof WORD] ?? m.expected,
  readAs: WORD[m.got as keyof typeof WORD] ?? m.got,
}));
