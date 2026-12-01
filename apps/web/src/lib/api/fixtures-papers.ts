/**
 * Fixtures mode (OTTO_FAKE_API=1) for the papers endpoints: the owner's rate, HUIDs from a
 * hallmarking receipt, hallmarking trips, the e-way check and the files for a CA.
 *
 * Like fixtures.ts it plays the API's part, so it uses @otto/domain for every sum. Every code,
 * name and number is a placeholder. PDFs come only from the running API.
 */
import {
  ITC04_TABLE4_HEADERS,
  ITC04_TABLE5A_HEADERS,
  type MetalRates,
  type StockMovement,
  canMoveHuid,
  checkHuid,
  ewayCheck,
  ewayPartA,
  fineFromTouch,
  fineOf,
  formatRupees,
  formatWeight,
  holdingsOn,
  hsnFor,
  isHuidSellable,
  itc04Table4Rows,
  itc04Table5aRows,
  lotLoss,
  metalMg,
  metalValueAtTouchPaise,
  nextHuidStatuses,
  parseWeight,
  purityMark,
  saleBillPlan,
  tallyVouchersXml,
  toCsv,
  TALLY_LEDGERS,
} from "@otto/domain";
import { ApiError } from "./client";
import { papersFixtureView } from "./fixtures";
import type { DownloadFile, EwayRequest, EwayResult, Huid, HuidStatus, PaperSettings, PapersApi, SaleBillResult, Trip } from "./papers";

const TODAY = "2026-11-30";
const CENTRE = "Sample Hallmarking Centre";

interface PapersStore {
  pinCode: string | null;
  gold: number | null;
  silver: number | null;
  rateDate: string | null;
  huids: Huid[];
  trips: Trip[];
  bills: { number: string; date: string; buyer: string; plan: ReturnType<typeof saleBillPlan> }[];
  n: number;
}

function seed(): PapersStore {
  const huid = (id: string, code: string, weight: string, status: HuidStatus = "in_stock"): Huid => ({
    id,
    huid: code,
    lotId: "lot-12",
    lotRef: "L-0012",
    tripId: "trip-1",
    metal: "gold",
    purityPpt: 916,
    purity: purityMark("gold", 916),
    article: "Bangle",
    weight,
    centre: CENTRE,
    receiptUrl: "/sample-photo?reading=Receipt",
    receiptSha256: "5e1f0c9d2b7a4e6f8a3c1d0b9e8f7a6b5c4d3e2f1a0b9c8d7e6f5a4b3c2d1e0f",
    status,
    soldTo: status === "sold" ? "jeweller" : null,
    documentId: null,
    next: [...nextHuidStatuses(status)],
    createdAt: "2026-11-20T15:00:00+05:30",
  });
  return {
    pinCode: "680001",
    gold: 1_125_000,
    silver: 15_000,
    rateDate: TODAY,
    huids: [huid("h-1", "A1B2C3", "15.360"), huid("h-2", "D4E5F6", "15.370"), huid("h-3", "G7H8J9", "15.380"), huid("h-4", "K1L2M3", "15.360", "sold")],
    trips: [
      { id: "trip-1", lotId: "lot-12", lotRef: "L-0012", centre: CENTRE, metal: "gold", purity: purityMark("gold", 916), pieces: 4, sent: "61.470", sentOn: "2026-11-19", back: "61.470", backOn: "2026-11-20", kept: "0.000", status: "back" },
      { id: "trip-2", lotId: "lot-26", lotRef: "L-0026", centre: CENTRE, metal: "gold", purity: purityMark("gold", 916), pieces: 1, sent: "45.400", sentOn: "2026-11-30", back: null, backOn: null, kept: null, status: "sent" },
    ],
    bills: [],
    n: 0,
  };
}

const globalPapers = globalThis as unknown as { __ottoFakePapers?: PapersStore };
function ps(): PapersStore {
  globalPapers.__ottoFakePapers ??= seed();
  return globalPapers.__ottoFakePapers;
}

function rates(s: PapersStore): MetalRates {
  return { gold: s.gold == null ? null : { paisePerGram: s.gold, purityPpt: 916 }, silver: s.silver == null ? null : { paisePerGram: s.silver, purityPpt: 999 } };
}

function settings(s: PapersStore): PaperSettings {
  const rate = (p: number | null, purityPpt: number) => (p == null ? null : { paisePerGram: p, purityPpt, text: `${formatRupees(p)}/g` });
  return {
    pinCode: s.pinCode,
    stateCode: "32",
    rates: { gold: rate(s.gold, 916), silver: rate(s.silver, 999), date: s.rateDate, isToday: s.rateDate === TODAY },
    eway: { applies: true, thresholdPaise: 100_000_000, thresholdText: formatRupees(100_000_000) },
  };
}

function message(level: EwayResult["level"], total: number, missing: string[]): string {
  const limit = formatRupees(100_000_000);
  if (level === "required") return `E-way bill needed: ${formatRupees(total)} with tax is at or above Kerala's ${limit} limit.`;
  if (level === "near") return `Close to the limit: ${formatRupees(total)} with tax, against ${limit}.`;
  if (level === "no_rate") return `Set today's ${missing.join(" and ")} rate so Otto can check the ${limit} e-way limit.`;
  return `No e-way bill needed: ${formatRupees(total)} with tax, under ${limit}.`;
}

function check(body: EwayRequest): EwayResult {
  const view = papersFixtureView();
  const s = ps();
  const lot = (id: string) => {
    const l = view.lots.find((x) => x.id === id);
    if (!l) throw new ApiError(404, "NOT_FOUND", "Lot not found");
    return l;
  };
  const items: { label: string; metal: "gold" | "silver"; purityPpt: number; weightMg: number; touchBp?: number | null }[] = [];
  for (const id of body.lotIds ?? []) {
    const l = lot(id);
    const pieces = view.locked.filter((w) => w.lotId === id && w.direction === "return" && w.grossMg > 0);
    if (!pieces.length) items.push({ label: `Lot ${l.ref}: ${l.item}`, metal: l.metal, purityPpt: l.purityPpt, weightMg: 0 });
    for (const w of pieces) items.push({ label: `Lot ${l.ref}: ${l.item}`, metal: l.metal, purityPpt: l.purityPpt, weightMg: w.grossMg - (w.stoneMg ?? 0), touchBp: w.touchBp });
  }
  for (const i of body.items ?? []) {
    const l = i.lotId ? lot(i.lotId) : null;
    const metal = l?.metal ?? i.metal ?? "gold";
    const purityPpt = l?.purityPpt ?? i.purityPpt ?? 916;
    items.push({ label: l ? `Lot ${l.ref}: ${l.item}` : purityMark(metal, purityPpt), metal, purityPpt, weightMg: parseWeight(i.weight) });
  }
  if (!items.length) throw new ApiError(400, "NOTHING_TO_CHECK", "Add a lot or a weight to check");
  const r = rates(s);
  const c = ewayCheck({ items, rates: r, stateCode: "32" });
  const metals = [...new Set(items.map((i) => i.metal))];
  const partA = ewayPartA({
    supplierGstin: "32AAAAA0000A1Z5",
    dispatchPin: s.pinCode,
    recipientGstin: null,
    deliveryPin: body.deliveryPin ?? null,
    documentNumber: body.documentNumber ?? "",
    documentDate: TODAY,
    valuePaise: c.totalPaise,
    hsn: metals.length === 1 ? hsnFor(metals[0]!, body.purpose === "issue" ? "metal" : "piece") : "7113",
    purpose: body.purpose,
  });
  return {
    purpose: body.purpose,
    level: c.level,
    warn: c.warn,
    message: message(c.level, c.totalPaise, c.missingRates),
    weight: formatWeight(c.weightMg),
    goodsPaise: c.goodsPaise,
    labourPaise: c.labourPaise,
    taxPaise: c.taxPaise,
    totalPaise: c.totalPaise,
    totalText: formatRupees(c.totalPaise),
    thresholdPaise: c.thresholdPaise,
    missingRates: c.missingRates,
    isSale: false,
    recipient: null,
    items: items.map((i) => {
      const rate = r[i.metal];
      return { label: i.label, metal: i.metal, purityPpt: i.purityPpt, weight: formatWeight(i.weightMg), valuePaise: rate ? metalValueAtTouchPaise(i.weightMg, i.touchBp ?? i.purityPpt * 10, rate) : null };
    }),
    partA,
    needsCaCheck: true,
  };
}

/** Movements from the sample ledger, counted as the API counts them. */
function movements(): StockMovement[] {
  const view = papersFixtureView();
  const out: StockMovement[] = [];
  const lockedWeighings = view.weighings.filter((w) => w.status === "locked" && w.weight && (w.direction === "issue" || w.direction === "return"));
  // fixtures.ts builds locked entries in the same order as it walks its weighings, so they line up.
  view.locked.forEach((l, i) => {
    const w = lockedWeighings[i]!;
    const lot = view.lots.find((x) => x.id === l.lotId)!;
    out.push({ on: w.createdAt.slice(0, 10), metal: lot.metal, kind: l.direction === "issue" ? "issued" : "returned", weightMg: metalMg(l), fineMg: fineOf(l), purityPpt: lot.purityPpt, partyId: l.partyId });
  });
  for (const lot of view.lots.filter((x) => x.status === "closed")) {
    const loss = lotLoss(view.locked.filter((l) => l.lotId === lot.id));
    const last = lockedWeighings.filter((w) => w.lotId === lot.id).map((w) => w.createdAt.slice(0, 10)).sort().at(-1) ?? TODAY;
    out.push({ on: last, metal: lot.metal, kind: "making_loss", weightMg: loss.lossMg, fineMg: loss.lossFineMg, purityPpt: lot.purityPpt, partyId: lot.karigarId });
  }
  for (const t of ps().trips) {
    const sent = parseWeight(t.sent);
    out.push({ on: t.sentOn, metal: t.metal, kind: "hallmark_out", weightMg: sent, fineMg: fineFromTouch(sent, 9160), purityPpt: 916, centre: t.centre });
    if (t.back && t.backOn) {
      const back = parseWeight(t.back);
      out.push({ on: t.backOn, metal: t.metal, kind: "hallmark_back", weightMg: back, fineMg: fineFromTouch(back, 9160), purityPpt: 916, centre: t.centre });
      if (sent !== back) out.push({ on: t.backOn, metal: t.metal, kind: "hallmark_loss", weightMg: sent - back, purityPpt: 916, centre: t.centre });
    }
  }
  return out;
}

function holdings(q: { on?: string; openingGold?: string; openingSilver?: string } = {}) {
  const on = q.on ?? TODAY;
  const mg = (text?: string) => (text && /^\d{1,6}\.\d{3}$/.test(text) ? Number(text.replace(".", "")) : 0);
  const opening = { gold: mg(q.openingGold), silver: mg(q.openingSilver) };
  const record = holdingsOn(movements(), on, opening);
  const names = Object.fromEntries(papersFixtureView().parties.map((p) => [p.id, p.name]));
  return { record, names };
}

function itc04Rows() {
  const view = papersFixtureView();
  const issues = view.weighings.filter((w) => w.status === "locked" && w.direction === "issue" && w.weight).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const returns = view.weighings.filter((w) => w.status === "locked" && w.direction === "return" && w.weight);
  const r = rates(ps());
  const challan = new Map<string, { number: string; date: string }>();
  const t4 = itc04Table4Rows(
    issues.map((w) => {
      const lot = view.lots.find((l) => l.id === w.lotId)!;
      const n = [...challan.keys()].filter((k) => k.startsWith(`${lot.id}#`)).length + 1;
      const ref = { number: `JW/${lot.ref}/${n}`, date: w.createdAt.slice(0, 10) };
      challan.set(`${lot.id}#${n}`, ref);
      const rate = r[lot.metal];
      const mg = parseWeight(w.weight!);
      return { jobWorkerGstin: null, jobWorkerStateCode: "32", challanNumber: ref.number, challanDate: ref.date, metal: lot.metal, purityPpt: lot.purityPpt, description: `for ${lot.item}`, weightMg: mg, taxableValuePaise: rate ? metalValueAtTouchPaise(mg, w.touch?.bp ?? lot.touchBp, rate) : 0, gstBp: 300, interState: false };
    }),
  );
  const t5 = itc04Table5aRows(
    returns.map((w) => {
      const lot = view.lots.find((l) => l.id === w.lotId)!;
      const first = challan.get(`${lot.id}#1`);
      const stones = w.stones ? parseWeight(w.stones.weight) : 0;
      return {
        jobWorkerGstin: null,
        jobWorkerStateCode: "32",
        originalChallanNumber: first?.number ?? "",
        originalChallanDate: first?.date ?? w.createdAt.slice(0, 10),
        jobWorkerChallanNumber: null,
        jobWorkerChallanDate: null,
        natureOfJobWork: `Making ${lot.item}`,
        metal: lot.metal,
        purityPpt: lot.purityPpt,
        description: w.kind === "scrap" ? `${lot.item}, scrap back` : lot.item,
        weightMg: parseWeight(w.weight!) - (w.kind === "scrap" ? 0 : stones),
        lossMg: lot.status === "closed" && w.kind === "scrap" ? lotLoss(view.locked.filter((l) => l.lotId === lot.id)).lossMg : null,
      };
    }),
  );
  return { t4, t5 };
}

function file(body: string, contentType: string, filename: string): DownloadFile {
  return { body, contentType, filename };
}

export function createFakePapersApi(): PapersApi {
  return {
    async getSettings() {
      return settings(ps());
    },
    async updateSettings(body) {
      const s = ps();
      if (body.pinCode !== undefined) s.pinCode = body.pinCode;
      if (body.gold) s.gold = body.gold.paisePerGram;
      if (body.silver) s.silver = body.silver.paisePerGram;
      if (body.gold || body.silver) s.rateDate = TODAY;
      return settings(s);
    },
    async checkEway(body) {
      return check(body);
    },
    async listHuids(q) {
      return ps().huids.filter((h) => (!q?.lotId || h.lotId === q.lotId) && (!q?.status || h.status === q.status));
    },
    async addHuids(lotId, body) {
      const view = papersFixtureView();
      const lot = view.lots.find((l) => l.id === lotId);
      if (!lot) throw new ApiError(404, "NOT_FOUND", "Lot not found");
      const s = ps();
      const problems = body.items.flatMap((item, index) => {
        const c = checkHuid(item.huid);
        return c.ok ? [] : [{ index, huid: item.huid, reason: c.reason }];
      });
      if (problems.length) throw new ApiError(400, "BAD_HUID", "A HUID is six letters or digits, like AB12CD. Check the receipt and try again.", { items: problems });
      const added = body.items.map((item): Huid => {
        const code = (checkHuid(item.huid) as { huid: string }).huid;
        if (s.huids.some((h) => h.huid === code)) throw new ApiError(409, "HUID_TAKEN", "This HUID is already in Otto", { huids: [code] });
        s.n += 1;
        return {
          id: `h-new-${s.n}`,
          huid: code,
          lotId,
          lotRef: lot.ref,
          tripId: null,
          metal: lot.metal,
          purityPpt: lot.purityPpt,
          purity: purityMark(lot.metal, lot.purityPpt),
          article: item.article ?? lot.item,
          weight: item.weight ?? null,
          centre: body.centre ?? null,
          receiptUrl: "/sample-photo?reading=Receipt",
          receiptSha256: null,
          status: "in_stock",
          soldTo: null,
          documentId: null,
          next: [...nextHuidStatuses("in_stock")],
          createdAt: new Date().toISOString(),
        };
      });
      s.huids.push(...added);
      return added;
    },
    async setHuidStatus(id, body) {
      const h = ps().huids.find((x) => x.id === id);
      if (!h) throw new ApiError(404, "NOT_FOUND", "HUID not found");
      if (!canMoveHuid(h.status, body.status)) throw new ApiError(409, "BAD_STATUS_CHANGE", `A HUID that is ${h.status.replace("_", " ")} cannot become ${body.status.replace("_", " ")}`);
      h.status = body.status;
      h.soldTo = body.status === "sold" ? (body.soldTo ?? "jeweller") : h.soldTo;
      h.next = [...nextHuidStatuses(body.status)];
      return h;
    },
    async createSaleBill(body): Promise<SaleBillResult> {
      const s = ps();
      const picked = s.huids.filter((h) => body.huidIds.includes(h.id));
      if (picked.some((h) => !isHuidSellable(h.status))) throw new ApiError(409, "HUID_NOT_IN_STOCK", "Only pieces in stock can go on a sale bill");
      if (picked.some((h) => !h.weight)) throw new ApiError(400, "NO_WEIGHT", "Add each piece's net weight from the hallmarking receipt first");
      const plan = saleBillPlan({
        articles: picked.map((h) => ({ description: h.article, huid: h.huid, metal: h.metal, purityPpt: h.purityPpt, netMg: parseWeight(h.weight!) })),
        rates: rates(s),
        labourPaisePerGram: 35_000,
        hallmarkingPaise: body.hallmarkingPaise ?? 0,
      });
      if (plan.missingRates.length) throw new ApiError(400, "NO_RATE", `Set today's ${plan.missingRates.join(" and ")} rate first`);
      const number = `SGW/SB/2026-27/${String(s.bills.length + 1).padStart(4, "0")}`;
      s.bills.push({ number, date: TODAY, buyer: "Ruby Jewellers", plan });
      for (const h of picked) {
        h.status = "sold";
        h.soldTo = "jeweller";
        h.next = [...nextHuidStatuses("sold")];
      }
      return { id: `doc-${number}`, number, total: plan.invoiceTotal, totalText: formatRupees(plan.invoiceTotal), url: "", huids: picked.map((h) => h.huid) };
    },
    async listTrips() {
      return ps().trips;
    },
    async sendTrip(body) {
      const view = papersFixtureView();
      const lot = view.lots.find((l) => l.id === body.lotId);
      if (!lot) throw new ApiError(404, "NOT_FOUND", "Lot not found");
      const s = ps();
      s.n += 1;
      const trip: Trip = { id: `trip-new-${s.n}`, lotId: lot.id, lotRef: lot.ref, centre: body.centre, metal: lot.metal, purity: purityMark(lot.metal, lot.purityPpt), pieces: body.pieces, sent: body.weight, sentOn: TODAY, back: null, backOn: null, kept: null, status: "sent" };
      s.trips.unshift(trip);
      return { ...trip, eway: check({ purpose: "hallmarking", items: [{ lotId: lot.id, weight: body.weight }] }) };
    },
    async tripBack(id, body) {
      const t = ps().trips.find((x) => x.id === id);
      if (!t) throw new ApiError(404, "NOT_FOUND", "Hallmarking trip not found");
      if (t.status !== "sent") throw new ApiError(400, "TRIP_CLOSED", "These pieces are already back");
      const sent = parseWeight(t.sent);
      const back = parseWeight(body.weight);
      if (back > sent) throw new ApiError(400, "BACK_EXCEEDS_SENT", "More came back than was sent. Weigh again.");
      Object.assign(t, { status: "back", back: body.weight, backOn: TODAY, kept: formatWeight(sent - back) });
      return t;
    },
    async holdings(q) {
      const { record, names } = holdings(q);
      return {
        on: record.on,
        needsOpening: record.needsOpening,
        needsCaCheck: true,
        lines: record.lines.map((l) => ({
          metal: l.metal,
          opening: formatWeight(l.openingMg),
          received: formatWeight(l.receivedMg),
          delivered: formatWeight(l.deliveredMg),
          lost: formatWeight(l.lostMg),
          held: formatWeight(l.heldMg),
          entrustedJobWork: formatWeight(l.entrustedJobWorkMg),
          entrustedHallmarking: formatWeight(l.entrustedHallmarkingMg),
          inHand: formatWeight(l.inHandMg),
          jobWorkers: l.jobWorkers.map((w) => ({ id: w.id, name: names[w.id] ?? w.id, weight: formatWeight(w.mg), fine: formatWeight(w.fineMg) })),
          centres: l.centres.map((c) => ({ name: c.id, weight: formatWeight(c.mg), fine: formatWeight(c.fineMg) })),
        })),
      };
    },
    async download(req) {
      const pdf = () => new ApiError(501, "PDF_NEEDS_API", "PDFs are made by the Otto API. Run the API to get this file; samples are in /papers/compliance in the repo.");
      switch (req.kind) {
        case "lot-evidence-pdf":
          throw pdf();
        case "party-evidence":
          throw pdf();
        case "holdings": {
          if (req.format === "pdf") throw pdf();
          const { record, names } = holdings(req);
          const rows: string[][] = [["Metal", "Line", "Gross (g)", "Fine (g)"]];
          for (const l of record.lines) {
            const add = (label: string, mg: number, fine = "") => rows.push([l.metal, label, formatWeight(mg), fine]);
            add("Opening stock (entered by the owner)", l.openingMg);
            add("Received", l.receivedMg);
            add("Delivered", l.deliveredMg);
            add("Lost in making and hallmarking", l.lostMg);
            add("Held", l.heldMg);
            add("Entrusted for job work", l.entrustedJobWorkMg);
            add("Entrusted for hallmarking", l.entrustedHallmarkingMg);
            add("Balance in hand", l.inHandMg);
            for (const w of l.jobWorkers) add(`With job worker: ${names[w.id] ?? w.id}`, w.mg, formatWeight(w.fineMg));
            for (const c of l.centres) add(`At hallmarking centre: ${c.id}`, c.mg, formatWeight(c.fineMg));
          }
          return file(toCsv(rows), "text/csv; charset=utf-8", `otto-gold-held-${record.on}-check-with-CA.csv`);
        }
        case "itc04": {
          const { t4, t5 } = itc04Rows();
          const rows = req.table === "4" ? [[...ITC04_TABLE4_HEADERS], ...t4] : [[...ITC04_TABLE5A_HEADERS], ...t5];
          return file(toCsv(rows), "text/csv; charset=utf-8", `otto-itc04-table${req.table}-2026-27-H2-check-with-CA.csv`);
        }
        case "tally": {
          const vouchers = ps().bills.map((b) => ({
            voucherType: "Sales",
            number: b.number,
            date: b.date,
            partyLedger: b.buyer,
            narration: `Sale bill (HSN 7113) ${b.number}. Drafted by Otto; a CA must check it.`,
            totalPaise: b.plan.invoiceTotal,
            credits: [
              { ledger: TALLY_LEDGERS.sales, paise: b.plan.metalValue + b.plan.labour },
              { ledger: TALLY_LEDGERS.hallmarking, paise: b.plan.hallmarking },
              { ledger: TALLY_LEDGERS.cgst, paise: b.plan.tax.cgst },
              { ledger: TALLY_LEDGERS.sgst, paise: b.plan.tax.sgst },
              { ledger: TALLY_LEDGERS.igst, paise: b.plan.tax.igst },
            ],
          }));
          return file(tallyVouchersXml(papersFixtureView().workshopName, vouchers), "application/xml; charset=utf-8", "otto-tally-vouchers-check-with-CA.xml");
        }
        case "eway":
          if (req.format === "pdf") throw pdf();
          return file(JSON.stringify(check(req.request), null, 2), "application/json; charset=utf-8", "otto-eway-part-a.json");
      }
    },
  };
}
