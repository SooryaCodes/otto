package com.zevoralabs.otto.data.api

import com.zevoralabs.otto.data.model.NewPayment
import com.zevoralabs.otto.data.model.Settlement
import com.zevoralabs.otto.data.model.AgentAction
import com.zevoralabs.otto.data.model.Board
import com.zevoralabs.otto.data.model.GrievanceState
import com.zevoralabs.otto.data.model.OwnerGrievance
import com.zevoralabs.otto.data.model.ShownText
import com.zevoralabs.otto.data.model.LoginResponse
import com.zevoralabs.otto.data.model.Lot
import com.zevoralabs.otto.data.model.LotEvents
import com.zevoralabs.otto.data.model.MoneyEntry
import com.zevoralabs.otto.data.model.NewMoneyEntry
import com.zevoralabs.otto.data.model.SettlementPreview
import com.zevoralabs.otto.data.model.NewLot
import com.zevoralabs.otto.data.model.NewOrder
import com.zevoralabs.otto.data.model.NewParty
import com.zevoralabs.otto.data.model.Order
import com.zevoralabs.otto.data.model.Party
import com.zevoralabs.otto.data.model.User
import com.zevoralabs.otto.data.model.Weighing
import com.zevoralabs.otto.data.model.WeighingData
import com.zevoralabs.otto.data.model.Workshop
import com.zevoralabs.otto.data.model.WorkshopPatch
import com.zevoralabs.otto.data.model.AwayPeriod
import com.zevoralabs.otto.data.model.AwayResult
import com.zevoralabs.otto.data.model.HallmarkCentres
import com.zevoralabs.otto.data.model.HallmarkTrip
import com.zevoralabs.otto.data.model.NewAway
import com.zevoralabs.otto.data.model.NewHallmarkTrip
import com.zevoralabs.otto.data.model.PartyPatch
import com.zevoralabs.otto.data.model.PrivacyNoticeText
import com.zevoralabs.otto.data.model.Dispute
import com.zevoralabs.otto.data.model.DisputeDetail
import kotlinx.serialization.json.JsonElement

/**
 * Everything the app asks of the Otto API (docs/engineering/API.md). Two implementations:
 * [RetrofitOttoApi] talks to the real server, [com.zevoralabs.otto.data.fake.FakeOttoApi]
 * keeps sample data in memory so every screen works before the API exists.
 *
 * Failures surface as [ApiException] (the server answered with an error) or
 * [OfflineException] (the server could not be reached).
 */
interface OttoApi {
    suspend fun login(phone: String, password: String): LoginResponse
    suspend fun me(): User

    /** POST /demo/session: a session for the sample workshop owner (testing only). */
    suspend fun demoSession(): LoginResponse

    /** GET /workshop: name, paper details and the scale profile. */
    suspend fun workshop(): Workshop

    /** PATCH /workshop (owner only). The Checker uses the new scale for every new weighing. */
    suspend fun updateWorkshop(patch: WorkshopPatch): Workshop

    suspend fun board(): Board

    suspend fun parties(type: String? = null): List<Party>
    suspend fun createParty(party: NewParty): Party

    suspend fun createOrder(order: NewOrder): Order
    suspend fun lots(status: String? = null, karigarId: String? = null): List<Lot>
    suspend fun createLot(lot: NewLot): Lot
    suspend fun lot(id: String): Lot
    suspend fun lotEvents(id: String): LotEvents

    /** POST /lots/:id/close: the loss becomes final. Normally the lot closes when its scrap is confirmed. */
    suspend fun closeLot(id: String): Lot

    /** Multipart POST /weighings. Same `clientId` twice returns the first result. [slipJpeg]: photo of the touch testing slip. */
    suspend fun postWeighing(data: WeighingData, photoJpeg: ByteArray, slipJpeg: ByteArray? = null): Weighing
    suspend fun weighing(id: String): Weighing

    /** GET /weighings: the workshop's recent weighings (or only mine), newest first, with lot and karigar. */
    suspend fun recentWeighings(limit: Int = 20, mine: Boolean = false): List<Weighing>

    suspend fun agentActions(status: String? = "pending"): List<AgentAction>
    suspend fun approveAction(id: String, editedText: String? = null): AgentAction
    suspend fun rejectAction(id: String, reason: String? = null): AgentAction

    // A person's page and the Planner

    /** GET /parties/:id. */
    suspend fun party(id: String): Party

    /** PATCH /parties/:id: only the fields sent change. */
    suspend fun updateParty(id: String, patch: PartyPatch): Party

    /** GET /parties/:id/away: his away days (not the cancelled ones). */
    suspend fun awayFor(partyId: String): List<AwayPeriod>

    /** POST /parties/:id/away: the owner enters dates; they count once he confirms with a tap. */
    suspend fun proposeAway(partyId: String, away: NewAway): AwayResult

    /** POST /parties/:id/away/:awayId/cancel: only dates the owner entered. */
    suspend fun cancelAway(partyId: String, awayId: String): AwayResult

    /** GET /hallmarking/trips, newest first; only this lot's with [lotId]. */
    suspend fun hallmarkTrips(lotId: String? = null): List<HallmarkTrip>

    /** Multipart POST /hallmarking/trips with an optional photo of the centre's receipt. */
    suspend fun sendToHallmarking(trip: NewHallmarkTrip, receiptJpeg: ByteArray? = null): HallmarkTrip

    /** Multipart POST /hallmarking/trips/:id/received with an optional photo of the centre's receipt. */
    suspend fun hallmarkBack(tripId: String, receivedAt: String? = null, receiptJpeg: ByteArray? = null, weight: String? = null): HallmarkTrip

    /** GET /hallmarking/centres: measured turnaround per centre, and what the Planner uses. */
    suspend fun hallmarkCentres(): HallmarkCentres

    /** POST /money: an advance or part payment. It waits for the karigar's OK before it counts. */
    suspend fun recordMoney(entry: NewMoneyEntry): MoneyEntry

    /** GET /money: newest first, for one person or one status (pending: waiting for his OK). */
    suspend fun money(partyId: String? = null, status: String? = null): List<MoneyEntry>

    /** GET /settlements/preview: labour on confirmed returns, less money he signed for, line by line. */
    suspend fun settlementPreview(partyId: String): SettlementPreview

    /** GET /settlements?partyId=: his settlements, newest first; an approved one carries paid and left. */
    suspend fun settlements(partyId: String): List<Settlement>

    /** POST /settlements/:id/payments: cash, bank transfer or UPI against a settlement he approved. Waits for his OK. */
    suspend fun recordPayment(settlementId: String, payment: NewPayment): MoneyEntry
    // Trust

    /** GET /whatsapp/opt-in-words?lang=: the words to show before recording an opt-in in person. */
    suspend fun optInWords(lang: String): ShownText

    /** GET /notice?lang=: the privacy notice in the person's language, to show before recording it in person. */
    suspend fun notice(lang: String): PrivacyNoticeText

    /** POST /parties/:id/notice: the owner showed them the full notice in their language (`in_person` or `paper`). */
    suspend fun noticeShown(partyId: String, channel: String): Party

    /** GET /grievances?status=open|answered: complaints, newest first, with who raised them. */
    suspend fun grievances(status: String? = GrievanceState.OPEN): List<OwnerGrievance>

    /** POST /grievances/:id/answer with 2 to 1000 characters. Stops the clock. */
    suspend fun answerGrievance(id: String, answer: String): OwnerGrievance

    // Disputes and assay

    /** GET /disputes, newest first. [status]: open or closed. */
    suspend fun disputes(status: String? = null, lotId: String? = null, partyId: String? = null): List<Dispute>

    /** GET /disputes/:id: the reading, what each side said, every step, the agreed weighing and what may be done now. */
    suspend fun dispute(id: String): DisputeDetail

    /** POST /disputes/:id/advance: forward only (BAD_STAGE, CLOSED); the assay needs the centre (ASSAY_CENTRE). */
    suspend fun advanceDispute(id: String, stage: String, note: String, assayCentre: String? = null)

    /** POST /disputes/:id/assay: the assay touch, only at the assay step (NOT_AT_ASSAY, BAD_TOUCH). */
    suspend fun recordAssay(id: String, touch: String, note: String? = null)

    /** POST /disputes/:id/close. With an agreed weight or touch, a new weighing waits for his OK; the reading never changes. */
    suspend fun closeDispute(id: String, outcome: String, agreedWeight: String? = null, agreedTouch: String? = null)
}

/** The server answered with an error body `{ error: { code, message } }` or an unusable response. */
class ApiException(
    val httpStatus: Int,
    val code: String,
    override val message: String,
    /** The error's `details`, when the API sends any (GUARDIAN_NEEDED sends `problems`). */
    val details: JsonElement? = null,
) : Exception("$httpStatus $code: $message")

/** The server could not be reached (no network, DNS, timeout, refused). */
class OfflineException(cause: Throwable) : Exception(cause.message ?: "offline", cause)
