/**
 * Otto's database. Weights are integer milligrams, money integer paise, rates basis points.
 * IDs are text with a readable prefix (lot_..., wgh_...), made in the app.
 */
import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

const created = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const workshops = pgTable('workshops', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  gstin: text('gstin'),
  pan: text('pan'),
  address: text('address'),
  stateCode: text('state_code'),
  invoicePrefix: text('invoice_prefix').notNull().default('OT'),
  isDemo: boolean('is_demo').notNull().default(false),
  /** The workshop's scale: digits after the point (2 or 3) and the most it can show, in mg. */
  scaleDecimals: integer('scale_decimals').notNull().default(3),
  scaleCapacityMg: integer('scale_capacity_mg').notNull().default(6_000_000),
  createdAt: created(),
});

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  workshopId: text('workshop_id').notNull().references(() => workshops.id),
  name: text('name').notNull(),
  phone: text('phone').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: text('role', { enum: ['owner', 'staff', 'delivery'] }).notNull(),
  language: text('language').notNull().default('en'),
  createdAt: created(),
});

export const parties = pgTable(
  'parties',
  {
    id: text('id').primaryKey(),
    workshopId: text('workshop_id').notNull().references(() => workshops.id),
    name: text('name').notNull(),
    type: text('type', { enum: ['karigar', 'shop', 'specialist'] }).notNull(),
    language: text('language', { enum: ['en', 'ml', 'hi', 'bn', 'ta'] }).notNull().default('en'),
    whatsapp: text('whatsapp'),
    benchPinHash: text('bench_pin_hash'),
    wastageBp: integer('wastage_bp').notNull().default(50),
    labourPaisePerGram: integer('labour_paise_per_gram').notNull().default(0),
    paymentDays: integer('payment_days').notNull().default(14),
    whoHallmarks: text('who_hallmarks', { enum: ['shop', 'maker'] }).notNull().default('shop'),
    scaleGapMg: integer('scale_gap_mg').notNull().default(300),
    purityPpt: integer('purity_ppt').notNull().default(916),
    wastageIsWage: boolean('wastage_is_wage').notNull().default(false),
    /** He asked for receipts as a voice note in his language too, not only as text. */
    voiceReceipts: boolean('voice_receipts').notNull().default(false),
    createdAt: created(),
    /** Under 18: nothing is issued or confirmed until the guardian agrees (DPDP verifiable parental consent). */
    under18: boolean('under_18').notNull().default(false),
    guardianName: text('guardian_name'),
    guardianWhatsapp: text('guardian_whatsapp'),
    guardianStatus: text('guardian_status', { enum: ['pending', 'confirmed', 'refused'] }),
    guardianDecidedAt: timestamp('guardian_decided_at', { withTimezone: true }),
    guardianLastInboundAt: timestamp('guardian_last_inbound_at', { withTimezone: true }),
    guardianOptInStatus: text('guardian_opt_in_status', { enum: ['in', 'out'] }),
    guardianOptInPhone: text('guardian_opt_in_phone'),
    /** WhatsApp opt-in, valid only for the number in opt_in_phone. The words shown are in privacy_acks. */
    optInStatus: text('opt_in_status', { enum: ['in', 'out'] }),
    optInPhone: text('opt_in_phone'),
    optInAt: timestamp('opt_in_at', { withTimezone: true }),
    optInChannel: text('opt_in_channel'),
    optInVersion: text('opt_in_version'),
    /** The privacy notice version this person last read. */
    noticeVersion: text('notice_version'),
    noticeAt: timestamp('notice_at', { withTimezone: true }),
    /** Opens the 24-hour WhatsApp service window. */
    lastInboundAt: timestamp('last_inbound_at', { withTimezone: true }),
    /** How far apart two touch tests of the same gold may be before a return is flagged (basis points). */
    touchToleranceBp: integer('touch_tolerance_bp').notNull().default(40),
    /** Touch-based settlement: returns are credited at this touch whatever the test says. Null: tested touch. */
    creditTouchBp: integer('credit_touch_bp'),
    /** Wastage allowed per item type (stone_set, kundan, enamel), when it differs from the usual one. */
    wastageByTypeBp: jsonb('wastage_by_type_bp').$type<Partial<Record<'plain' | 'stone_set' | 'kundan' | 'enamel', number>>>(),
    /** Labour per gram of silver. Null: none agreed yet, so silver lots carry no labour (never the gold rate). */
    silverLabourPaisePerGram: integer('silver_labour_paise_per_gram'),
  },
  (t) => [
    index('parties_workshop_type').on(t.workshopId, t.type),
    check('parties_silver_labour_not_negative', sql`${t.silverLabourPaisePerGram} IS NULL OR ${t.silverLabourPaisePerGram} >= 0`),
  ],
);

export const orders = pgTable('orders', {
  id: text('id').primaryKey(),
  workshopId: text('workshop_id').notNull().references(() => workshops.id),
  shopId: text('shop_id').notNull().references(() => parties.id),
  ref: text('ref').notNull(),
  occasionDate: text('occasion_date'),
  status: text('status', { enum: ['open', 'closed'] }).notNull().default('open'),
  createdAt: created(),
});

export const orderLines = pgTable('order_lines', {
  id: text('id').primaryKey(),
  orderId: text('order_id').notNull().references(() => orders.id),
  item: text('item').notNull(),
  qty: integer('qty').notNull().default(1),
  unit: text('unit', { enum: ['piece', 'pair', 'set'] }).notNull().default('piece'),
  targetWeightMg: integer('target_weight_mg'),
});

export const lots = pgTable(
  'lots',
  {
    id: text('id').primaryKey(),
    workshopId: text('workshop_id').notNull().references(() => workshops.id),
    orderId: text('order_id').references(() => orders.id),
    karigarId: text('karigar_id').notNull().references(() => parties.id),
    ref: text('ref').notNull(),
    item: text('item').notNull(),
    metal: text('metal', { enum: ['gold', 'silver'] }).notNull().default('gold'),
    purityPpt: integer('purity_ppt').notNull(),
    occasionDate: text('occasion_date'),
    dueDate: text('due_date'),
    reportedDone: boolean('reported_done').notNull().default(false),
    /** Terms agreed when the lot was issued. A later change to the person's terms does not reach back. */
    wastageBp: integer('wastage_bp'),
    labourPaisePerGram: integer('labour_paise_per_gram'),
    /** Working days he was given when the lot was issued (due date minus issue day). Away days are measured against it. */
    workDays: integer('work_days'),
    status: text('status', { enum: ['open', 'closed'] }).notNull().default('open'),
    createdAt: created(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    /** Plain work, or work whose returned pieces carry stones, kundan or enamel. */
    itemType: text('item_type', { enum: ['plain', 'stone_set', 'kundan', 'enamel'] }).notNull().default('plain'),
    /** The lot's touch in basis points (9170 = 91.70). A weighing with no touch of its own counts at this. */
    touchBp: integer('touch_bp'),
    /** Touch-based settlement agreed when the lot was issued: returns credited at this touch. */
    creditTouchBp: integer('credit_touch_bp'),
    /** A silver lot's labour per gram, agreed when it was issued. Null: the person's silver rate at settlement, if any. */
    silverLabourPaisePerGram: integer('silver_labour_paise_per_gram'),
  },
  (t) => [index('lots_workshop_status').on(t.workshopId, t.status), index('lots_karigar').on(t.karigarId)],
);

export const weighings = pgTable(
  'weighings',
  {
    id: text('id').primaryKey(),
    workshopId: text('workshop_id').notNull().references(() => workshops.id),
    lotId: text('lot_id').notNull().references(() => lots.id),
    clientId: text('client_id').notNull(),
    direction: text('direction', { enum: ['issue', 'return', 'deliver', 'metal_in'] }).notNull(),
    kind: text('kind', { enum: ['piece', 'scrap', 'metal'] }).notNull().default('piece'),
    weightMg: integer('weight_mg'),
    phoneReading: text('phone_reading'),
    cloudReading: text('cloud_reading'),
    photoKey: text('photo_key').notNull(),
    photoHash: text('photo_hash').notNull(),
    capturedAt: timestamp('captured_at', { withTimezone: true }).notNull(),
    status: text('status', { enum: ['blocked', 'pending', 'locked', 'disputed'] }).notNull(),
    findings: jsonb('findings').notNull().default(sql`'[]'::jsonb`),
    createdBy: text('created_by'),
    createdAt: created(),
    lockedAt: timestamp('locked_at', { withTimezone: true }),
    /** Touch tested on this weighing (basis points). Null: the lot's touch. */
    touchBp: integer('touch_bp'),
    /** Photo of the testing slip, and its SHA-256. */
    slipKey: text('slip_key'),
    slipHash: text('slip_hash'),
    /** Stones handed over with an issue, or set in a returned piece (net gold = weight - stones). */
    stoneCount: integer('stone_count'),
    stoneMg: integer('stone_mg'),
  },
  (t) => [
    uniqueIndex('weighings_client').on(t.workshopId, t.clientId),
    index('weighings_photo_hash').on(t.photoHash),
    index('weighings_lot').on(t.lotId),
  ],
);

/** A signature on one thing: a weighing or a money entry (exactly one of the two ids is set). */
export const confirmations = pgTable(
  'confirmations',
  {
    id: text('id').primaryKey(),
    weighingId: text('weighing_id').references(() => weighings.id),
    moneyEntryId: text('money_entry_id').references((): AnyPgColumn => moneyEntries.id),
    partyId: text('party_id').references(() => parties.id),
    userId: text('user_id').references(() => users.id),
    side: text('side', { enum: ['giver', 'receiver'] }).notNull(),
    via: text('via', { enum: ['app', 'whatsapp', 'link', 'bench', 'voice', 'demo'] }).notNull(),
    decision: text('decision', { enum: ['ok', 'problem'] }).notNull(),
    note: text('note'),
    createdAt: created(),
  },
  (t) => [check('confirmations_one_subject', sql`num_nonnulls(${t.weighingId}, ${t.moneyEntryId}) = 1`)],
);

/** One hash chain per workshop. seq is gapless; hash covers prevHash, seq and payload. */
export const events = pgTable(
  'events',
  {
    workshopId: text('workshop_id').notNull().references(() => workshops.id),
    seq: integer('seq').notNull(),
    type: text('type').notNull(),
    lotId: text('lot_id'),
    payload: jsonb('payload').notNull(),
    prevHash: text('prev_hash').notNull(),
    hash: text('hash').notNull(),
    createdAt: created(),
  },
  (t) => [primaryKey({ columns: [t.workshopId, t.seq] }), index('events_lot').on(t.lotId)],
);

export const disputes = pgTable('disputes', {
  id: text('id').primaryKey(),
  workshopId: text('workshop_id').notNull().references(() => workshops.id),
  weighingId: text('weighing_id').notNull().references(() => weighings.id),
  openedBy: text('opened_by').notNull(),
  reason: text('reason').notNull(),
  stage: text('stage', { enum: ['scale_gap', 'third_scale', 'assay', 'neutral_person', 'closed'] }).notNull().default('scale_gap'),
  outcome: text('outcome'),
  createdAt: created(),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  /** weight: the numbers on two scales differ. touch: the purity tests differ. */
  kind: text('kind', { enum: ['weight', 'touch'] }).notNull().default('weight'),
  /** Melt and fire assay: the centre both sides named, and its result. */
  assayCentre: text('assay_centre'),
  assayTouchBp: integer('assay_touch_bp'),
  assayNote: text('assay_note'),
  assayAt: timestamp('assay_at', { withTimezone: true }),
  /** What both agreed when the dispute closed: a new weighing the karigar confirms. The disputed one is never changed. */
  correctionWeighingId: text('correction_weighing_id').references((): AnyPgColumn => weighings.id),
});

export const agentActions = pgTable(
  'agent_actions',
  {
    id: text('id').primaryKey(),
    workshopId: text('workshop_id').notNull().references(() => workshops.id),
    kind: text('kind', {
      enum: ['reminder', 'replan', 'settlement', 'challan', 'labour_bill', 'sale_bill', 'payment_match', 'alert'],
    }).notNull(),
    lotId: text('lot_id'),
    partyId: text('party_id'),
    title: text('title').notNull(),
    body: text('body').notNull(),
    reason: text('reason'),
    data: jsonb('data').notNull().default(sql`'{}'::jsonb`),
    /** resolved: what it was about was decided elsewhere (he said OK, the guardian agreed), so it left Needs you. */
    status: text('status', { enum: ['pending', 'approved', 'rejected', 'sent', 'resolved'] }).notNull().default('pending'),
    source: text('source', { enum: ['lyzr', 'simulated', 'rule'] }).notNull(),
    model: text('model'),
    confidence: integer('confidence'),
    createdAt: created(),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decidedBy: text('decided_by'),
    /** Why it was resolved, in plain words ("Confirmed by both sides. The weight is locked."). */
    resolvedWhy: text('resolved_why'),
  },
  (t) => [index('agent_actions_status').on(t.workshopId, t.status)],
);

export const documents = pgTable('documents', {
  id: text('id').primaryKey(),
  workshopId: text('workshop_id').notNull().references(() => workshops.id),
  lotId: text('lot_id'),
  kind: text('kind', { enum: ['challan', 'labour_bill', 'sale_bill', 'statement'] }).notNull(),
  number: text('number').notNull(),
  data: jsonb('data').notNull(),
  fileKey: text('file_key'),
  status: text('status', { enum: ['draft', 'approved', 'sent'] }).notNull().default('draft'),
  createdAt: created(),
});

export const payments = pgTable('payments', {
  id: text('id').primaryKey(),
  workshopId: text('workshop_id').notNull().references(() => workshops.id),
  partyId: text('party_id'),
  amountPaise: bigint('amount_paise', { mode: 'number' }).notNull(),
  sourceText: text('source_text').notNull(),
  matchedDocumentId: text('matched_document_id'),
  simulated: boolean('simulated').notNull().default(true),
  createdAt: created(),
});

export const consents = pgTable('consents', {
  id: text('id').primaryKey(),
  partyId: text('party_id').notNull().references(() => parties.id),
  viewer: text('viewer').notNull(),
  until: text('until').notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: created(),
  /** The share words shown when he agreed: language, version and SHA-256. */
  lang: text('lang'),
  textVersion: text('text_version'),
  textSha256: text('text_sha256'),
});

export const messages = pgTable('messages', {
  id: text('id').primaryKey(),
  workshopId: text('workshop_id').notNull().references(() => workshops.id),
  partyId: text('party_id'),
  weighingId: text('weighing_id'),
  direction: text('direction', { enum: ['out', 'in'] }).notNull(),
  channel: text('channel', { enum: ['whatsapp', 'sms', 'simulated'] }).notNull(),
  body: text('body').notNull(),
  /** text, or voice: a spoken note whose words are in body. */
  kind: text('kind', { enum: ['text', 'voice'] }).notNull().default('text'),
  providerId: text('provider_id'),
  status: text('status').notNull().default('queued'),
  createdAt: created(),
  /** Meta's pricing category: utility (template) or service (free-form in the 24-hour window). Null: not charged. */
  category: text('category', { enum: ['utility', 'service'] }),
  /** Why it was sent: confirm_weighing, reminder, receipt, read_back, notice, guardian_consent, ... */
  purpose: text('purpose'),
  template: text('template'),
  lotId: text('lot_id'),
  inReplyTo: text('in_reply_to'),
  /** self, or guardian when the message went to a minor's guardian. */
  recipient: text('recipient', { enum: ['self', 'guardian'] }).notNull().default('self'),
  /** An inbound voice note kept as evidence in the FileStore, with its SHA-256. */
  mediaKey: text('media_key'),
  mediaSha256: text('media_sha256'),
  mediaMime: text('media_mime'),
  mediaBytes: integer('media_bytes'),
});

/** Every model call, for the audit trail and debugging. */
export const aiCalls = pgTable('ai_calls', {
  id: text('id').primaryKey(),
  workshopId: text('workshop_id'),
  purpose: text('purpose').notNull(),
  provider: text('provider').notNull(),
  model: text('model').notNull(),
  input: jsonb('input').notNull(),
  output: jsonb('output'),
  latencyMs: integer('latency_ms'),
  ok: boolean('ok').notNull(),
  error: text('error'),
  createdAt: created(),
});

/** A karigar's settlement for a set of lots. The owner approves it first, then the karigar approves or questions it. */
export const settlements = pgTable('settlements', {
  id: text('id').primaryKey(),
  workshopId: text('workshop_id').notNull().references(() => workshops.id),
  partyId: text('party_id').notNull().references(() => parties.id),
  lotIds: jsonb('lot_ids').notNull(),
  data: jsonb('data').notNull(),
  labourPaise: bigint('labour_paise', { mode: 'number' }).notNull(),
  status: text('status', { enum: ['draft', 'sent', 'approved', 'questioned'] }).notNull().default('draft'),
  karigarNote: text('karigar_note'),
  createdAt: created(),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
});

/**
 * Money given to a karigar: a weekly advance or a part payment before a settlement (taken off his
 * labour at settlement, line by line), or a payment against a settlement he approved (never taken off,
 * it pays the settlement). Like a weighing each waits for his OK, and only a locked one counts.
 */
export const moneyEntries = pgTable(
  'money_entries',
  {
    id: text('id').primaryKey(),
    workshopId: text('workshop_id').notNull().references(() => workshops.id),
    partyId: text('party_id').notNull().references(() => parties.id),
    /** Made on the phone so a retry from the offline queue returns the first entry. */
    clientId: text('client_id'),
    kind: text('kind', { enum: ['advance', 'part_payment', 'payment'] }).notNull(),
    amountPaise: bigint('amount_paise', { mode: 'number' }).notNull(),
    /** The day the money changed hands, YYYY-MM-DD. */
    date: text('date').notNull(),
    note: text('note'),
    status: text('status', { enum: ['pending', 'locked', 'disputed'] }).notNull().default('pending'),
    disputeNote: text('dispute_note'),
    createdBy: text('created_by'),
    createdAt: created(),
    lockedAt: timestamp('locked_at', { withTimezone: true }),
    /** A payment: the approved settlement it pays, how (cash, bank_transfer, upi), the bank or UPI reference, and TDS taken off as written. */
    settlementId: text('settlement_id').references((): AnyPgColumn => settlements.id),
    mode: text('mode', { enum: ['cash', 'bank_transfer', 'upi'] }),
    reference: text('reference'),
    tdsPaise: bigint('tds_paise', { mode: 'number' }),
  },
  (t) => [
    uniqueIndex('money_entries_client').on(t.workshopId, t.clientId),
    index('money_entries_party').on(t.partyId, t.status),
    index('money_entries_settlement').on(t.settlementId),
    check('money_entries_amount_positive', sql`${t.amountPaise} > 0`),
    check('money_entries_payment_shape', sql`((${t.kind} = 'payment') = (${t.settlementId} IS NOT NULL)) AND ((${t.kind} = 'payment') = (${t.mode} IS NOT NULL))`),
    check('money_entries_tds_not_negative', sql`${t.tdsPaise} IS NULL OR ${t.tdsPaise} >= 0`),
  ],
);

/** A proposed WhatsApp number. It takes effect when he confirms from the old number or at the bench, or when the owner forces it with a reason. */
export const numberChanges = pgTable(
  'number_changes',
  {
    id: text('id').primaryKey(),
    workshopId: text('workshop_id').notNull().references(() => workshops.id),
    partyId: text('party_id').notNull().references(() => parties.id),
    fromNumber: text('from_number'),
    toNumber: text('to_number'),
    status: text('status', { enum: ['pending', 'confirmed', 'refused', 'forced', 'cancelled'] }).notNull().default('pending'),
    via: text('via', { enum: ['whatsapp', 'bench', 'forced', 'first', 'demo'] }),
    reason: text('reason'),
    requestedBy: text('requested_by'),
    createdAt: created(),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
  },
  (t) => [index('number_changes_party').on(t.partyId, t.status)],
);

/**
 * Days a karigar is away (a home trip, a festival). He sets them himself, or the owner enters them and
 * he confirms with a tap. There is no reason column on purpose: the workshop sees only "away" and the dates.
 * The Planner counts only confirmed periods.
 */
export const awayPeriods = pgTable(
  'away_periods',
  {
    id: text('id').primaryKey(),
    workshopId: text('workshop_id').notNull().references(() => workshops.id),
    partyId: text('party_id').notNull().references(() => parties.id),
    fromDate: text('from_date').notNull(),
    toDate: text('to_date').notNull(),
    status: text('status', { enum: ['proposed', 'confirmed', 'cancelled'] }).notNull(),
    setBy: text('set_by', { enum: ['karigar', 'owner'] }).notNull(),
    createdBy: text('created_by'),
    createdAt: created(),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  },
  (t) => [index('away_periods_party').on(t.workshopId, t.partyId)],
);

/** A trip to a hallmarking centre: what went, when it left, when it came back, and the centre's receipt. */
export const hallmarkTrips = pgTable(
  'hallmark_trips',
  {
    id: text('id').primaryKey(),
    workshopId: text('workshop_id').notNull().references(() => workshops.id),
    centre: text('centre').notNull(),
    lotId: text('lot_id').references(() => lots.id),
    pieces: integer('pieces'),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull(),
    receivedAt: timestamp('received_at', { withTimezone: true }),
    receiptPhotoKey: text('receipt_photo_key'),
    receiptPhotoHash: text('receipt_photo_hash'),
    createdBy: text('created_by'),
    createdAt: created(),
    // Grams (migration 0009_hallmark_unify): while a trip is out its weight counts as gold entrusted for
    // hallmarking in the Trade Circular 1/2025 record. Null on trips entered without a weight.
    metal: text('metal', { enum: ['gold', 'silver'] }).notNull().default('gold'),
    purityPpt: integer('purity_ppt'),
    sentMg: integer('sent_mg'),
    backMg: integer('back_mg'),
    challanNumber: text('challan_number'),
  },
  (t) => [index('hallmark_trips_workshop').on(t.workshopId, t.sentAt), index('hallmark_trips_lot').on(t.lotId)],
);

// Papers: rates and HUIDs (migration 0006_papers_huid; trips are hallmark_trips since 0009).

/** The owner's own rate for the day (no outside price feed) and the workshop's PIN code, for the e-way check and bills. */
export const workshopPaperSettings = pgTable('workshop_paper_settings', {
  workshopId: text('workshop_id').primaryKey().references(() => workshops.id, { onDelete: 'cascade' }),
  pinCode: text('pin_code'),
  goldRatePaisePerGram: integer('gold_rate_paise_per_gram'),
  goldRatePurityPpt: integer('gold_rate_purity_ppt').notNull().default(916),
  silverRatePaisePerGram: integer('silver_rate_paise_per_gram'),
  silverRatePurityPpt: integer('silver_rate_purity_ppt').notNull().default(999),
  rateDate: text('rate_date'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** One hallmarked article: its HUID from the centre's receipt (with the receipt photo), its lot and its status. */
export const huids = pgTable(
  'huids',
  {
    id: text('id').primaryKey(),
    workshopId: text('workshop_id').notNull().references(() => workshops.id, { onDelete: 'cascade' }),
    lotId: text('lot_id').notNull().references(() => lots.id, { onDelete: 'cascade' }),
    tripId: text('trip_id').references(() => hallmarkTrips.id, { onDelete: 'set null' }),
    huid: text('huid').notNull(),
    metal: text('metal', { enum: ['gold', 'silver'] }).notNull().default('gold'),
    purityPpt: integer('purity_ppt').notNull(),
    article: text('article').notNull(),
    weightMg: integer('weight_mg'),
    centre: text('centre'),
    receiptPhotoKey: text('receipt_photo_key'),
    receiptPhotoSha256: text('receipt_photo_sha256'),
    status: text('status', { enum: ['in_stock', 'sold', 'melted', 'returned'] }).notNull().default('in_stock'),
    soldTo: text('sold_to', { enum: ['consumer', 'jeweller'] }),
    documentId: text('document_id'),
    statusAt: timestamp('status_at', { withTimezone: true }),
    createdBy: text('created_by'),
    createdAt: created(),
  },
  (t) => [uniqueIndex('huids_workshop_huid').on(t.workshopId, t.huid), index('huids_lot').on(t.lotId)],
);

/**
 * Every text a person was shown and what they did with it: the privacy notice read, a WhatsApp
 * opt-in or opt-out, a guardian's consent, a record share. Stores the exact words and their SHA-256.
 */
export const privacyAcks = pgTable(
  'privacy_acks',
  {
    id: text('id').primaryKey(),
    workshopId: text('workshop_id').notNull().references(() => workshops.id),
    partyId: text('party_id').notNull().references(() => parties.id),
    kind: text('kind', { enum: ['notice', 'whatsapp', 'guardian', 'share'] }).notNull(),
    subject: text('subject', { enum: ['self', 'guardian'] }).notNull().default('self'),
    decision: text('decision', { enum: ['read', 'agreed', 'refused', 'withdrawn'] }).notNull(),
    version: text('version').notNull(),
    lang: text('lang').notNull(),
    text: text('text').notNull(),
    textSha256: text('text_sha256').notNull(),
    channel: text('channel', { enum: ['link', 'whatsapp', 'bench', 'in_person', 'paper', 'demo'] }).notNull(),
    /** For WhatsApp opt-ins: the number the agreement was given on. */
    phone: text('phone'),
    createdAt: created(),
  },
  (t) => [index('privacy_acks_party').on(t.partyId)],
);

/** A complaint (DPDP grievance). The workshop must answer within 90 days. */
export const grievances = pgTable(
  'grievances',
  {
    id: text('id').primaryKey(),
    workshopId: text('workshop_id').notNull().references(() => workshops.id),
    partyId: text('party_id').notNull().references(() => parties.id),
    lotId: text('lot_id'),
    text: text('text').notNull(),
    via: text('via', { enum: ['link', 'whatsapp', 'voice', 'in_person'] }).notNull(),
    messageId: text('message_id'),
    status: text('status', { enum: ['open', 'answered'] }).notNull().default('open'),
    dueDate: text('due_date').notNull(),
    answer: text('answer'),
    answeredAt: timestamp('answered_at', { withTimezone: true }),
    answeredBy: text('answered_by'),
    createdAt: created(),
  },
  (t) => [index('grievances_workshop_status').on(t.workshopId, t.status)],
);
