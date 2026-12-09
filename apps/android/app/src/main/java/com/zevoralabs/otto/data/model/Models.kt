package com.zevoralabs.otto.data.model

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/*
 * Shapes from docs/engineering/API.md (v1). The app never computes with these values:
 * weights stay strings with three decimals ("62.000"), money stays paise or the API's text.
 * Fields the contract does not pin down (plan, confirmations, event payloads, the reason behind
 * an Otto AI draft) are read leniently so a richer API response never breaks the app.
 */

// Auth

@Serializable
data class LoginRequest(val phone: String, val password: String)

@Serializable
data class User(
    val id: String,
    val name: String,
    val role: String,
    val workshopId: String,
    val language: String = "en",
)

@Serializable
data class LoginResponse(val accessToken: String, val user: User)

// Workshop

/** The scale the Checker uses for every new weighing: decimals on the display and capacity in mg. */
@Serializable
data class WorkshopScale(val decimals: Int = 3, val capacityMg: Long = 6_000_000)

/** GET /workshop. Details for papers, and the scale profile. */
@Serializable
data class Workshop(
    val id: String,
    val name: String,
    val gstin: String? = null,
    val pan: String? = null,
    val address: String? = null,
    val stateCode: String? = null,
    val invoicePrefix: String? = null,
    val isDemo: Boolean = false,
    val scale: WorkshopScale = WorkshopScale(),
)

/** PATCH /workshop (owner only). Null fields are left out of the body, so they stay as they are. */
@Serializable
data class WorkshopPatch(val name: String? = null, val scale: WorkshopScale? = null)

// Parties

object PartyType {
    const val KARIGAR = "karigar"
    const val SHOP = "shop"
    const val SPECIALIST = "specialist"
    val all = listOf(KARIGAR, SHOP, SPECIALIST)
}

@Serializable
data class Terms(
    val wastageBp: Int,
    val labourPaisePerGram: Long,
    val paymentDays: Int,
    val whoHallmarks: String,
    val scaleGapMg: Int,
    val purityPpt: Int,
    /** Labour per gram of silver, paise. Null: none agreed, so silver lots carry no labour (never the gold rate). */
    val silverLabourPaisePerGram: Long? = null,
)

@Serializable
data class Balance(
    val heldFine: String,
    val issuedFine: String? = null,
    val returnedFine: String? = null,
)

@Serializable
data class Party(
    val id: String,
    val name: String,
    val type: String,
    val language: String = "en",
    val whatsapp: String = "",
    val terms: Terms? = null,
    val balance: Balance? = null,
    // Trust (see Trust.kt). Defaults keep older responses decoding.
    val under18: Boolean = false,
    val guardian: Guardian? = null,
    val whatsappOptIn: WhatsAppOptIn = WhatsAppOptIn(),
    val notice: NoticeState = NoticeState(),
    /** Last message from them plus 24 hours, while that window is still open. */
    val windowOpenUntil: String? = null,
    /** Silver account, kept apart from gold. Null when the person has no silver lots. */
    val silver: Balance? = null,
    /** He asked for receipts as a voice note in his language too. Older servers leave it out. */
    val voiceReceipts: Boolean = false,
)

@Serializable
data class NewParty(
    val name: String,
    val type: String,
    val language: String,
    val whatsapp: String,
    val terms: Terms,
    val under18: Boolean = false,
    /** Required when [under18]. */
    val guardian: NewGuardian? = null,
    /** Sent only when the person agreed to WhatsApp messages. */
    val optIn: OptInChoice? = null,
    /** Sent only when the owner showed them the privacy notice in their language. */
    val noticeShown: NoticeShown? = null,
)

@Serializable
data class PartyRef(val id: String, val name: String)

/** The lot a weighing belongs to, as GET /weighings sends it. */
@Serializable
data class LotRef(val id: String, val ref: String = "", val item: String = "")

// Orders and lots

@Serializable
data class OrderLine(val item: String, val qty: Int, val unit: String, val targetWeight: String? = null)

@Serializable
data class NewOrder(
    val shopId: String,
    val ref: String,
    val occasionDate: String? = null,
    val lines: List<OrderLine>,
)

@Serializable
data class Order(
    val id: String,
    val shopId: String? = null,
    val ref: String = "",
    val occasionDate: String? = null,
)

@Serializable
data class NewLot(
    val orderId: String? = null,
    val karigarId: String,
    val item: String,
    val metal: String,
    val purityPpt: Int,
    val dueDate: String? = null,
    /** plain, stone_set, kundan or enamel. */
    val itemType: String = ItemType.PLAIN,
    /** The touch the metal is given out at, "91.70". Absent: the purity. */
    val touch: String? = null,
)

/** Set only once the lot is closed: issued = piece + scrap + loss, worked out by the API. */
@Serializable
data class Loss(
    val issued: String? = null,
    val piece: String? = null,
    val scrap: String? = null,
    val loss: String,
    val lossBp: Int = 0,
    val verdict: String = "",
)

/** While a lot is open: what has come back so far. */
@Serializable
data class ReturnedSoFar(val piece: String = "0.000", val scrap: String = "0.000")

/** Dates the API's planner worked back from the occasion (planner.ts `Plan`). */
@Serializable
data class Plan(
    val occasion: String? = null,
    val fitting: String? = null,
    val hallmarkFrom: String? = null,
    val dueFromKarigar: String? = null,
    /** The hallmarking days the plan used: a centre's measured turnaround, or the fixed allowance. */
    val hallmark: HallmarkPlan? = null,
)

@Serializable
data class Lot(
    val id: String,
    val ref: String,
    val karigar: PartyRef,
    val item: String,
    val metal: String,
    val purityPpt: Int,
    val occasionDate: String? = null,
    val dueDate: String? = null,
    val status: String,
    val issued: String = "0.000",
    val returned: String = "0.000",
    /** Null until the lot is closed. */
    val loss: Loss? = null,
    /** Null once the lot is closed. */
    val returnedSoFar: ReturnedSoFar? = null,
    val risk: String = Risk.ON_TRACK,
    /** Present on GET /lots/:id only. */
    val weighings: List<Weighing> = emptyList(),
    /** Present on GET /lots/:id when the lot belongs to an order with an occasion date. */
    val plan: Plan? = null,
    val itemType: String = ItemType.PLAIN,
    /** The touch the metal was given out at, "91.70". */
    val touch: String? = null,
    /** Touch-based settlement: returned pieces credited at this touch. */
    val creditTouch: String? = null,
    /** Returned pieces with stones: gross, stones and net gold, worked out by the API. */
    val stones: LotStones? = null,
    /** Fine metal given, back and still out, each weighing at its own touch. */
    val fine: LotFine? = null,
    /** GET /lots/:id: touch given out against the lowest touch tested on a returned piece. */
    val touchCheck: TouchCheck? = null,
    /** Set when the karigar's away days push this lot past its due date. Only dates, never why. */
    val away: LotAway? = null,
)

object Risk {
    const val ON_TRACK = "on_track"
    const val WATCH = "watch"
    const val LATE = "late"
}

/** One event of the workshop's hash chain. A lot's events are a slice of it, so `seq` has gaps. */
@Serializable
data class ChainedEvent(
    val seq: Long,
    val prevHash: String,
    val hash: String,
    /** `{ type, lotId, data, at }` */
    val payload: JsonElement? = null,
    val type: String? = null,
    val lotId: String? = null,
    val createdAt: String? = null,
)

/** Covers the whole workshop chain: `{ ok, length }` or `{ ok: false, brokenAtSeq, reason }`. */
@Serializable
data class ChainVerify(
    val ok: Boolean,
    val length: Int? = null,
    val brokenAtSeq: Long? = null,
    val reason: String? = null,
)

@Serializable
data class LotEvents(val events: List<ChainedEvent>, val verify: ChainVerify)

// Weighings

object Direction {
    const val ISSUE = "issue"
    const val RETURN = "return"
    const val DELIVER = "deliver"
    const val METAL_IN = "metal_in"
}

object Kind {
    const val PIECE = "piece"
    const val SCRAP = "scrap"
    const val METAL = "metal"
}

object WeighingStatus {
    const val BLOCKED = "blocked"
    const val PENDING = "pending"
    const val LOCKED = "locked"
    const val DISPUTED = "disputed"
}

/** The `data` part of the multipart POST /weighings. */
@Serializable
data class WeighingData(
    val lotId: String,
    val direction: String,
    val kind: String,
    val phoneReading: String,
    val photoHash: String,
    val capturedAt: String,
    val clientId: String,
    /** Touch from the testing slip, "91.70". Omitted when not tested (the lot's touch counts). */
    val touch: String? = null,
    /** Stones handed over with the gold, or set in a returned piece. */
    val stoneCount: Int? = null,
    val stoneCarats: String? = null,
)

@Serializable
data class Finding(val code: String, val severity: String, val message: String = "")

@Serializable
data class Check(val ok: Boolean, val findings: List<Finding> = emptyList())

/** Which cloud model gave the second reading. */
@Serializable
data class CloudInfo(
    val model: String? = null,
    val simulated: Boolean = false,
    val confidence: JsonPrimitive? = null,
)

/** One side's answer: `side` giver or receiver, `via` app, whatsapp, link, bench, voice or demo. */
@Serializable
data class Confirmation(
    val side: String? = null,
    val via: String? = null,
    val decision: String? = null,
    val at: String? = null,
)

@Serializable
data class Weighing(
    val id: String,
    /** Missing inside GET /lots/:id, where every weighing belongs to that lot. */
    val lotId: String = "",
    val direction: String,
    val kind: String,
    val weight: String? = null,
    val phoneReading: String? = null,
    val cloudReading: String? = null,
    val cloud: CloudInfo? = null,
    val photoUrl: String? = null,
    val status: String,
    val check: Check? = null,
    /** GET /lots/:id lists findings directly instead of inside `check`. */
    val findings: List<Finding> = emptyList(),
    val confirmations: List<Confirmation> = emptyList(),
    val replayed: Boolean = false,
    val createdAt: String? = null,
    val lockedAt: String? = null,
    /** GET /weighings (recent) only. */
    val lot: LotRef? = null,
    /** GET /weighings (recent) only: the lot's karigar. */
    val karigar: PartyRef? = null,
    val touch: TouchInfo? = null,
    val stones: Stones? = null,
    /** Gross on the scale; net is the gold in it (a returned piece without its stones); fine at its touch. */
    val gross: String? = null,
    val net: String? = null,
    val fine: String? = null,
) {
    val allFindings: List<Finding> get() = check?.findings ?: findings

    /** A confirmation that stood in for a real tap (demo) or a cloud reading that was simulated. */
    val simulated: Boolean get() = cloud?.simulated == true || confirmations.any { it.via == "demo" }
}

// Board

@Serializable
data class BoardTotals(
    val heldFine: String,
    val openLots: Int = 0,
    val atRisk: Int = 0,
    val owedPaise: Long = 0,
    /** Pending Otto AI drafts. */
    val needsYou: Int? = null,
    /** Fine silver out, never added into [heldFine]. Null when there are no silver lots. */
    val heldFineSilver: String? = null,
)

/** A line in Needs you. A `dispute` alert names the dispute, so it opens straight on it. */
@Serializable
data class BoardAlert(
    val kind: String = "",
    val lotId: String? = null,
    val text: String = "",
    val disputeId: String? = null,
    val partyId: String? = null,
)

@Serializable
data class BoardKarigar(
    val party: PartyRef,
    val heldFine: String,
    val openLots: Int = 0,
    val nextDue: String? = null,
    val risk: String = Risk.ON_TRACK,
    val owedPaise: Long = 0,
    val lossVerdict: String? = null,
    val heldFineSilver: String? = null,
)

@Serializable
data class Board(
    val totals: BoardTotals,
    val karigars: List<BoardKarigar> = emptyList(),
    val lots: List<Lot> = emptyList(),
    val alerts: List<BoardAlert> = emptyList(),
)

// Otto AI approval queue

@Serializable
data class AgentAction(
    val id: String,
    val kind: String,
    val lotId: String? = null,
    val partyId: String? = null,
    val title: String,
    val body: String,
    /** Why Otto AI suggested it. */
    val reason: String? = null,
    val data: JsonObject? = null,
    val status: String,
    /** lyzr (a model drafted it), rule (plain code) or simulated. */
    val source: String? = null,
    val model: String? = null,
    /** 0 to 100, shown exactly as the API sends it. */
    val confidence: JsonPrimitive? = null,
    val createdAt: String = "",
    val decidedAt: String? = null,
    val decidedBy: String? = null,
    /** Set when it left Needs you on its own: what it was about was decided elsewhere. */
    val resolvedWhy: String? = null,
)

object ActionStatus {
    const val PENDING = "pending"
    /** What it was about was decided elsewhere (he said OK, the guardian agreed), so it left Needs you. */
    const val RESOLVED = "resolved"
}

object ActionSource {
    const val LYZR = "lyzr"
    const val RULE = "rule"
    const val SIMULATED = "simulated"
}

@Serializable
data class ApproveRequest(val editedText: String? = null)

@Serializable
data class RejectRequest(val reason: String? = null)

// Errors

@Serializable
data class ApiErrorBody(val error: ApiErrorDetail)

@Serializable
data class ApiErrorDetail(val code: String, val message: String = "", val details: JsonElement? = null)

// Money given: advances and part payments, signed by the karigar like a weighing

object MoneyKind {
    const val ADVANCE = "advance"
    const val PART_PAYMENT = "part_payment"
    /** Paid against a settlement he approved; never taken off another settlement. */
    const val PAYMENT = "payment"
}

/** How a settlement was paid. */
object PaymentMode {
    const val CASH = "cash"
    const val BANK_TRANSFER = "bank_transfer"
    const val UPI = "upi"
    val all = listOf(CASH, BANK_TRANSFER, UPI)
}

object MoneyStatus {
    const val PENDING = "pending"
    const val LOCKED = "locked"
    const val DISPUTED = "disputed"
}

/** GET /money and POST /money. Amounts are integer paise with the API's rupee text; the app never sums them. */
@Serializable
data class MoneyEntry(
    val id: String,
    val partyId: String,
    val party: PartyRef? = null,
    val kind: String,
    val amountPaise: Long,
    val amountText: String,
    /** The day the money changed hands, YYYY-MM-DD. */
    val date: String,
    val note: String? = null,
    val status: String,
    val disputeNote: String? = null,
    val confirmations: List<Confirmation> = emptyList(),
    val createdAt: String = "",
    val lockedAt: String? = null,
    val replayed: Boolean = false,
    /** A payment: the settlement it pays, how, the bank or UPI reference, and TDS taken off as the owner wrote it. */
    val settlementId: String? = null,
    val mode: String? = null,
    val reference: String? = null,
    val tdsPaise: Long? = null,
    val tdsText: String? = null,
)

/** POST /money. Without a date the API uses today in India. `clientId` makes a retry return the first entry. */
@Serializable
data class NewMoneyEntry(
    val partyId: String,
    val kind: String,
    val amountPaise: Long,
    val note: String? = null,
    val clientId: String? = null,
)

/** One money line in a settlement: always a deduction, so `amountText` carries a minus. */
@Serializable
data class MoneyLine(
    val id: String,
    val kind: String,
    val date: String,
    val amountPaise: Long,
    val amountText: String,
    val label: String = "",
)

@Serializable
data class SettlementMoney(
    val lines: List<MoneyLine> = emptyList(),
    val deductedPaise: Long = 0,
    val deducted: String = "",
    val waiting: List<MoneyLine> = emptyList(),
    val disputed: List<MoneyLine> = emptyList(),
)

@Serializable
data class SettlementLotLine(
    val ref: String,
    val item: String,
    val piece: String = "0.000",
    val labour: String = "",
    val metal: String = "gold",
    /** The rate it was paid at per gram, or null when no rate was agreed for its metal. */
    val rate: String? = null,
    /** No labour rate agreed for this lot's metal (silver), so it carries no labour until one is set. */
    val labourMissing: Boolean = false,
)

/** GET /settlements/preview?partyId=: what a settlement would pay him today. Saves nothing. */
@Serializable
data class SettlementPreview(
    val lines: List<SettlementLotLine> = emptyList(),
    val labour: String = "",
    val labourPaise: Long = 0,
    val money: SettlementMoney = SettlementMoney(),
    val netPaise: Long = 0,
    val net: String = "",
    /** A silver lot here carries no labour because no silver rate was agreed. */
    val silverLabourMissing: Boolean = false,
)

/** What a settlement he approved has been paid: confirmed payments (TDS included), waiting ones, what is left. */
@Serializable
data class SettlementPayment(
    val paidPaise: Long = 0,
    val paid: String = "",
    val tdsPaise: Long = 0,
    val waitingPaise: Long = 0,
    val waiting: String = "",
    val leftPaise: Long = 0,
    val left: String = "",
    /** The most a new payment (with its TDS) may be. */
    val openPaise: Long = 0,
    val payments: List<MoneyEntry> = emptyList(),
)

/** GET /settlements?partyId=: a settlement as the owner sees it. `payment` is set once he approved it. */
@Serializable
data class Settlement(
    val id: String,
    val partyId: String,
    val status: String,
    val labour: String = "",
    val lines: List<SettlementLotLine> = emptyList(),
    val netPaise: Long = 0,
    val net: String = "",
    val silverLabourMissing: Boolean = false,
    val payment: SettlementPayment? = null,
    val createdAt: String = "",
) {
    companion object {
        const val DRAFT = "draft"
        const val SENT = "sent"
        const val APPROVED = "approved"
        const val QUESTIONED = "questioned"
    }
}

/** POST /settlements/:id/payments. TDS is what the owner took off this payment, as he writes it. */
@Serializable
data class NewPayment(
    val amountPaise: Long,
    val mode: String,
    val reference: String? = null,
    val tdsPaise: Long? = null,
    val clientId: String? = null,
)

// Touch, stones and metals

object ItemType {
    const val PLAIN = "plain"
    const val STONE_SET = "stone_set"
    const val KUNDAN = "kundan"
    const val ENAMEL = "enamel"
    val all = listOf(PLAIN, STONE_SET, KUNDAN, ENAMEL)

    /** Work whose returned pieces carry stones, kundan or enamel that are not gold. */
    fun hasStones(type: String?): Boolean = type != null && type != PLAIN
}

/** A weighing's touch: "91.70", whether it was tested on this weighing, and the slip photo. */
@Serializable
data class TouchInfo(val value: String, val bp: Int = 0, val measured: Boolean = false, val slipUrl: String? = null)

/** Stones on a weighing: count, weight in grams ("1.500") and carats ("7.50"). */
@Serializable
data class Stones(val count: Int? = null, val weight: String = "0.000", val carats: String = "0.00")

@Serializable
data class LotStones(val gross: String, val stones: String, val net: String)

@Serializable
data class LotFine(val issued: String, val returned: String, val out: String)

@Serializable
data class TouchCheck(val issued: String, val returned: String? = null, val tolerance: String = "", val verdict: String? = null)

// Planner: away days and hallmarking (API 0008_planner_trips)

/** How a karigar's confirmed away days bear on a lot: the trip, and when the work is now expected. */
@Serializable
data class LotAway(
    val from: String,
    val to: String,
    val projected: String,
    val lateByDays: Int = 0,
)

object HallmarkSource {
    const val MEASURED = "measured"
    const val DEFAULT = "default"
}

/** Hallmarking days the Planner allows: measured at a centre once it has 3 trips back, else the fixed 3. */
@Serializable
data class HallmarkPlan(
    val centre: String? = null,
    val days: Int = 3,
    val source: String = HallmarkSource.DEFAULT,
    val trips: Int = 0,
    val medianMinutes: Long? = null,
)

object AwayStatus {
    const val PROPOSED = "proposed"
    const val CONFIRMED = "confirmed"
    const val CANCELLED = "cancelled"
}

/** Days a karigar is away. The workshop sees only the dates and who entered them; there is no reason. */
@Serializable
data class AwayPeriod(
    val id: String,
    val partyId: String = "",
    val from: String,
    val to: String,
    val days: Int = 0,
    val status: String = AwayStatus.CONFIRMED,
    /** karigar (he set them) or owner (entered for him; waits for his tap). */
    val setBy: String = "karigar",
    val createdAt: String? = null,
    val confirmedAt: String? = null,
)

@Serializable
data class NewAway(val from: String, val to: String)

/** A lot the away days now push past its due date. */
@Serializable
data class AwayAffected(
    val lotId: String,
    val ref: String = "",
    val item: String = "",
    val dueDate: String? = null,
    val projected: String,
    val lateByDays: Int = 0,
)

/** POST /parties/:id/away and the cancel call. */
@Serializable
data class AwayResult(
    val away: AwayPeriod,
    val affected: List<AwayAffected> = emptyList(),
    val drafted: Int = 0,
)

/** PATCH /parties/:id. Null fields are left out of the body, so they stay as they are. */
@Serializable
data class PartyPatch(val voiceReceipts: Boolean? = null, val terms: TermsPatch? = null)

/** PATCH /parties/:id terms: only the fields sent change, and he is told on WhatsApp. */
@Serializable
data class TermsPatch(val silverLabourPaisePerGram: Long? = null)

/** A trip to a hallmarking centre, with the centre's receipt photo. */
@Serializable
data class HallmarkTrip(
    val id: String,
    val centre: String,
    val lot: LotRef? = null,
    val pieces: Int? = null,
    val sentAt: String,
    val receivedAt: String? = null,
    /** Whole minutes from sent to back; null while it is at the centre. */
    val turnaroundMinutes: Long? = null,
    val receiptPhotoUrl: String? = null,
    val receiptPhotoSha256: String? = null,
    /** Grams on the same trip ("57.300"): sent, back and what the centre kept. Null when it went without a weight. */
    val sent: String? = null,
    val back: String? = null,
    val kept: String? = null,
    val purity: String? = null,
    val challanNumber: String? = null,
)

/** The `data` part of POST /hallmarking/trips. */
@Serializable
data class NewHallmarkTrip(
    val centre: String,
    val lotId: String? = null,
    val pieces: Int? = null,
    val sentAt: String? = null,
    /** Grams sent, "57.300": the trip then counts as gold at the centre until it is weighed back. */
    val weight: String? = null,
)

/** The `data` part of POST /hallmarking/trips/:id/received. */
@Serializable
data class HallmarkReceived(val receivedAt: String? = null, val weight: String? = null)

/** Turnaround at one centre: the median of its last trips, with the count. */
@Serializable
data class CentreTurnaround(
    val centre: String,
    val trips: Int = 0,
    val medianMinutes: Long? = null,
    val days: Int? = null,
    val measured: Boolean = false,
    val atCentre: Int = 0,
    val lastSentAt: String? = null,
    val usedByPlanner: Boolean = false,
)

/** GET /hallmarking/centres. */
@Serializable
data class HallmarkCentres(
    val centres: List<CentreTurnaround> = emptyList(),
    val planner: HallmarkPlan? = null,
    val fallbackDays: Int = 3,
    val minTrips: Int = 3,
    val lastTrips: Int = 10,
)
