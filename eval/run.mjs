#!/usr/bin/env node
/**
 * Scale-reading accuracy. Reads eval/data/labels.csv, sends each photo to the API's cloud
 * reader, and scores it against the true weight, with the phone's reading if the CSV has one.
 * Photos stay in eval/data (ignored by git); only the summary is written to eval/results.
 *
 * labels.csv columns: file,true_weight,decimals,source,licence,phone_reading
 *   file         path relative to eval/data
 *   true_weight  the weight shown, e.g. 62.000
 *   decimals     2 or 3
 *   source       public:<dataset> | own | workshop
 *   phone_reading optional, from the Android app's eval export
 *
 * Usage: OTTO_API=http://localhost:4000/v1 OTTO_TOKEN=<owner token> node eval/run.mjs
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWeighing, parseScaleText } from '@otto/domain';

const here = dirname(fileURLToPath(import.meta.url));
const api = process.env.OTTO_API ?? 'http://localhost:4000/v1';
const token = process.env.OTTO_TOKEN;
if (!token) throw new Error('Set OTTO_TOKEN (POST /v1/demo/session gives one)');

const csv = await readFile(join(here, 'data', 'labels.csv'), 'utf8');
const [header, ...lines] = csv.trim().split(/\r?\n/);
const cols = header.split(',');
const rows = lines.map((l) => Object.fromEntries(l.split(',').map((v, i) => [cols[i], v.trim()])));

const bySource = new Map();
const tally = (source) => bySource.get(source) ?? bySource.set(source, { photos: 0, cloudRight: 0, phoneRight: 0, withPhone: 0, bothAgree: 0, wrongAccepted: 0, blocked: 0 }).get(source);

for (const r of rows) {
  const t = tally(r.source);
  const scale = { decimals: Number(r.decimals) === 2 ? 2 : 3, capacityMg: 6_000_000 };
  const truth = parseScaleText(r.true_weight, scale);
  if (!truth.ok) throw new Error(`Bad true_weight for ${r.file}`);
  const photo = await readFile(join(here, 'data', r.file));
  const form = new FormData();
  form.append('photo', new Blob([photo], { type: r.file.endsWith('.png') ? 'image/png' : 'image/jpeg' }), r.file);
  const res = await fetch(`${api}/eval/read`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  const cloud = await res.json();
  if (cloud.simulated) throw new Error('The API is using the simulated reader. Set VISION_DRIVER=openai.');
  const cloudParsed = parseScaleText(cloud.text, scale);
  t.photos += 1;
  if (cloudParsed.ok && cloudParsed.mg === truth.mg) t.cloudRight += 1;
  if (r.phone_reading) {
    t.withPhone += 1;
    const phoneParsed = parseScaleText(r.phone_reading, scale);
    if (phoneParsed.ok && phoneParsed.mg === truth.mg) t.phoneRight += 1;
    const check = checkWeighing(
      { direction: 'issue', phoneReading: r.phone_reading, cloudReading: cloud.text, photoHash: r.file, capturedAt: new Date() },
      { now: new Date(), scale, isPhotoSeen: () => false },
    );
    if (check.ok) {
      t.bothAgree += 1;
      if (check.weightMg !== truth.mg) t.wrongAccepted += 1;
    } else t.blocked += 1;
  }
  process.stdout.write('.');
}

const sources = Object.fromEntries(bySource);
const summary = { ranAt: new Date().toISOString(), model: process.env.OTTO_MODEL_NOTE ?? null, sources };
await mkdir(join(here, 'results'), { recursive: true });
await writeFile(join(here, 'results', 'latest.json'), JSON.stringify(summary, null, 2) + '\n');
console.log('\n' + JSON.stringify(summary, null, 2));
