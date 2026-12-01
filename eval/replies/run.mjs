#!/usr/bin/env node
/**
 * Reply intent accuracy. Runs classifyReply (and classifyMessage for complaints and STOP) from
 * @otto/domain over the labelled replies in labels.json and reports, per language:
 * accuracy on OK, Problem and unclear rows, the share sent to "unclear", and false OKs, which must be 0
 * (a reply that is not an OK must never be read as one).
 *
 * Usage: pnpm -F @otto/eval replies          (the labelled set)
 *        pnpm -F @otto/eval replies:holdout  (the held-out set, never used to change the word lists)
 * Run `pnpm -F @otto/domain build` first. Writes eval/results/replies.json or replies-holdout.json.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyMessage, classifyReply } from '@otto/domain';

const here = dirname(fileURLToPath(import.meta.url));
const set = process.argv[2] === 'holdout' ? 'labels-holdout.json' : 'labels.json';
const { rows } = JSON.parse(await readFile(join(here, set), 'utf8'));
console.log(`Set: ${set}`);

const langs = ['en', 'ml', 'hi', 'bn', 'ta'];
const report = {};
const misses = [];
for (const lang of langs) {
  const mine = rows.filter((r) => r.lang === lang);
  const replies = mine.filter((r) => ['ok', 'problem', 'unclear'].includes(r.expected));
  const others = mine.filter((r) => !['ok', 'problem', 'unclear'].includes(r.expected));
  let right = 0;
  let unclear = 0;
  let falseOk = 0;
  const bySource = { typed: { n: 0, right: 0 }, transcribed: { n: 0, right: 0 } };
  for (const r of replies) {
    const got = classifyReply(r.text);
    const ok = got === r.expected;
    if (ok) right += 1;
    else misses.push({ lang, text: r.text, expected: r.expected, got });
    if (got === 'unclear') unclear += 1;
    if (got === 'ok' && r.expected !== 'ok') falseOk += 1;
    bySource[r.source].n += 1;
    if (ok) bySource[r.source].right += 1;
  }
  let otherRight = 0;
  for (const r of others) {
    const got = classifyMessage(r.text);
    if (got === r.expected) otherRight += 1;
    else misses.push({ lang, text: r.text, expected: r.expected, got });
  }
  const pct = (a, b) => (b ? Math.round((a * 1000) / b) / 10 : null);
  report[lang] = {
    replies: replies.length,
    accuracyPercent: pct(right, replies.length),
    unclearSharePercent: pct(unclear, replies.length),
    falseOk,
    typedAccuracyPercent: pct(bySource.typed.right, bySource.typed.n),
    transcribedAccuracyPercent: pct(bySource.transcribed.right, bySource.transcribed.n),
    complaintAndStop: `${otherRight}/${others.length}`,
  };
}

console.log('lang  n   accuracy  unclear  falseOK  typed   spoken  complaint+stop');
for (const lang of langs) {
  const r = report[lang];
  console.log(
    `${lang.padEnd(4)}  ${String(r.replies).padEnd(3)} ${String(r.accuracyPercent).padStart(6)}%  ${String(r.unclearSharePercent).padStart(5)}%  ${String(r.falseOk).padStart(7)}  ${String(r.typedAccuracyPercent).padStart(5)}%  ${String(r.transcribedAccuracyPercent).padStart(5)}%  ${r.complaintAndStop}`,
  );
}
if (misses.length) {
  console.log('\nMisses:');
  for (const m of misses) console.log(`  ${m.lang}  "${m.text}"  expected ${m.expected}, got ${m.got}`);
}

await mkdir(join(here, '..', 'results'), { recursive: true });
const out = set === 'labels.json' ? 'replies.json' : 'replies-holdout.json';
await writeFile(join(here, '..', 'results', out), `${JSON.stringify({ generatedAt: new Date().toISOString(), set, rows: rows.length, report, misses }, null, 2)}\n`);
const falseOks = langs.reduce((s, l) => s + report[l].falseOk, 0);
if (falseOks > 0) {
  console.error(`\n${falseOks} replies that are not an OK were read as OK. This must be 0.`);
  process.exitCode = 1;
}
