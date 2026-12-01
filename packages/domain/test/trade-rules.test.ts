import { describe, expect, it } from 'vitest';
import {
  BIS_PURITY_LINE,
  KERALA_EWAY_THRESHOLD_PAISE,
  type MetalRate,
  type StockMovement,
  ewayCheck,
  ewayHeadroomMg,
  ewayPartA,
  holdingsOn,
  hsnFor,
  metalValueAtTouchPaise,
  metalValuePaise,
  parseRupees,
  purityMark,
  rupeesPlain,
  saleBillPlan,
} from '../src/trade-rules.js';

const gold22: MetalRate = { paisePerGram: 1_125_000, purityPpt: 916 }; // sample ₹11,250 a gram of 22K
const silver999: MetalRate = { paisePerGram: 15_000, purityPpt: 999 }; // sample ₹150 a gram of fine silver

describe('metalValuePaise', () => {
  it('values a piece at the rate for its own purity', () => {
    expect(metalValuePaise(10_000, 916, gold22)).toBe(11_250_000);
    // 18K at a 22K rate: 10 g x 11,250 x 750 / 916 = 92,112.445 rupees
    expect(metalValuePaise(10_000, 750, gold22)).toBe(9_211_245);
    // 1 kg of 925 silver at ₹150 for 999
    expect(metalValuePaise(1_000_000, 925, silver999)).toBe(13_888_889);
  });

  it('does not lose a paisa on very large lots', () => {
    // 100 kg of 22K at ₹11,250: well past 2^53 inside, exact outside.
    expect(metalValuePaise(100_000_000, 916, gold22)).toBe(112_500_000_000);
  });

  it('values a weighing at its own tested touch, to two decimals', () => {
    expect(metalValueAtTouchPaise(10_000, 9160, gold22)).toBe(metalValuePaise(10_000, 916, gold22));
    // 10 g at 91.70 touch, 22K rate: 10 x 11,250 x 9170 / 9160
    expect(metalValueAtTouchPaise(10_000, 9170, gold22)).toBe(11_262_282);
    expect(() => metalValueAtTouchPaise(10_000, 10_001, gold22)).toThrow(RangeError);
  });

  it('refuses fractions and bad rates', () => {
    expect(() => metalValuePaise(10.5, 916, gold22)).toThrow(RangeError);
    expect(() => metalValuePaise(10_000, 916, { paisePerGram: 1_125_000, purityPpt: 0 })).toThrow(RangeError);
    expect(() => metalValuePaise(10_000, 916, { paisePerGram: -1, purityPpt: 916 })).toThrow(RangeError);
  });
});

describe('ewayCheck (Kerala, ₹10 lakh with tax)', () => {
  const trip = (weightMg: number, metal: 'gold' | 'silver' = 'gold', purityPpt = 916) => [{ metal, weightMg, purityPpt }];

  it('stays quiet for a 62 g issue', () => {
    const c = ewayCheck({ items: trip(62_000), rates: { gold: gold22 }, stateCode: '32' });
    expect(c).toMatchObject({ level: 'below', warn: false, goodsPaise: 69_750_000, taxPaise: 2_092_500, totalPaise: 71_842_500, thresholdPaise: 100_000_000 });
  });

  it('says near from 90% of the limit', () => {
    const c = ewayCheck({ items: trip(85_000), rates: { gold: gold22 }, stateCode: '32' });
    expect(c.totalPaise).toBe(98_493_750);
    expect(c).toMatchObject({ level: 'near', warn: false });
  });

  it('warns at and above ₹10 lakh including tax', () => {
    const c = ewayCheck({ items: trip(90_000), rates: { gold: gold22 }, stateCode: '32' });
    expect(c).toMatchObject({ level: 'required', warn: true, goodsPaise: 101_250_000 });
  });

  it('puts the line exactly where the rounding puts it', () => {
    const head = ewayHeadroomMg(916, gold22)!;
    expect(ewayCheck({ items: trip(head), rates: { gold: gold22 }, stateCode: '32' }).level).not.toBe('required');
    const over = ewayCheck({ items: trip(head + 1), rates: { gold: gold22 }, stateCode: '32' });
    expect(over.level).toBe('required');
    expect(over.totalPaise).toBeGreaterThanOrEqual(KERALA_EWAY_THRESHOLD_PAISE);
    expect(head).toBe(86_299); // 86.299 g of 22K at ₹11,250: 86.299 x 11,250 x 1.03 < ₹10 lakh
  });

  it('adds labour that travels on the same bill', () => {
    const c = ewayCheck({ items: trip(85_000), rates: { gold: gold22 }, stateCode: '32', labourPaise: 2_975_000 });
    expect(c.level).toBe('required');
  });

  it('adds up a trip of several lots and metals', () => {
    const c = ewayCheck({
      items: [...trip(50_000), ...trip(40_000, 'gold', 750), ...trip(2_000_000, 'silver', 925)],
      rates: { gold: gold22, silver: silver999 },
      stateCode: '32',
    });
    expect(c.weightMg).toBe(2_090_000);
    expect(c.goodsPaise).toBe(56_250_000 + metalValuePaise(40_000, 750, gold22) + metalValuePaise(2_000_000, 925, silver999));
    expect(c.level).toBe('required');
  });

  it('asks for a rate before it can say anything', () => {
    const c = ewayCheck({ items: trip(5_000_000, 'silver', 925), rates: { gold: gold22 }, stateCode: '32' });
    expect(c).toMatchObject({ level: 'no_rate', warn: true, missingRates: ['silver'] });
  });

  it('applies only in Kerala', () => {
    expect(ewayCheck({ items: trip(500_000), rates: { gold: gold22 }, stateCode: '29' })).toMatchObject({ level: 'not_kerala', warn: false });
    expect(ewayCheck({ items: trip(500_000), rates: { gold: gold22 }, stateCode: null }).level).toBe('required');
  });
});

describe('ewayPartA', () => {
  it('fills A.1 to A.9 with URP for an unregistered karigar and no Part B', () => {
    const a = ewayPartA({
      supplierGstin: '32AAAAA0000A1Z5',
      dispatchPin: '680001',
      recipientGstin: null,
      deliveryPin: null,
      documentNumber: 'SGW/DC/2026-27/0001',
      documentDate: '2026-11-30',
      valuePaise: 104_287_500,
      hsn: hsnFor('gold', 'metal'),
      purpose: 'issue',
    });
    expect(a.fields.map((f) => [f.code, f.value])).toEqual([
      ['A.1', '32AAAAA0000A1Z5'],
      ['A.2', '680001'],
      ['A.3', 'URP'],
      ['A.4', ''],
      ['A.5', 'SGW/DC/2026-27/0001'],
      ['A.6', '2026-11-30'],
      ['A.7', '1042875.00'],
      ['A.8', '7108'],
      ['A.9', '3 Job Work'],
    ]);
    expect(a.fields.find((f) => f.code === 'A.4')!.toFill).toBe(true);
    expect(a.partBRequired).toBe(false);
  });

  it('names the reason for each kind of trip', () => {
    const base = { supplierGstin: null, dispatchPin: null, recipientGstin: null, deliveryPin: null, documentNumber: 'X', documentDate: '2026-11-30', valuePaise: 1, hsn: '7113' };
    expect(ewayPartA({ ...base, purpose: 'hallmarking' }).reason).toEqual({ code: '0', text: 'Others: hallmarking' });
    expect(ewayPartA({ ...base, purpose: 'delivery', isSale: true }).reason).toEqual({ code: '1', text: 'Supply' });
    expect(ewayPartA({ ...base, purpose: 'delivery' }).reason.code).toBe('0');
  });

  it('uses the HSN for what moves', () => {
    expect(hsnFor('gold', 'metal')).toBe('7108');
    expect(hsnFor('silver', 'metal')).toBe('7106');
    expect(hsnFor('silver', 'piece')).toBe('7113');
  });
});

describe('holdingsOn (Trade Circular 1/2025 record)', () => {
  const m = (on: string, kind: StockMovement['kind'], weightMg: number, extra: Partial<StockMovement> = {}): StockMovement => ({ on, kind, weightMg, metal: 'gold', purityPpt: 916, ...extra });
  const moves: StockMovement[] = [
    m('2026-11-01', 'issued', 59_082, { partyId: 'k1' }),
    m('2026-11-10', 'returned', 57_300, { partyId: 'k1' }),
    m('2026-11-10', 'returned', 1_420, { partyId: 'k1' }),
    m('2026-11-10', 'making_loss', 362, { partyId: 'k1' }),
    m('2026-11-12', 'issued', 62_000, { partyId: 'k2' }),
    m('2026-11-12', 'hallmark_out', 57_300, { centre: 'Sample AHC' }),
    m('2026-11-14', 'hallmark_back', 57_290, { centre: 'Sample AHC' }),
    m('2026-11-14', 'hallmark_loss', 10, { centre: 'Sample AHC' }),
    m('2026-11-15', 'delivered', 57_290),
    m('2026-11-15', 'received', 4_000, { metal: 'silver', purityPpt: 925 }),
  ];

  it('splits what is held into entrusted and in hand on any date', () => {
    const gold = holdingsOn(moves, '2026-11-13', { gold: 150_000 }).lines.find((l) => l.metal === 'gold')!;
    expect(gold).toMatchObject({ heldMg: 149_638, entrustedJobWorkMg: 62_000, entrustedHallmarkingMg: 57_300, inHandMg: 30_338, lostMg: 362 });
    expect(gold.jobWorkers).toEqual([{ id: 'k2', mg: 62_000, fineMg: 56_792 }]);
    expect(gold.centres).toEqual([{ id: 'Sample AHC', mg: 57_300, fineMg: 52_487 }]);
  });

  it('keeps held = entrusted + in hand after delivery and hallmarking come back', () => {
    const rec = holdingsOn(moves, '2026-11-15', { gold: 150_000 });
    const gold = rec.lines.find((l) => l.metal === 'gold')!;
    expect(gold).toMatchObject({ heldMg: 92_338, entrustedJobWorkMg: 62_000, entrustedHallmarkingMg: 0, inHandMg: 30_338 });
    expect(gold.entrustedJobWorkMg + gold.entrustedHallmarkingMg + gold.inHandMg).toBe(gold.heldMg);
    expect(rec.lines.find((l) => l.metal === 'silver')).toMatchObject({ receivedMg: 4_000, heldMg: 4_000, inHandMg: 4_000 });
  });

  it('ignores what happens after the date', () => {
    const gold = holdingsOn(moves, '2026-11-05', { gold: 150_000 }).lines[0]!;
    expect(gold).toMatchObject({ heldMg: 150_000, entrustedJobWorkMg: 59_082, inHandMg: 90_918 });
  });

  it('uses each movement\'s own fine when it was worked out at its touch', () => {
    const rec = holdingsOn([m('2026-11-01', 'issued', 10_000, { partyId: 'k1', fineMg: 9_170 })], '2026-11-02');
    expect(rec.lines[0]!.jobWorkers).toEqual([{ id: 'k1', mg: 10_000, fineMg: 9_170 }]);
  });

  it('flags a missing opening stock instead of hiding it', () => {
    const rec = holdingsOn(moves, '2026-11-13');
    expect(rec.lines[0]!.inHandMg).toBe(-119_662);
    expect(rec.needsOpening).toBe(true);
  });
});

describe('saleBillPlan', () => {
  it('bills each hallmarked article on its own line, gold and silver, at 3%', () => {
    const plan = saleBillPlan({
      articles: [
        { description: 'Chain', huid: 'AB12CD', metal: 'gold', purityPpt: 916, netMg: 10_000 },
        { description: 'Ring', huid: 'EF34GH', metal: 'gold', purityPpt: 916, netMg: 8_500 },
        { description: 'Anklet pair', huid: 'JK56LM', metal: 'silver', purityPpt: 925, netMg: 50_000, labourPaisePerGram: 2_000 },
      ],
      rates: { gold: gold22, silver: silver999 },
      labourPaisePerGram: 35_000,
      hallmarkingPaise: 15_000,
    });
    expect(plan.lines.map((l) => [l.metalValue, l.labour])).toEqual([
      [11_250_000, 350_000],
      [9_562_500, 297_500],
      [694_444, 100_000],
    ]);
    expect(plan).toMatchObject({ metalValue: 21_506_944, labour: 747_500, hallmarking: 15_000, taxable: 22_269_444, netMg: 68_500 });
    expect(plan.tax).toEqual({ cgst: 334_042, sgst: 334_042, igst: 0 });
    expect(plan.invoiceTotal).toBe(22_937_528);
    expect(plan.missingRates).toEqual([]);
  });

  it('matches the existing sale bill for one plain line', () => {
    const plan = saleBillPlan({ articles: [{ description: 'Chain', huid: null, metal: 'gold', purityPpt: 916, netMg: 10_000 }], rates: { gold: gold22 }, labourPaisePerGram: 35_000 });
    expect(plan.invoiceTotal).toBe(11_948_000);
  });

  it('says which rate is missing', () => {
    const plan = saleBillPlan({ articles: [{ description: 'Anklet', huid: null, metal: 'silver', purityPpt: 925, netMg: 1_000 }], rates: { gold: gold22 }, labourPaisePerGram: 0 });
    expect(plan.missingRates).toEqual(['silver']);
  });
});

describe('labels', () => {
  it('writes purity the way a bill shows it', () => {
    expect(purityMark('gold', 916)).toBe('22K 916');
    expect(purityMark('gold', 750)).toBe('18K 750');
    expect(purityMark('silver', 925)).toBe('Silver 925');
    expect(rupeesPlain(1_841_910)).toBe('18419.10');
    expect(rupeesPlain(-5)).toBe('-0.05');
  });

  it('reads a rate the owner types, in rupees', () => {
    expect(parseRupees('11250')).toBe(1_125_000);
    expect(parseRupees('₹11,250.5')).toBe(1_125_050);
    expect(parseRupees('150.25')).toBe(15_025);
    expect(() => parseRupees('11250.555')).toThrow(RangeError);
    expect(() => parseRupees('abc')).toThrow(RangeError);
    expect(() => parseRupees('-5')).toThrow(RangeError);
  });

  it('carries the BIS line for sale bills', () => {
    expect(BIS_PURITY_LINE).toContain('verified from any of the BIS recognized A&H centre');
  });
});
