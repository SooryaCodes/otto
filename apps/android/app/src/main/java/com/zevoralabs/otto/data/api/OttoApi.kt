package com.zevoralabs.otto.data.api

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

    /** POST /money: an advance or part payment. It waits for the karigar's OK before it counts. */
    suspend fun recordMoney(entry: NewMoneyEntry): MoneyEntry

    /** GET /money: newest first, for one person or one status (pending: waiting for his OK). */
    suspend fun money(partyId: String? = null, status: String? = null): List<MoneyEntry>

    /** GET /settlements/preview: labour on confirmed returns, less money he signed for, line by line. */
    suspend fun settlementPreview(partyId: String): SettlementPreview
    // Trust

    /** GET /whatsapp/opt-in-words?lang=: the words to show before recording an opt-in in person. */
    suspend fun optInWords(lang: String): ShownText

    /** GET /grievances?status=open|answered: complaints, newest first, with who raised them. */
    suspend fun grievances(status: String? = GrievanceState.OPEN): List<OwnerGrievance>

    /** POST /grievances/:id/answer with 2 to 1000 characters. Stops the clock. */
    suspend fun answerGrievance(id: String, answer: String): OwnerGrievance
}

/** The server answered with an error body `{ error: { code, message } }` or an unusable response. */
class ApiException(
    val httpStatus: Int,
    val code: String,
    override val message: String,
) : Exception("$httpStatus $code: $message")

/** The server could not be reached (no network, DNS, timeout, refused). */
class OfflineException(cause: Throwable) : Exception(cause.message ?: "offline", cause)
