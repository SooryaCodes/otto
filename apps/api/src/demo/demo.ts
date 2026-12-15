import { createHash } from 'node:crypto';
import { Body, Controller, Get, HttpStatus, Inject, Injectable, Logger, Module, Post } from '@nestjs/common';
import { type CheckFinding, addDays, checkWeighing, daysBetween, formatCarats, formatTouch, formatWeight, planBack, tripMinutes } from '@otto/domain';
import argon2 from 'argon2';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { AuthModule, AuthService, Public } from '../auth/auth.js';
import { ENV, type Env } from '../config/env.js';
import { AppError } from '../common/errors.js';
import { newId } from '../common/ids.js';
import { ConfirmationsService } from '../confirmations/confirmations.service.js';
import { DB, type Db, type Tx } from '../db/db.module.js';
import * as s from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { todayIst } from '../lots/lots.js';
import { FILE_STORE, type FileStore } from '../storage/storage.js';
import { LinksService } from '../links/links.js';
import { WeighingsModule } from '../weighings/weighings.js';
import { MoneyModule, MoneyService } from '../money/money.js';
import { NumberChangeService } from '../parties/number-change.js';
import { PartiesModule } from '../parties/parties.js';
import { draftTouchAlert } from '../touch/touch-views.js';
import { sampleGuardianLink, seedTrust, wipeTrust } from './demo-trust.js';
import { seedPaperSamples } from '../papers/demo-papers.js';

export const DEMO_WORKSHOP_ID = 'ws_demo';

/** A drawn scale display showing the sample reading, labelled as a sample. Stands in for photos in the sample workshop. */
function samplePhoto(reading: string): Buffer {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">
  <rect width="400" height="300" fill="#EFEAE2"/>
  <ellipse cx="200" cy="168" rx="150" ry="110" fill="#2A2018"/>
  <ellipse cx="200" cy="112" rx="96" ry="40" fill="#8C8172"/>
  <ellipse cx="200" cy="106" rx="84" ry="32" fill="#B7AD9C"/>
  <rect x="104" y="170" width="192" height="64" rx="10" fill="#1C140B"/>
  <rect x="114" y="178" width="172" height="48" rx="6" fill="#E9E1C8"/>
  <text x="200" y="214" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="34" font-weight="700" fill="#1C140B">${reading}</text>
  <text x="276" y="192" text-anchor="end" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11" fill="#1C140B">g</text>
  <text x="16" y="286" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" fill="#7A5A16">Sample photo</text>
</svg>`);
}

/** A drawn hallmarking centre receipt, labelled as a sample. */
function sampleReceipt(centre: string, pieces: number, sentAt: Date): Buffer {
  const day = new Date(sentAt.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400" width="300" height="400">
  <rect width="300" height="400" fill="#EFEAE2"/>
  <rect x="30" y="24" width="240" height="352" rx="6" fill="#FFFFFF"/>
  <text x="150" y="64" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" font-weight="700" fill="#1C140B">${centre}</text>
  <text x="150" y="84" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11" fill="#5F574D">Receipt for articles</text>
  <text x="50" y="128" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" fill="#1C140B">Date: ${day}</text>
  <text x="50" y="152" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" fill="#1C140B">Articles: ${pieces}</text>
  <rect x="50" y="176" width="200" height="8" rx="4" fill="#E6DFD3"/>
  <rect x="50" y="196" width="160" height="8" rx="4" fill="#E6DFD3"/>
  <rect x="50" y="216" width="180" height="8" rx="4" fill="#E6DFD3"/>
  <text x="50" y="356" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" fill="#7A5A16">Sample receipt</text>
</svg>`);
}

/** A drawn testing slip, labelled as a sample. */
function sampleSlip(touch: string): Buffer {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400" width="300" height="400">
  <rect width="300" height="400" fill="#FFFFFF"/>
  <text x="150" y="60" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="18" font-weight="700" fill="#1C140B">Testing slip</text>
  <text x="30" y="130" font-family="ui-sans-serif, system-ui, sans-serif" font-size="16" fill="#5F574D">Gold (Au)</text>
  <text x="270" y="130" text-anchor="end" font-family="ui-sans-serif, system-ui, sans-serif" font-size="26" font-weight="700" fill="#1C140B">${touch}</text>
  <text x="30" y="180" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" fill="#5F574D">Method: XRF, surface</text>
  <text x="16" y="386" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" fill="#7A5A16">Sample slip</text>
</svg>`);
}

/**
 * The sample workshop. Every name and number is a placeholder. Built through the same
 * event chain as real data, so the replay and verify pages work on it.
 */
@Injectable()
export class DemoService {
  private readonly log = new Logger('Demo');

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    @Inject(FILE_STORE) private readonly files: FileStore,
    private readonly events: EventsService,
    private readonly links: LinksService,
  ) {}

  async reset() {
    await this.db.transaction(async (tx) => {
      await this.wipe(tx);
      await this.seed(tx);
    });
    this.log.log('sample workshop reset');
    return { workshopId: DEMO_WORKSHOP_ID };
  }

  private async wipe(tx: Tx) {
    const w = DEMO_WORKSHOP_ID;
    const weighingIds = (await tx.select({ id: s.weighings.id }).from(s.weighings).where(eq(s.weighings.workshopId, w))).map((r) => r.id);
    if (weighingIds.length) {
      await tx.delete(s.confirmations).where(inArray(s.confirmations.weighingId, weighingIds));
      await tx.delete(s.disputes).where(inArray(s.disputes.weighingId, weighingIds));
    }
    const moneyIds = (await tx.select({ id: s.moneyEntries.id }).from(s.moneyEntries).where(eq(s.moneyEntries.workshopId, w))).map((r) => r.id);
    if (moneyIds.length) await tx.delete(s.confirmations).where(inArray(s.confirmations.moneyEntryId, moneyIds));
    await tx.delete(s.moneyEntries).where(eq(s.moneyEntries.workshopId, w));
    await tx.delete(s.numberChanges).where(eq(s.numberChanges.workshopId, w));
    await tx.delete(s.weighings).where(eq(s.weighings.workshopId, w));
    await tx.delete(s.events).where(eq(s.events.workshopId, w));
    await tx.delete(s.agentActions).where(eq(s.agentActions.workshopId, w));
    await tx.delete(s.documents).where(eq(s.documents.workshopId, w));
    await tx.delete(s.messages).where(eq(s.messages.workshopId, w));
    await tx.delete(s.payments).where(eq(s.payments.workshopId, w));
    await tx.delete(s.settlements).where(eq(s.settlements.workshopId, w));
    await wipeTrust(tx, w);
    const partyIds = (await tx.select({ id: s.parties.id }).from(s.parties).where(eq(s.parties.workshopId, w))).map((r) => r.id);
    if (partyIds.length) await tx.delete(s.consents).where(inArray(s.consents.partyId, partyIds));
    await tx.delete(s.awayPeriods).where(eq(s.awayPeriods.workshopId, w));
    await tx.delete(s.hallmarkTrips).where(eq(s.hallmarkTrips.workshopId, w));
    await tx.delete(s.lots).where(eq(s.lots.workshopId, w));
    const orderIds = (await tx.select({ id: s.orders.id }).from(s.orders).where(eq(s.orders.workshopId, w))).map((r) => r.id);
    if (orderIds.length) await tx.delete(s.orderLines).where(inArray(s.orderLines.orderId, orderIds));
    await tx.delete(s.orders).where(eq(s.orders.workshopId, w));
    await tx.delete(s.parties).where(eq(s.parties.workshopId, w));
    await tx.delete(s.users).where(eq(s.users.workshopId, w));
    await tx.delete(s.workshops).where(eq(s.workshops.id, w));
  }

  private async seed(tx: Tx) {
    const w = DEMO_WORKSHOP_ID;
    const today = todayIst();
    await tx.insert(s.workshops).values({ id: w, name: 'Sample Gold Works', gstin: '32AAAAA0000A1Z5', pan: 'AAAAA0000A', address: 'Thrissur, Kerala', stateCode: '32', invoicePrefix: 'SGW', isDemo: true });
    const ownerId = 'usr_demo_owner';
    await tx.insert(s.users).values({ id: ownerId, workshopId: w, name: 'Owner', phone: this.env.SEED_OWNER_PHONE, passwordHash: await argon2.hash(this.env.SEED_OWNER_PASSWORD), role: 'owner', language: 'en' });

    const pin = await argon2.hash('1234');
    const people = [
      { id: 'pty_demo_ravi', name: 'Ravi', type: 'karigar' as const, language: 'ml' as const, whatsapp: '+911000000001', wastageBp: 50, labourPaisePerGram: 35_000, wastageByTypeBp: { stone_set: 150 } },
      { id: 'pty_demo_biswajit', name: 'Biswajit', type: 'karigar' as const, language: 'bn' as const, whatsapp: '+911000000002', wastageBp: 450, labourPaisePerGram: 25_000, wastageIsWage: true },
      { id: 'pty_demo_manoj', name: 'Manoj', type: 'karigar' as const, language: 'ml' as const, whatsapp: '+911000000003', wastageBp: 250, labourPaisePerGram: 20_000 },
      { id: 'pty_demo_shafeeq', name: 'Shafeeq', type: 'specialist' as const, language: 'ml' as const, whatsapp: '+911000000004', wastageBp: 100, labourPaisePerGram: 45_000 },
      { id: 'pty_demo_selvam', name: 'Selvam', type: 'karigar' as const, language: 'ta' as const, whatsapp: '+911000000006', wastageBp: 200, labourPaisePerGram: 30_000, silverLabourPaisePerGram: 1_500, wastageByTypeBp: { kundan: 300 } },
      { id: 'pty_demo_ruby', name: 'Ruby Jewellers', type: 'shop' as const, language: 'en' as const, whatsapp: '+911000000005', wastageBp: 0, labourPaisePerGram: 35_000 },
    ];
    await tx.insert(s.parties).values(people.map((p) => ({ ...p, workshopId: w, benchPinHash: p.type === 'shop' ? null : pin })));

    const occasion = addDays(today, 40);
    const orderId = 'ord_demo_bridal';
    await tx.insert(s.orders).values({ id: orderId, workshopId: w, shopId: 'pty_demo_ruby', ref: 'RJ-2291', occasionDate: occasion });
    await tx.insert(s.orderLines).values({ id: 'oln_demo_1', orderId, item: 'Bridal necklace', qty: 1, unit: 'piece' });
    await this.events.append(tx, w, { type: 'order.created', data: { orderId, shopId: 'pty_demo_ruby', ref: 'RJ-2291', occasionDate: occasion, by: ownerId } });

    interface DemoLot {
      id: string;
      ref: string;
      karigarId: string;
      item: string;
      orderId: string | null;
      occasionDate: string | null;
      dueDate: string;
      itemType?: 'plain' | 'stone_set' | 'kundan' | 'enamel';
      metal?: 'gold' | 'silver';
      purityPpt?: number;
      touchBp?: number;
    }
    const lotsToMake: DemoLot[] = [
      { id: 'lot_demo_1', ref: 'L1', karigarId: 'pty_demo_biswajit', item: 'Bridal necklace', orderId, occasionDate: occasion, dueDate: planBack(occasion).dueFromKarigar },
      { id: 'lot_demo_2', ref: 'L2', karigarId: 'pty_demo_ravi', item: 'Stone-set bangles', orderId: null, occasionDate: null, dueDate: addDays(today, 2), itemType: 'stone_set' as const },
      // Closed today, on its due date: the lender view's on-time figure reads 100%, not 0%.
      { id: 'lot_demo_3', ref: 'L3', karigarId: 'pty_demo_manoj', item: 'Plain bangles', orderId: null, occasionDate: null, dueDate: today },
      { id: 'lot_demo_4', ref: 'L4', karigarId: 'pty_demo_shafeeq', item: 'Pendant stone setting', orderId, occasionDate: occasion, dueDate: addDays(today, 9) },
      // Touch on every weighing, stones, and a silver lot kept apart from gold.
      { id: 'lot_demo_5', ref: 'L5', karigarId: 'pty_demo_selvam', item: 'Kundan necklace', orderId: null, occasionDate: null, dueDate: addDays(today, 6), itemType: 'kundan' as const },
      { id: 'lot_demo_6', ref: 'L6', karigarId: 'pty_demo_selvam', item: 'Plain chain', orderId: null, occasionDate: null, dueDate: addDays(today, 4), touchBp: 9170 },
      { id: 'lot_demo_7', ref: 'L7', karigarId: 'pty_demo_selvam', item: 'Silver anklets', orderId: null, occasionDate: null, dueDate: addDays(today, 12), metal: 'silver' as const, purityPpt: 925 },
    ];
    for (const l of lotsToMake) {
      const k = people.find((p) => p.id === l.karigarId)!;
      const { itemType = 'plain', metal = 'gold', purityPpt = 916, touchBp = purityPpt * 10, ...row } = l;
      const byType: Partial<Record<string, number>> = ('wastageByTypeBp' in k ? k.wastageByTypeBp : undefined) ?? {};
      const silverRate = 'silverLabourPaisePerGram' in k ? k.silverLabourPaisePerGram : null;
      const terms = { wastageBp: byType[itemType] ?? k.wastageBp, labourPaisePerGram: k.labourPaisePerGram, creditTouchBp: null, silverLabourPaisePerGram: metal === 'silver' ? silverRate : null };
      await tx.insert(s.lots).values({ ...row, ...terms, workDays: Math.max(0, daysBetween(today, l.dueDate)), workshopId: w, metal, purityPpt, itemType, touchBp });
      await this.events.append(tx, w, { type: 'lot.opened', lotId: l.id, data: { ref: l.ref, karigarId: l.karigarId, item: l.item, metal, purityPpt, itemType, touch: formatTouch(touchBp), dueDate: l.dueDate, terms, by: ownerId } });
    }

    type More = { touchBp?: number; stoneCount?: number; stoneMg?: number; slip?: boolean; findings?: CheckFinding[] };
    const weigh = async (lotId: string, partyId: string, direction: 'issue' | 'return', kind: 'piece' | 'scrap' | 'metal', mg: number, status: 'locked' | 'pending', n: number, more: More = {}) => {
      const id = `wgh_demo_${n}`;
      const text = formatWeight(mg);
      const photoKey = `${w}/photos/${id}.svg`;
      await this.files.put(photoKey, samplePhoto(text), 'image/svg+xml', { replace: true });
      const photoHash = createHash('sha256').update(`${id}`).digest('hex');
      let slipKey: string | null = null;
      let slipHash: string | null = null;
      if (more.slip && more.touchBp != null) {
        slipKey = `${w}/slips/${id}.svg`;
        const slip = sampleSlip(formatTouch(more.touchBp));
        slipHash = createHash('sha256').update(slip).digest('hex');
        await this.files.put(slipKey, slip, 'image/svg+xml', { replace: true });
      }
      const findings = more.findings ?? [];
      await tx.insert(s.weighings).values({
        id,
        workshopId: w,
        lotId,
        clientId: `demo-${n}`,
        direction,
        kind,
        weightMg: mg,
        phoneReading: text,
        cloudReading: text,
        photoKey,
        photoHash,
        capturedAt: new Date(),
        status,
        findings,
        createdBy: ownerId,
        lockedAt: status === 'locked' ? new Date() : null,
        touchBp: more.touchBp ?? null,
        slipKey,
        slipHash,
        stoneCount: more.stoneCount ?? null,
        stoneMg: more.stoneMg ?? null,
      });
      await tx.insert(s.confirmations).values({ id: newId('cnf'), weighingId: id, userId: ownerId, side: 'giver', via: 'app', decision: 'ok' });
      const stones = more.stoneMg == null ? null : { count: more.stoneCount ?? null, weight: formatWeight(more.stoneMg), carats: formatCarats(more.stoneMg) };
      await this.events.append(tx, w, {
        type: 'weighing.captured',
        lotId,
        data: { weighingId: id, direction, kind, weight: text, phoneReading: text, cloudReading: text, cloudModel: 'simulated', cloudSimulated: true, photoHash, findings: findings.map((f) => f.code), touch: more.touchBp == null ? null : formatTouch(more.touchBp), slipHash, stones, by: ownerId },
      });
      if (status === 'locked') {
        await tx.insert(s.confirmations).values({ id: newId('cnf'), weighingId: id, partyId, side: 'receiver', via: 'demo', decision: 'ok' });
        await this.events.append(tx, w, { type: 'weighing.locked', lotId, data: { weighingId: id, weight: text, via: 'demo', partyId } });
      }
    };
    await weigh('lot_demo_1', 'pty_demo_biswajit', 'issue', 'piece', 62_000, 'locked', 1);
    // Stone-set bangles: 24 stones, 7.50 ct, handed over with the gold.
    await weigh('lot_demo_2', 'pty_demo_ravi', 'issue', 'piece', 50_120, 'locked', 2, { stoneCount: 24, stoneMg: 1_500 });
    await weigh('lot_demo_3', 'pty_demo_manoj', 'issue', 'piece', 59_082, 'locked', 3);
    await weigh('lot_demo_3', 'pty_demo_manoj', 'return', 'piece', 57_300, 'locked', 4);
    await weigh('lot_demo_3', 'pty_demo_manoj', 'return', 'scrap', 1_420, 'locked', 5);
    await weigh('lot_demo_4', 'pty_demo_shafeeq', 'issue', 'piece', 4_000, 'pending', 6);
    // Kundan necklace: 36 stones, 30.00 ct, given with 40 g of gold; back at 45.400 g gross, 39.400 g net.
    await weigh('lot_demo_5', 'pty_demo_selvam', 'issue', 'metal', 40_000, 'locked', 7, { touchBp: 9160, stoneCount: 36, stoneMg: 6_000, slip: true });
    await weigh('lot_demo_5', 'pty_demo_selvam', 'return', 'piece', 45_400, 'locked', 8, { touchBp: 9160, stoneCount: 36, stoneMg: 6_000, slip: true });
    // Plain chain given at 91.70, back tested at 91.20: below the 0.40 tolerance, so flagged.
    await weigh('lot_demo_6', 'pty_demo_selvam', 'issue', 'metal', 30_000, 'locked', 9, { touchBp: 9170, slip: true });
    const flagged = checkWeighing(
      { direction: 'return', phoneReading: '29.700', cloudReading: '29.700', photoHash: 'demo', capturedAt: new Date() },
      { now: new Date(), isPhotoSeen: () => false, touch: { issueBp: 9170, returnBp: 9120, toleranceBp: 40 } },
    ).findings;
    await weigh('lot_demo_6', 'pty_demo_selvam', 'return', 'piece', 29_700, 'pending', 10, { touchBp: 9120, slip: true, findings: flagged });
    await draftTouchAlert(tx, this.events, w, {
      weighingId: 'wgh_demo_10',
      lotId: 'lot_demo_6',
      lotRef: 'L6',
      partyId: 'pty_demo_selvam',
      partyName: 'Selvam',
      finding: flagged[0]!,
      issued: '91.70',
      returned: '91.20',
      tolerance: '0.40',
    });
    // Silver is its own account: 250 g of 92.50 silver never adds into gold.
    await weigh('lot_demo_7', 'pty_demo_selvam', 'issue', 'metal', 250_000, 'locked', 11, { touchBp: 9250 });
    await tx.update(s.lots).set({ status: 'closed', closedAt: new Date() }).where(eq(s.lots.id, 'lot_demo_3'));
    await this.events.append(tx, w, { type: 'lot.closed', lotId: 'lot_demo_3', data: { issued: '59.082', piece: '57.300', scrap: '1.420', loss: '0.362', lossBp: 61, by: 'otto' } });
    await this.seedDispute(tx, weigh, ownerId);

    // Money given outside the settlement: a weekly advance Manoj signed for, and one still waiting for Biswajit.
    const give = async (id: string, partyId: string, kind: 'advance' | 'part_payment', amountPaise: number, date: string, note: string, status: 'locked' | 'pending') => {
      await tx.insert(s.moneyEntries).values({ id, workshopId: w, partyId, clientId: `demo-${id}`, kind, amountPaise, date, note, status, createdBy: ownerId, lockedAt: status === 'locked' ? new Date() : null });
      await tx.insert(s.confirmations).values({ id: newId('cnf'), moneyEntryId: id, userId: ownerId, side: 'giver', via: 'app', decision: 'ok' });
      await this.events.append(tx, w, { type: 'money.recorded', data: { moneyId: id, partyId, kind, amountPaise, date, note, by: ownerId } });
      if (status === 'locked') {
        await tx.insert(s.confirmations).values({ id: newId('cnf'), moneyEntryId: id, partyId, side: 'receiver', via: 'demo', decision: 'ok' });
        await this.events.append(tx, w, { type: 'money.locked', data: { moneyId: id, partyId, kind, amountPaise, date, via: 'demo', byParty: partyId, byUser: null, note: null } });
      }
    };
    await give('mny_demo_1', 'pty_demo_manoj', 'advance', 500_000, addDays(today, -18), 'Weekly advance', 'locked');
    await give('mny_demo_2', 'pty_demo_biswajit', 'advance', 200_000, today, 'Weekly advance', 'pending');

    // The notice, opt-ins, an under-18 helper with his guardian, a complaint, message costs and a voice note.
    await seedTrust(tx, { events: this.events, links: this.links, files: this.files }, w, 'Sample Gold Works');
    await this.seedPlanner(tx, today, ownerId);
  }

  /**
   * One open dispute, so the Disputes screen has something real on it: gold given to Biswajit for the
   * pendant read 8.000 g; his scale said 7.500 g, more than the usual 0.300 g gap, so both are taking
   * it to the third scale they named. Nothing about it counts until both agree.
   */
  private async seedDispute(tx: Tx, weigh: (lotId: string, partyId: string, direction: 'issue', kind: 'metal', mg: number, status: 'pending', n: number) => Promise<void>, ownerId: string) {
    const w = DEMO_WORKSHOP_ID;
    const weighingId = 'wgh_demo_12';
    const partyId = 'pty_demo_biswajit';
    const note = 'My scale shows 7.500';
    await weigh('lot_demo_1', partyId, 'issue', 'metal', 8_000, 'pending', 12);
    await tx.insert(s.confirmations).values({ id: newId('cnf'), weighingId, partyId, side: 'receiver', via: 'demo', decision: 'problem', note });
    await tx.update(s.weighings).set({ status: 'disputed' }).where(eq(s.weighings.id, weighingId));
    const disputeId = 'dsp_demo_1';
    await tx.insert(s.disputes).values({ id: disputeId, workshopId: w, weighingId, kind: 'weight', openedBy: partyId, reason: note });
    await this.events.append(tx, w, { type: 'weighing.disputed', lotId: 'lot_demo_1', data: { weighingId, disputeId, kind: 'weight', via: 'demo', partyId, note } });
    const moved = 'The gap is 0.500 g, more than our usual 0.300 g. Both of us weigh it at Sample Hallmarking Centre.';
    await tx.update(s.disputes).set({ stage: 'third_scale' }).where(eq(s.disputes.id, disputeId));
    await this.events.append(tx, w, { type: 'dispute.advanced', lotId: 'lot_demo_1', data: { disputeId, stage: 'third_scale', note: moved, by: ownerId } });
  }

  /**
   * The Planner's sample facts. Hallmarking trips at two centres: the usual one has four trips back
   * (about a day each, so it is measured at 2 days); the other has two (too few, so the fixed 3 days
   * stays). And Biswajit's home trip: four days away in the middle of the bridal necklace, which pushes
   * it past its due date. The measured 2 days at the centre is what still lets it fit before the fitting.
   */
  private async seedPlanner(tx: Tx, today: string, ownerId: string) {
    const w = DEMO_WORKSHOP_ID;
    const hour = 3_600_000;
    const dayStart = Date.parse(`${today}T10:30:00+05:30`);
    const trips = [
      { centre: 'Sample Hallmarking Centre', daysAgo: 34, hours: 26, pieces: 12 },
      { centre: 'Sample Hallmarking Centre', daysAgo: 27, hours: 30, pieces: 8 },
      { centre: 'Sample Hallmarking Centre', daysAgo: 20, hours: 22, pieces: 15 },
      { centre: 'Sample Hallmarking Centre', daysAgo: 13, hours: 28, pieces: 10 },
      { centre: 'Town Assay Centre', daysAgo: 30, hours: 99, pieces: 20 },
      { centre: 'Town Assay Centre', daysAgo: 16, hours: 120, pieces: 18 },
      { centre: 'Town Assay Centre', daysAgo: 1, hours: null, pieces: 6 },
    ];
    let n = 0;
    for (const t of trips) {
      n += 1;
      const id = `hmt_demo_${n}`;
      const sentAt = new Date(dayStart - t.daysAgo * 24 * hour);
      const receivedAt = t.hours == null ? null : new Date(sentAt.getTime() + t.hours * hour);
      const receipt = sampleReceipt(t.centre, t.pieces, sentAt);
      const key = `${w}/hallmarking/${id}.svg`;
      await this.files.put(key, receipt, 'image/svg+xml', { replace: true });
      const hash = createHash('sha256').update(receipt).digest('hex');
      await tx.insert(s.hallmarkTrips).values({ id, workshopId: w, centre: t.centre, pieces: t.pieces, sentAt, receivedAt, receiptPhotoKey: key, receiptPhotoHash: hash, createdBy: ownerId });
      await this.events.append(tx, w, { type: 'hallmark.sent', data: { tripId: id, centre: t.centre, pieces: t.pieces, sentAt: sentAt.toISOString(), receiptPhotoSha256: hash, by: ownerId } });
      if (receivedAt) {
        await this.events.append(tx, w, { type: 'hallmark.received', data: { tripId: id, centre: t.centre, receivedAt: receivedAt.toISOString(), turnaroundMinutes: tripMinutes(sentAt.toISOString(), receivedAt.toISOString()), by: ownerId } });
      }
    }
    // He set these dates himself on his page. The workshop sees only "away" and the dates.
    const from = addDays(today, 6);
    const to = addDays(today, 9);
    await tx.insert(s.awayPeriods).values({ id: 'awy_demo_biswajit', workshopId: w, partyId: 'pty_demo_biswajit', fromDate: from, toDate: to, status: 'confirmed', setBy: 'karigar', createdBy: 'pty_demo_biswajit', confirmedAt: new Date() });
    await this.events.append(tx, w, { type: 'away.set', data: { awayId: 'awy_demo_biswajit', partyId: 'pty_demo_biswajit', from, to, by: 'karigar' } });
    await seedPaperSamples(tx, this.events, this.files, w, ownerId, today);
  }
}

/** Exactly one of weighingId, moneyId or numberChangeId. */
const simulateSchema = z
  .object({ weighingId: z.string().optional(), moneyId: z.string().optional(), numberChangeId: z.string().optional(), decision: z.enum(['ok', 'problem']).default('ok'), note: z.string().optional() })
  .refine((b) => [b.weighingId, b.moneyId, b.numberChangeId].filter(Boolean).length === 1, { message: 'Send exactly one of weighingId, moneyId or numberChangeId' });

@Controller('demo')
export class DemoController {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(DB) private readonly db: Db,
    private readonly demo: DemoService,
    private readonly auth: AuthService,
    private readonly confirmations: ConfirmationsService,
    private readonly links: LinksService,
    private readonly money: MoneyService,
    private readonly numbers: NumberChangeService,
  ) {}

  private guard() {
    if (!this.env.DEMO_ENABLED) throw new AppError('DEMO_OFF', 'Demo mode is off', HttpStatus.NOT_FOUND);
  }

  @Public()
  @Post('reset')
  reset() {
    this.guard();
    return this.demo.reset();
  }

  /** Signs in as the sample workshop's owner, so anyone can try the board without an account. */
  @Public()
  @Post('session')
  async session() {
    this.guard();
    const [owner] = await this.db.select().from(s.users).where(eq(s.users.id, 'usr_demo_owner'));
    if (!owner) await this.demo.reset();
    const user = { id: 'usr_demo_owner', workshopId: DEMO_WORKSHOP_ID, name: 'Owner', role: 'owner' as const, language: 'en' };
    return { accessToken: this.auth.issueFor(user), user, simulated: true };
  }

  /** Signed sample links (paths on the web app) so anyone can open a karigar's views in the sample workshop. */
  @Public()
  @Get('links')
  async sampleLinks() {
    this.guard();
    const [owner] = await this.db.select().from(s.users).where(eq(s.users.id, 'usr_demo_owner'));
    if (!owner) await this.demo.reset();
    const w = DEMO_WORKSHOP_ID;
    const path = (url: string) => url.replace(this.env.PUBLIC_WEB_URL, '');
    const [pending] = await this.db
      .select({ id: s.weighings.id, partyId: s.lots.karigarId })
      .from(s.weighings)
      .innerJoin(s.lots, eq(s.lots.id, s.weighings.lotId))
      .where(and(eq(s.weighings.workshopId, w), eq(s.weighings.status, 'pending')))
      .limit(1);
    const [moneyWaiting] = await this.db.select({ id: s.moneyEntries.id, partyId: s.moneyEntries.partyId }).from(s.moneyEntries).where(and(eq(s.moneyEntries.workshopId, w), eq(s.moneyEntries.status, 'pending'))).limit(1);
    const until = addDays(todayIst(), 30);
    const [consent] = await this.db.select().from(s.consents).where(and(eq(s.consents.partyId, 'pty_demo_manoj'), eq(s.consents.viewer, 'Sample Co-operative Bank')));
    const consentId = consent?.id ?? newId('cns');
    if (!consent) await this.db.insert(s.consents).values({ id: consentId, partyId: 'pty_demo_manoj', viewer: 'Sample Co-operative Bank', until });
    return {
      account: path(this.links.accountUrl(this.links.sign({ kind: 'account', partyId: 'pty_demo_manoj', workshopId: w }, 30))),
      confirm: pending ? path(this.links.confirmUrl(this.links.sign({ kind: 'confirm', partyId: pending.partyId, weighingId: pending.id, workshopId: w }, 7))) : null,
      record: path(this.links.recordUrl(this.links.sign({ kind: 'record', partyId: 'pty_demo_manoj', consentId, workshopId: w }, 30))),
      bench: `/bench?w=${w}`,
      guardian: await sampleGuardianLink(this.db, this.links, w).then((l) => (l ? path(l) : null)),
      confirmMoney: moneyWaiting ? path(this.links.confirmUrl(this.links.sign({ kind: 'money', partyId: moneyWaiting.partyId, moneyId: moneyWaiting.id, workshopId: w }, 7))) : null,
      simulated: true,
    };
  }

  /** Stands in for a WhatsApp tap in the sample workshop only. */
  @Public()
  @Post('simulate-reply')
  async simulate(@Body({ schema: simulateSchema }) body: z.infer<typeof simulateSchema>) {
    this.guard();
    const notDemo = () => new AppError('NOT_DEMO', 'Only entries in the sample workshop can be simulated', HttpStatus.FORBIDDEN);
    if (body.moneyId) {
      const { entry, party } = await this.money.counterparty(body.moneyId);
      if (entry.workshopId !== DEMO_WORKSHOP_ID) throw notDemo();
      const e = await this.money.decide(body.moneyId, { decision: body.decision, note: body.note ?? null, via: 'demo', partyId: party.id });
      return { id: e.id, status: e.status, simulated: true };
    }
    if (body.numberChangeId) {
      const { change, party } = await this.numbers.get(body.numberChangeId);
      if (change.workshopId !== DEMO_WORKSHOP_ID) throw notDemo();
      // Stands in for a tap from the old number.
      const c = await this.numbers.decide(body.numberChangeId, { via: 'whatsapp', decision: body.decision, fromNumber: change.fromNumber ?? '' }, { partyId: party.id, recordAs: 'demo' });
      return { id: c.id, status: c.status, simulated: true };
    }
    const weighingId = body.weighingId!;
    const { weighing, party } = await this.confirmations.counterparty(weighingId);
    if (weighing.workshopId !== DEMO_WORKSHOP_ID) throw new AppError('NOT_DEMO', 'Only weighings in the sample workshop can be simulated', HttpStatus.FORBIDDEN);
    const w = await this.confirmations.decide(weighingId, { decision: body.decision, note: body.note ?? null, via: 'demo', partyId: party.id });
    return { id: w.id, status: w.status, simulated: true };
  }
}

@Module({ imports: [WeighingsModule, AuthModule, MoneyModule, PartiesModule], controllers: [DemoController], providers: [DemoService], exports: [DemoService] })
export class DemoModule {}
