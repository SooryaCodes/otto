import { createHash } from 'node:crypto';
import type { Tx } from '../db/db.module.js';
import { hallmarkTrips, huids, workshopPaperSettings } from '../db/schema.js';
import type { EventsService } from '../events/events.service.js';
import type { FileStore } from '../storage/storage.js';

/** A drawn hallmarking receipt, labelled as a sample. Every code and weight on it is a placeholder. */
function sampleReceipt(rows: { huid: string; weight: string }[]): Buffer {
  const lines = rows.map((r, i) => `<text x="32" y="${132 + i * 30}" font-size="18">${i + 1}. Bangle   ${r.weight} g   HUID ${r.huid}</text>`).join('');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 320" width="480" height="320" font-family="ui-sans-serif, system-ui, sans-serif" fill="#1C140B">
  <rect width="480" height="320" fill="#FBF8F2"/>
  <text x="32" y="48" font-size="22" font-weight="700">City Hallmarking Centre</text>
  <text x="32" y="80" font-size="15">Receipt for hallmarked articles, 22K916</text>
  ${lines}
  <text x="32" y="300" font-size="12" fill="#7A5A16">Sample receipt. Not a real document.</text>
</svg>`);
}

export const DEMO_HUIDS = [
  { huid: 'A1B2C3', weight: '14.320', mg: 14_320 },
  { huid: 'D4E5F6', weight: '14.330', mg: 14_330 },
  { huid: 'G7H8J9', weight: '14.310', mg: 14_310 },
  { huid: 'K1L2M3', weight: '14.330', mg: 14_330 },
];

/**
 * Papers for the sample workshop: the owner's sample rate, lot L3's trip to a hallmarking centre (times and grams)
 * and the four HUIDs from its receipt. Written through the same event chain as real data.
 */
export async function seedPaperSamples(tx: Tx, events: EventsService, files: FileStore, workshopId: string, ownerId: string, today: string) {
  await tx.insert(workshopPaperSettings).values({ workshopId, pinCode: '680001', goldRatePaisePerGram: 1_125_000, goldRatePurityPpt: 916, silverRatePaisePerGram: 15_000, silverRatePurityPpt: 999, rateDate: today });
  await events.append(tx, workshopId, {
    type: 'workshop.paper_settings_updated',
    data: { before: null, after: { pinCode: '680001', gold: 1_125_000, goldPurityPpt: 916, silver: 15_000, silverPurityPpt: 999, date: today }, by: ownerId, sample: true },
  });

  // L3's pieces went to a centre of their own, so the Planner's sample turnaround (four trips at the
  // Sample Hallmarking Centre) stays as it is. One trip record carries the times and the grams.
  const lotId = 'lot_demo_3';
  const tripId = 'hmt_demo_papers';
  const centre = 'City Hallmarking Centre';
  const receipt = sampleReceipt(DEMO_HUIDS);
  const receiptKey = `${workshopId}/huid-receipts/hui_demo_receipt.svg`;
  await files.put(receiptKey, receipt, 'image/svg+xml', { replace: true });
  const sha256 = createHash('sha256').update(receipt).digest('hex');
  const sentAt = new Date(Date.now() - 3 * 3_600_000);
  const receivedAt = new Date(Date.now() - 3_600_000);
  await tx.insert(hallmarkTrips).values({ id: tripId, workshopId, lotId, centre, pieces: 4, sentAt, receivedAt, receiptPhotoKey: receiptKey, receiptPhotoHash: sha256, createdBy: ownerId, metal: 'gold', purityPpt: 916, sentMg: 57_300, backMg: 57_290, challanNumber: 'SGW/DC/HM/0001' });
  await events.append(tx, workshopId, { type: 'hallmark.sent', lotId, data: { tripId, centre, pieces: 4, sentAt: sentAt.toISOString(), receiptPhotoSha256: null, weight: '57.300', metal: 'gold', purityPpt: 916, challanNumber: 'SGW/DC/HM/0001', ewayLevel: 'below', by: ownerId } });
  await events.append(tx, workshopId, { type: 'hallmark.received', lotId, data: { tripId, centre, receivedAt: receivedAt.toISOString(), turnaroundMinutes: 120, receiptPhotoSha256: sha256, back: '57.290', kept: '0.010', by: ownerId } });

  const rows = DEMO_HUIDS.map((h, i) => ({
    id: `hui_demo_${i + 1}`,
    workshopId,
    lotId,
    tripId,
    huid: h.huid,
    metal: 'gold' as const,
    purityPpt: 916,
    article: 'Plain bangle',
    weightMg: h.mg,
    centre,
    receiptPhotoKey: receiptKey,
    receiptPhotoSha256: sha256,
    createdBy: ownerId,
  }));
  await tx.insert(huids).values(rows);
  await events.append(tx, workshopId, {
    type: 'huid.added',
    lotId,
    data: { huids: rows.map((r, i) => ({ id: r.id, huid: r.huid, article: r.article, metal: 'gold', purityPpt: 916, weight: DEMO_HUIDS[i]!.weight })), centre, tripId, receiptSha256: sha256, by: ownerId },
  });
}
