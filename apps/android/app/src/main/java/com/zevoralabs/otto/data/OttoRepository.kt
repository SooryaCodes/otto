package com.zevoralabs.otto.data

import android.util.Log
import com.zevoralabs.otto.data.api.OfflineException
import com.zevoralabs.otto.data.api.OttoApi
import com.zevoralabs.otto.data.local.CacheDao
import com.zevoralabs.otto.data.local.CacheEntry
import com.zevoralabs.otto.data.local.QueueDao
import com.zevoralabs.otto.data.local.QueueState
import com.zevoralabs.otto.data.local.QueuedWeighing
import com.zevoralabs.otto.data.model.NewPayment
import com.zevoralabs.otto.data.model.Settlement
import com.zevoralabs.otto.data.model.TermsPatch
import com.zevoralabs.otto.data.model.ActionStatus
import com.zevoralabs.otto.data.model.MoneyEntry
import com.zevoralabs.otto.data.model.MoneyStatus
import com.zevoralabs.otto.data.model.NewMoneyEntry
import com.zevoralabs.otto.data.model.SettlementPreview
import com.zevoralabs.otto.data.model.AgentAction
import com.zevoralabs.otto.data.model.Board
import com.zevoralabs.otto.data.model.Grievance
import com.zevoralabs.otto.data.model.GrievanceState
import com.zevoralabs.otto.data.model.OwnerGrievance
import com.zevoralabs.otto.data.model.ShownText
import com.zevoralabs.otto.data.model.Lot
import com.zevoralabs.otto.data.model.LotEvents
import com.zevoralabs.otto.data.model.NewLot
import com.zevoralabs.otto.data.model.NewOrder
import com.zevoralabs.otto.data.model.NewParty
import com.zevoralabs.otto.data.model.OrderLine
import com.zevoralabs.otto.data.model.Party
import com.zevoralabs.otto.data.model.Weighing
import com.zevoralabs.otto.data.model.WeighingData
import com.zevoralabs.otto.data.model.Workshop
import com.zevoralabs.otto.data.model.WorkshopPatch
import com.zevoralabs.otto.data.model.WorkshopScale
import com.zevoralabs.otto.data.model.AwayPeriod
import com.zevoralabs.otto.data.model.AwayResult
import com.zevoralabs.otto.data.model.HallmarkCentres
import com.zevoralabs.otto.data.model.HallmarkTrip
import com.zevoralabs.otto.data.model.NewAway
import com.zevoralabs.otto.data.model.NewHallmarkTrip
import com.zevoralabs.otto.data.model.OptInChannel
import com.zevoralabs.otto.data.model.PartyPatch
import com.zevoralabs.otto.data.model.PrivacyNoticeText
import com.zevoralabs.otto.data.model.Dispute
import com.zevoralabs.otto.data.model.DisputeDetail
import com.zevoralabs.otto.data.queue.DrainResult
import com.zevoralabs.otto.data.queue.SendOutcome
import com.zevoralabs.otto.data.queue.WeighingQueue
import com.zevoralabs.otto.data.settings.ScaleProfile
import com.zevoralabs.otto.data.settings.SettingsStore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.KSerializer
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import kotlinx.coroutines.withContext
import java.io.File

/** A value from the API, or the last saved copy when the phone is offline. */
data class Loaded<T>(val value: T, val updatedAtMillis: Long, val fromCache: Boolean)

/** A weighing taken on this phone, as Home and the result screen show it. */
data class LocalWeighing(
    val clientId: String,
    val lotId: String,
    val lotLabel: String,
    val partyName: String?,
    val direction: String,
    val kind: String,
    val photoPath: String,
    val queueState: String,
    val lastError: String?,
    val weighing: Weighing?,
    val createdAtMillis: Long,
)

sealed interface SubmitResult {
    data class Sent(val weighing: Weighing) : SubmitResult
    data class Queued(val reason: String) : SubmitResult
    data class Refused(val reason: String) : SubmitResult
}

/**
 * The one place screens get data from. Lists go through a small cache so they still show,
 * with their time, when the phone is offline. Weighings always go through the offline queue.
 */
class OttoRepository(
    private val api: () -> OttoApi,
    private val settings: SettingsStore,
    private val cache: CacheDao,
    private val queueDao: QueueDao,
    private val queue: WeighingQueue,
    private val scheduleSend: () -> Unit,
    private val json: Json,
    private val sourceSwitch: DataSourceSwitch,
    private val clock: () -> Long = System::currentTimeMillis,
) {
    // Session

    suspend fun signIn(phone: String, password: String) {
        val response = api().login(phone.trim(), password)
        settings.saveSession(response.accessToken, response.user.name, response.user.role)
        Log.i(TAG, "Signed in as ${response.user.role}")
        loadWorkshopQuietly()
    }

    /** Signs in as the sample workshop owner (POST /demo/session). Debug builds only. */
    suspend fun signInDemo() {
        val response = api().demoSession()
        settings.saveSession(response.accessToken, response.user.name, response.user.role)
        Log.i(TAG, "Signed in to the sample workshop")
        loadWorkshopQuietly()
    }

    /** The workshop's name for Today, straight after sign in. Today asks again if this fails. */
    private suspend fun loadWorkshopQuietly() {
        runCatching { workshop() }.onFailure { Log.w(TAG, "Workshop not loaded after sign in: ${it.message}") }
    }

    suspend fun signOut() {
        settings.signOut()
        cache.clear()
        _needsYouCount.value = 0
    }

    /**
     * Sample data on or off. Clears everything on the phone that belongs to the other source
     * (see [DataSourceSwitch]) and signs out. Null when nothing changed.
     */
    suspend fun switchDataSource(useFake: Boolean): DataSourceSwitch.Cleared? =
        sourceSwitch.switchTo(useFake).also { if (it != null) _needsYouCount.value = 0 }

    // Workshop (cached; name and scale also kept in settings for Today and offline)

    suspend fun workshop(): Loaded<Workshop> =
        cached(WORKSHOP_KEY, Workshop.serializer()) { api().workshop() }
            .also { if (!it.fromCache) keepWorkshop(it.value) }

    /** PATCH /workshop with the name and the scale. Owner only; the API refuses anyone else. */
    suspend fun saveWorkshop(name: String, scale: ScaleProfile): Workshop = withContext(Dispatchers.IO) {
        val updated = api().updateWorkshop(WorkshopPatch(name = name.trim(), scale = WorkshopScale(scale.decimals, scale.capacityMg)))
        cache.put(CacheEntry(WORKSHOP_KEY, json.encodeToString(Workshop.serializer(), updated), clock()))
        keepWorkshop(updated)
        Log.i(TAG, "Workshop saved: ${updated.scale.decimals} decimals, ${updated.scale.capacityMg} mg")
        updated
    }

    private suspend fun keepWorkshop(w: Workshop) =
        settings.saveWorkshop(w.name, ScaleProfile(w.scale.decimals, w.scale.capacityMg))

    // Lists (cached)

    suspend fun board(): Loaded<Board> = cached("board", Board.serializer()) { api().board() }

    suspend fun parties(type: String? = null): Loaded<List<Party>> =
        cached("parties:${type ?: "all"}", ListSerializer(Party.serializer())) { api().parties(type) }

    suspend fun lots(status: String?): Loaded<List<Lot>> =
        cached("lots:${status ?: "all"}", ListSerializer(Lot.serializer())) { api().lots(status) }

    suspend fun lot(id: String): Loaded<Lot> = cached("lot:$id", Lot.serializer()) { api().lot(id) }

    suspend fun lotEvents(id: String): Loaded<LotEvents> =
        cached("events:$id", LotEvents.serializer()) { api().lotEvents(id) }

    private val _needsYouCount = MutableStateFlow(0)

    /** Count of pending Otto AI drafts, for the badge on the bottom bar. */
    val needsYouCount: StateFlow<Int> = _needsYouCount.asStateFlow()

    suspend fun pendingActions(): Loaded<List<AgentAction>> =
        cached("actions:pending", ListSerializer(AgentAction.serializer())) {
            // Newest first, as the approval queue shows them.
            api().agentActions("pending").sortedByDescending { it.createdAt }
        }.also { loaded -> _needsYouCount.value = loaded.value.count { it.status == "pending" } }

    private suspend fun <T> cached(key: String, serializer: KSerializer<T>, fetch: suspend () -> T): Loaded<T> = withContext(Dispatchers.IO) {
        try {
            val value = fetch()
            val now = clock()
            cache.put(CacheEntry(key, json.encodeToString(serializer, value), now))
            Loaded(value, now, fromCache = false)
        } catch (e: OfflineException) {
            val saved = cache.get(key) ?: throw e
            Log.i(TAG, "Offline: showing cached $key from ${saved.updatedAtMillis}")
            Loaded(json.decodeFromString(serializer, saved.json), saved.updatedAtMillis, fromCache = true)
        }
    }

    // Changes (online only)

    suspend fun createParty(party: NewParty): Party = api().createParty(party)

    /**
     * Creates a lot. With an occasion date, an order is created first so the API's planner
     * sets the due date; the returned lot carries the plan.
     */
    suspend fun createLot(lot: NewLot, shopId: String?, occasionDate: String?): Lot {
        val orderId = if (shopId != null && !occasionDate.isNullOrBlank()) {
            api().createOrder(
                NewOrder(shopId = shopId, ref = lot.item, occasionDate = occasionDate, lines = listOf(OrderLine(lot.item, 1, "piece"))),
            ).id
        } else {
            null
        }
        val created = api().createLot(lot.copy(orderId = orderId))
        // Fetch the detail so the plan and due date are the API's.
        return runCatching { api().lot(created.id) }.getOrDefault(created)
    }

    suspend fun closeLot(id: String): Lot = api().closeLot(id)

    /** Items that left Needs you on their own, each with why (he said OK, the guardian agreed). Newest first. */
    suspend fun resolvedActions(): Loaded<List<AgentAction>> =
        cached("actions:resolved", ListSerializer(AgentAction.serializer())) {
            api().agentActions(ActionStatus.RESOLVED).sortedByDescending { it.decidedAt ?: it.createdAt }
        }

    suspend fun approve(id: String, editedText: String?): AgentAction =
        api().approveAction(id, editedText).also { _needsYouCount.value = (_needsYouCount.value - 1).coerceAtLeast(0) }

    suspend fun reject(id: String, reason: String?): AgentAction =
        api().rejectAction(id, reason).also { _needsYouCount.value = (_needsYouCount.value - 1).coerceAtLeast(0) }

    // A person's page and the Planner

    suspend fun party(id: String): Loaded<Party> = cached("party:$id", Party.serializer()) { api().party(id) }

    suspend fun setVoiceReceipts(id: String, on: Boolean): Party = api().updateParty(id, PartyPatch(voiceReceipts = on))

    /** His silver labour rate per gram. New silver lots keep it; he is told on WhatsApp. Online only. */
    suspend fun setSilverRate(id: String, paisePerGram: Long): Party =
        api().updateParty(id, PartyPatch(terms = TermsPatch(silverLabourPaisePerGram = paisePerGram))).also { Log.i(TAG, "Silver labour rate set for $id") }

    suspend fun away(partyId: String): Loaded<List<AwayPeriod>> =
        cached("away:$partyId", ListSerializer(AwayPeriod.serializer())) { api().awayFor(partyId) }

    /** The owner enters his away dates; they count in the Planner once he confirms them with a tap. */
    suspend fun proposeAway(partyId: String, from: String, to: String): AwayResult =
        api().proposeAway(partyId, NewAway(from, to)).also { Log.i(TAG, "Away dates entered for $partyId") }

    suspend fun cancelAway(partyId: String, awayId: String): AwayResult = api().cancelAway(partyId, awayId)

    suspend fun hallmarkTrips(lotId: String): Loaded<List<HallmarkTrip>> =
        cached("trips:$lotId", ListSerializer(HallmarkTrip.serializer())) { api().hallmarkTrips(lotId) }

    suspend fun hallmarkCentres(): Loaded<HallmarkCentres> = cached("centres", HallmarkCentres.serializer()) { api().hallmarkCentres() }

    suspend fun sendToHallmarking(lotId: String, centre: String, pieces: Int?, receiptJpeg: ByteArray?, weight: String? = null): HallmarkTrip = withContext(Dispatchers.IO) {
        api().sendToHallmarking(NewHallmarkTrip(centre = centre.trim(), lotId = lotId, pieces = pieces, weight = weight), receiptJpeg)
    }

    suspend fun hallmarkBack(tripId: String, receiptJpeg: ByteArray?, weight: String? = null): HallmarkTrip = withContext(Dispatchers.IO) {
        api().hallmarkBack(tripId, receivedAt = null, receiptJpeg = receiptJpeg, weight = weight)
    }

    // Money given: advances and part payments he signs for

    /** One person's money entries, newest first (cached). */
    suspend fun money(partyId: String): Loaded<List<MoneyEntry>> =
        cached("money:$partyId", ListSerializer(MoneyEntry.serializer())) { api().money(partyId = partyId) }

    /** Entries still waiting for the karigar's OK, for Needs you (cached). */
    suspend fun moneyWaiting(): Loaded<List<MoneyEntry>> =
        cached("money:pending", ListSerializer(MoneyEntry.serializer())) { api().money(status = MoneyStatus.PENDING) }

    suspend fun settlementPreview(partyId: String): Loaded<SettlementPreview> =
        cached("settlement:$partyId", SettlementPreview.serializer()) { api().settlementPreview(partyId) }

    /** Online only: money must reach the karigar for his OK, so it is never queued silently. */
    suspend fun recordMoney(entry: NewMoneyEntry): MoneyEntry = api().recordMoney(entry)

    /** His settlements, newest first (cached). An approved one carries paid, waiting and left. */
    suspend fun settlements(partyId: String): Loaded<List<Settlement>> =
        cached("settlements:$partyId", ListSerializer(Settlement.serializer())) { api().settlements(partyId) }

    /** Online only, like money: a payment waits for his OK and counts as paid once he gives it. */
    suspend fun recordPayment(settlementId: String, payment: NewPayment): MoneyEntry =
        api().recordPayment(settlementId, payment).also { Log.i(TAG, "Payment recorded against $settlementId") }

    // Weighings (offline queue)

    val waitingCount: Flow<Int> = queueDao.waitingCount()

    /** Weighings taken on this phone, newest first. Today shows the ones the API does not have yet. */
    val localWeighings: Flow<List<LocalWeighing>> = queueDao.recent(20).map { list -> list.map { it.toLocal() } }

    /** GET /weighings: the workshop's recent weighings from every phone, newest first (cached). */
    suspend fun recentWeighings(limit: Int = 20): Loaded<List<Weighing>> =
        cached("weighings:recent", ListSerializer(Weighing.serializer())) { api().recentWeighings(limit, mine = false) }

    fun observeWeighing(clientId: String): Flow<LocalWeighing?> = queueDao.observe(clientId).map { it?.toLocal() }

    /** Saves the weighing on the phone first, then tries to send everything waiting, in order. */
    suspend fun submitWeighing(item: QueuedWeighing): SubmitResult {
        queue.enqueue(item)
        val drained = queue.drain()
        val saved = queueDao.byClientId(item.clientId)
        return when {
            saved?.state == QueueState.SENT -> SubmitResult.Sent(decodeWeighing(saved.resultJson!!))
            saved?.state == QueueState.FAILED -> SubmitResult.Refused(saved.lastError ?: "refused")
            else -> {
                scheduleSend()
                SubmitResult.Queued((drained as? DrainResult.RetryLater)?.reason ?: "waiting")
            }
        }
    }

    /** Sends whatever is waiting now (the Settings button and app start). */
    suspend fun sendWaitingNow(): DrainResult {
        val result = queue.drain()
        if (result is DrainResult.RetryLater) scheduleSend()
        return result
    }

    suspend fun waitingNow(): Int = queueDao.waitingCountNow()

    /** Live status: asks the API for the latest state of a sent weighing and keeps it on the phone. */
    suspend fun refreshWeighing(weighingId: String): Weighing {
        val latest = api().weighing(weighingId)
        queueDao.updateResult(weighingId, json.encodeToString(Weighing.serializer(), latest))
        return latest
    }

    /** The sender the queue uses: the same `clientId` on every attempt. Off the main thread: it reads the photo file. */
    suspend fun send(item: QueuedWeighing): SendOutcome = withContext(Dispatchers.IO) {
        val photo = File(item.photoPath)
        if (!photo.exists()) return@withContext SendOutcome.Rejected("photo file missing")
        val data = WeighingData(
            lotId = item.lotId,
            direction = item.direction,
            kind = item.kind,
            phoneReading = item.phoneReading,
            photoHash = item.photoHash,
            capturedAt = item.capturedAt,
            clientId = item.clientId,
            touch = item.touch,
            stoneCount = item.stoneCount,
            stoneCarats = item.stoneCarats,
        )
        val slip = item.slipPath?.let(::File)?.takeIf { it.exists() }?.readBytes()
        SendOutcome.Sent(api().postWeighing(data, photo.readBytes(), slip))
    }

    // Trust: opt-in words and complaints

    /** The exact WhatsApp opt-in words in [lang], as the API would record them. Online only. */
    suspend fun optInWords(lang: String): ShownText = withContext(Dispatchers.IO) { api().optInWords(lang) }

    /** The privacy notice in [lang], exactly as the API records it when it is shown. Never cached: the words must be current. */
    suspend fun notice(lang: String): PrivacyNoticeText = withContext(Dispatchers.IO) { api().notice(lang) }

    /** The owner showed them the notice in person (POST /parties/:id/notice). */
    suspend fun noticeShownInPerson(partyId: String): Party =
        withContext(Dispatchers.IO) { api().noticeShown(partyId, OptInChannel.IN_PERSON) }

    /** Open complaints, newest first (cached, so they still show offline). */
    suspend fun openGrievances(): Loaded<List<OwnerGrievance>> =
        cached("grievances:open", ListSerializer(Grievance.serializer())) { api().grievances(GrievanceState.OPEN) }

    suspend fun answerGrievance(id: String, answer: String): OwnerGrievance =
        withContext(Dispatchers.IO) { api().answerGrievance(id, answer.trim()) }

    // Disputes and assay: reads cached (they still show offline), changes online only.

    /** [status] open or closed; [lotId] one lot's. Newest first, as the API sends them. */
    suspend fun disputes(status: String? = null, lotId: String? = null): Loaded<List<Dispute>> =
        cached("disputes:${status ?: "all"}:${lotId ?: "all"}", ListSerializer(Dispute.serializer())) { api().disputes(status = status, lotId = lotId) }

    suspend fun dispute(id: String): Loaded<DisputeDetail> = cached("dispute:$id", DisputeDetail.serializer()) { api().dispute(id) }

    suspend fun advanceDispute(id: String, stage: String, note: String, assayCentre: String?) = withContext(Dispatchers.IO) {
        api().advanceDispute(id, stage, note.trim(), assayCentre?.trim()?.ifBlank { null })
        Log.i(TAG, "Dispute $id moved to $stage")
    }

    suspend fun recordAssay(id: String, touch: String, note: String?) = withContext(Dispatchers.IO) {
        api().recordAssay(id, touch, note?.trim()?.ifBlank { null })
        Log.i(TAG, "Assay touch recorded on dispute $id")
    }

    /** With an agreed weight or touch, the API makes a new weighing that waits for his OK. */
    suspend fun closeDispute(id: String, outcome: String, agreedWeight: String?, agreedTouch: String?) = withContext(Dispatchers.IO) {
        api().closeDispute(id, outcome.trim(), agreedWeight, agreedTouch)
        Log.i(TAG, "Dispute $id closed (agreed weight ${agreedWeight != null}, agreed touch ${agreedTouch != null})")
    }

    private fun decodeWeighing(text: String): Weighing = json.decodeFromString(Weighing.serializer(), text)

    private fun QueuedWeighing.toLocal() = LocalWeighing(
        clientId = clientId,
        lotId = lotId,
        lotLabel = lotLabel,
        partyName = partyName,
        direction = direction,
        kind = kind,
        photoPath = photoPath,
        queueState = state,
        lastError = lastError,
        weighing = resultJson?.let { runCatching { decodeWeighing(it) }.getOrNull() },
        createdAtMillis = createdAtMillis,
    )

    private companion object {
        const val TAG = "OttoRepo"
        const val WORKSHOP_KEY = "workshop"
    }
}
