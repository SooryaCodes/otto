package com.zevoralabs.otto.data.fake

import android.util.Log
import com.zevoralabs.otto.camera.PhotoHash
import com.zevoralabs.otto.data.api.ApiException
import com.zevoralabs.otto.data.api.OttoApi
import com.zevoralabs.otto.data.model.PaymentMode
import com.zevoralabs.otto.data.model.NewPayment
import com.zevoralabs.otto.data.model.SettlementPayment
import com.zevoralabs.otto.data.model.Settlement
import com.zevoralabs.otto.data.model.ActionStatus
import com.zevoralabs.otto.data.model.AgentAction
import com.zevoralabs.otto.data.model.Balance
import com.zevoralabs.otto.data.model.Board
import com.zevoralabs.otto.data.model.BoardAlert
import com.zevoralabs.otto.data.model.BoardKarigar
import com.zevoralabs.otto.data.model.BoardTotals
import com.zevoralabs.otto.data.model.ChainVerify
import com.zevoralabs.otto.data.model.ChainedEvent
import com.zevoralabs.otto.data.model.Check
import com.zevoralabs.otto.data.model.CloudInfo
import com.zevoralabs.otto.data.model.Confirmation
import com.zevoralabs.otto.data.model.Direction
import com.zevoralabs.otto.data.model.Finding
import com.zevoralabs.otto.data.model.Kind
import com.zevoralabs.otto.data.model.LoginResponse
import com.zevoralabs.otto.data.model.Loss
import com.zevoralabs.otto.data.model.Lot
import com.zevoralabs.otto.data.model.LotEvents
import com.zevoralabs.otto.data.model.NewLot
import com.zevoralabs.otto.data.model.NewOrder
import com.zevoralabs.otto.data.model.NewParty
import com.zevoralabs.otto.data.model.Order
import com.zevoralabs.otto.data.model.Party
import com.zevoralabs.otto.data.model.PartyRef
import com.zevoralabs.otto.data.model.PartyType
import com.zevoralabs.otto.data.model.ReturnedSoFar
import com.zevoralabs.otto.data.model.Plan
import com.zevoralabs.otto.data.model.ActionSource
import com.zevoralabs.otto.data.model.Risk
import com.zevoralabs.otto.data.model.Terms
import com.zevoralabs.otto.data.model.User
import com.zevoralabs.otto.data.model.Weighing
import com.zevoralabs.otto.data.model.WeighingData
import com.zevoralabs.otto.data.model.WeighingStatus
import com.zevoralabs.otto.data.model.Workshop
import com.zevoralabs.otto.data.model.WorkshopPatch
import com.zevoralabs.otto.data.model.WorkshopScale
import com.zevoralabs.otto.data.model.LotRef
import com.zevoralabs.otto.data.model.MoneyEntry
import com.zevoralabs.otto.data.model.MoneyKind
import com.zevoralabs.otto.data.model.MoneyLine
import com.zevoralabs.otto.data.model.MoneyStatus
import com.zevoralabs.otto.data.model.NewMoneyEntry
import com.zevoralabs.otto.data.model.SettlementLotLine
import com.zevoralabs.otto.data.model.SettlementMoney
import com.zevoralabs.otto.data.model.SettlementPreview
import com.zevoralabs.otto.data.model.ItemType
import com.zevoralabs.otto.data.model.LotFine
import com.zevoralabs.otto.data.model.LotStones
import com.zevoralabs.otto.data.model.Stones
import com.zevoralabs.otto.data.model.TouchCheck
import com.zevoralabs.otto.data.model.TouchInfo
import com.zevoralabs.otto.ui.format.Carats
import com.zevoralabs.otto.ui.format.TouchText
import com.zevoralabs.otto.ui.format.Units
import com.zevoralabs.otto.data.settings.FakeScenario
import com.zevoralabs.otto.data.GuardianCheck
import com.zevoralabs.otto.data.model.Guardian
import com.zevoralabs.otto.data.model.GuardianStatus
import com.zevoralabs.otto.data.model.GrievanceParty
import com.zevoralabs.otto.data.model.GrievanceVia
import com.zevoralabs.otto.data.model.NoticeState
import com.zevoralabs.otto.data.model.PrivacyNoticeText
import com.zevoralabs.otto.data.model.OptInChannel
import com.zevoralabs.otto.data.model.OptInStatus
import com.zevoralabs.otto.data.model.OwnerGrievance
import com.zevoralabs.otto.data.model.ShownText
import com.zevoralabs.otto.data.model.WhatsAppOptIn
import com.zevoralabs.otto.data.model.AwayPeriod
import com.zevoralabs.otto.data.model.AwayResult
import com.zevoralabs.otto.data.model.AwayStatus
import com.zevoralabs.otto.data.model.CentreTurnaround
import com.zevoralabs.otto.data.model.HallmarkCentres
import com.zevoralabs.otto.data.model.HallmarkPlan
import com.zevoralabs.otto.data.model.HallmarkSource
import com.zevoralabs.otto.data.model.HallmarkTrip
import com.zevoralabs.otto.data.model.LotAway
import com.zevoralabs.otto.data.model.NewAway
import com.zevoralabs.otto.data.model.NewHallmarkTrip
import com.zevoralabs.otto.data.model.PartyPatch
import com.zevoralabs.otto.data.model.Dispute
import com.zevoralabs.otto.data.model.DisputeDetail
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.io.File
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter

/**
 * A stand-in for the Otto API that keeps a sample workshop in memory. It plays the server's
 * part (including a small imitation of the Checker and a simulated karigar tapping OK), so the
 * app's screens can be built and shown before the API exists. Placeholder names and numbers only.
 *
 * Nothing here runs when the real API is selected in Settings.
 */
class FakeOttoApi(
    private val photoDir: File,
    private val scenario: () -> FakeScenario,
    private val latencyMs: Long = 350,
    private val confirmAfterMs: Long = 8_000,
    private val clock: () -> Long = System::currentTimeMillis,
    /** Where the sample voice note is written. Not the cache: Android clears that when storage runs low. */
    private val voiceDir: File = photoDir,
) : OttoApi {
    private val mutex = Mutex()
    private val ist = ZoneOffset.ofHoursMinutes(5, 30)
    private val today: LocalDate get() = LocalDate.now(ist)

    private val parties = mutableListOf<Party>()
    private val lots = linkedMapOf<String, Lot>()
    private val orders = mutableMapOf<String, Order>()
    private val weighings = linkedMapOf<String, Weighing>()
    private val weighingCreatedAt = mutableMapOf<String, Long>()
    private val byClientId = mutableMapOf<String, String>()
    private val seenHashes = mutableSetOf<String>()
    private val actions = mutableListOf<AgentAction>()
    private val grievances = FakeGrievances(today = { today }, now = ::now)
    private val awayPeriods = mutableListOf<AwayPeriod>()
    private val trips = mutableListOf<HallmarkTrip>()
    private var nextId = 100
    private var workshop = Workshop(
        id = "ws-1",
        name = "Golden Hands Works",
        invoicePrefix = "GHW",
        isDemo = true,
        scale = WorkshopScale(decimals = 3, capacityMg = 6_000_000),
    )

    init {
        seed()
    }

    // Auth

    override suspend fun login(phone: String, password: String): LoginResponse = io {
        if (phone.isBlank() || password.isBlank()) {
            throw ApiException(400, "VALIDATION", "Phone and password are required.")
        }
        LoginResponse("fake-token", owner)
    }

    override suspend fun me(): User = io { owner }

    override suspend fun demoSession(): LoginResponse = io { LoginResponse("fake-token", owner) }

    // Workshop

    override suspend fun workshop(): Workshop = io { workshop }

    /** Same rules as the API's PATCH /workshop: name 2 to 80 characters, 2 or 3 decimals, 1 g to 100 kg. */
    override suspend fun updateWorkshop(patch: WorkshopPatch): Workshop = io {
        patch.name?.let { if (it.trim().length !in 2..80) throw ApiException(400, "VALIDATION", "Name must be 2 to 80 characters.") }
        patch.scale?.let {
            if (it.decimals !in 2..3) throw ApiException(400, "VALIDATION", "Decimals must be 2 or 3.")
            if (it.capacityMg !in 1_000L..100_000_000L) throw ApiException(400, "VALIDATION", "Capacity must be between 1 g and 100 kg.")
        }
        workshop = workshop.copy(name = patch.name?.trim() ?: workshop.name, scale = patch.scale ?: workshop.scale)
        workshop
    }

    // Board

    override suspend fun board(): Board = io {
        settleConfirmations()
        val open = lots.values.filter { it.status == "open" }
        val karigars = parties.filter { it.type == PartyType.KARIGAR }.map { p ->
            val mine = open.filter { it.karigar.id == p.id }
            BoardKarigar(
                party = PartyRef(p.id, p.name),
                heldFine = p.balance?.heldFine ?: "0.000",
                heldFineSilver = p.silver?.heldFine,
                openLots = mine.size,
                nextDue = mine.mapNotNull { it.dueDate }.minOrNull(),
                risk = when {
                    mine.any { it.risk == Risk.LATE } -> Risk.LATE
                    mine.any { it.risk == Risk.WATCH } -> Risk.WATCH
                    else -> Risk.ON_TRACK
                },
            )
        }
        Board(
            totals = BoardTotals(
                heldFine = "192.230",
                openLots = open.size,
                atRisk = open.count { it.risk != Risk.ON_TRACK },
                owedPaise = 3_461_500,
                needsYou = actions.count { it.status == "pending" },
                // Silver is its own account: 85.000 g of 92.50 silver with Manoj.
                heldFineSilver = parties.mapNotNull { it.silver?.heldFine }.takeIf { it.isNotEmpty() }?.let { all -> fromMg(all.sumOf(::toMg)) },
            ),
            karigars = karigars,
            lots = open,
            // Open disputes first, as the API lists them: each opens on its dispute.
            alerts = disputeBook.alerts() + open.filter { it.risk == Risk.LATE }.map {
                BoardAlert("late", it.id, "Lot ${it.ref} ${it.item} with ${it.karigar.name} is past its due date.")
            },
        )
    }

    // Parties

    override suspend fun parties(type: String?): List<Party> = io {
        parties.filter { type == null || it.type == type }
    }

    /** Same guardian rule as the API (GUARDIAN_NEEDED). An under-18 person's guardian is asked at once, so it starts pending. */
    override suspend fun createParty(party: NewParty): Party = io {
        if (party.name.isBlank()) throw ApiException(400, "VALIDATION", "Name is required.")
        val problems = GuardianCheck.problems(party.under18, party.guardian?.name, party.guardian?.whatsapp, party.whatsapp)
        if (problems.isNotEmpty()) {
            // The API's shape: { error: { code, message, details: { problems: [...] } } }.
            throw ApiException(
                400, "GUARDIAN_NEEDED",
                "Someone under 18 needs a parent or guardian with their own WhatsApp number, who must agree first.",
                details = buildJsonObject { put("problems", JsonArray(problems.map { JsonPrimitive(it.code) })) },
            )
        }
        val at = nowIso()
        val created = Party(
            id = "p-${nextId++}",
            name = party.name.trim(),
            type = party.type,
            language = party.language,
            whatsapp = party.whatsapp,
            terms = party.terms,
            balance = Balance("0.000", "0.000", "0.000"),
            under18 = party.under18,
            guardian = party.guardian?.takeIf { party.under18 }?.let { g ->
                Guardian(g.name.trim(), g.whatsapp, GuardianStatus.PENDING, null, if (g.optIn != null) OptInStatus.IN else OptInStatus.NONE)
            },
            whatsappOptIn = party.optIn?.let { WhatsAppOptIn(OptInStatus.IN, at, it.channel, FakeOptInWords.VERSION) } ?: WhatsAppOptIn(),
            // Shown in person while adding them: recorded as read, as the API's noticeShown does.
            notice = if (party.noticeShown != null) {
                NoticeState(FakeNotice.VERSION, at, FakeNotice.VERSION)
            } else {
                NoticeState(current = FakeNotice.VERSION)
            },
        )
        parties += created
        if (created.under18) Log.i(TAG, "Guardian of ${created.name} asked for their OK (simulated)")
        created
    }

    // Orders and lots

    override suspend fun createOrder(order: NewOrder): Order = io {
        val created = Order("o-${nextId++}", order.shopId, order.ref, order.occasionDate)
        orders[created.id] = created
        created
    }

    override suspend fun lots(status: String?, karigarId: String?): List<Lot> = io {
        settleConfirmations()
        lots.values
            .filter { status == null || it.status == status }
            .filter { karigarId == null || it.karigar.id == karigarId }
            .map { it.copy(weighings = emptyList()) }
    }

    override suspend fun createLot(lot: NewLot): Lot = io {
        val karigar = parties.firstOrNull { it.id == lot.karigarId }
            ?: throw ApiException(404, "PARTY_NOT_FOUND", "No karigar with this id.")
        // As the API's issueGate: nothing is issued to someone under 18 until their guardian says OK.
        if (karigar.under18 && karigar.guardian?.status != GuardianStatus.CONFIRMED) {
            if (karigar.guardian?.status == GuardianStatus.REFUSED) {
                throw ApiException(403, "GUARDIAN_REFUSED", "The guardian said no. Nothing can be confirmed for this person.")
            }
            throw ApiException(403, "GUARDIAN_PENDING", "This person is under 18. Their guardian's OK is needed first.")
        }
        val occasion = lot.orderId?.let { orders[it]?.occasionDate }
        val plan = occasion?.let { planBack(LocalDate.parse(it)) }
        val ref = (lots.values.maxOfOrNull { it.ref.toIntOrNull() ?: 0 } ?: 0) + 1
        val created = Lot(
            id = "l-${nextId++}",
            ref = ref.toString(),
            karigar = PartyRef(karigar.id, karigar.name),
            item = lot.item.trim(),
            metal = lot.metal,
            purityPpt = lot.purityPpt,
            occasionDate = occasion,
            dueDate = lot.dueDate ?: plan?.dueFromKarigar,
            status = "open",
            issued = "0.000",
            returned = "0.000",
            loss = null,
            returnedSoFar = ReturnedSoFar(),
            risk = Risk.ON_TRACK,
            plan = plan,
            itemType = lot.itemType,
            touch = lot.touch?.let(TouchText::normalize) ?: touchOfPurity(lot.purityPpt),
        )
        lots[created.id] = created
        created
    }

    override suspend fun lot(id: String): Lot = io {
        settleConfirmations()
        val lot = lots[id] ?: throw ApiException(404, "LOT_NOT_FOUND", "No lot with this id.")
        lot.copy(weighings = weighings.values.filter { it.lotId == id }.sortedBy { it.createdAt })
    }

    override suspend fun lotEvents(id: String): LotEvents = io {
        settleConfirmations()
        val lot = lots[id] ?: throw ApiException(404, "LOT_NOT_FOUND", "No lot with this id.")
        fun payload(type: String, at: String, data: kotlinx.serialization.json.JsonObjectBuilder.() -> Unit) = type to buildJsonObject {
            put("type", type)
            put("lotId", lot.id)
            put("data", buildJsonObject(data))
            put("at", at)
        }
        val payloads = buildList {
            add(payload("lot.opened", isoDaysAgo(7, 9, 0)) { put("ref", lot.ref); put("item", lot.item); put("purityPpt", lot.purityPpt) })
            weighings.values.filter { it.lotId == id }.sortedBy { it.createdAt }.forEach { w ->
                add(payload("weighing.captured", w.createdAt ?: "") {
                    put("weighingId", w.id); put("direction", w.direction); put("kind", w.kind)
                    w.weight?.let { put("weight", it) }
                })
                if (w.status == WeighingStatus.LOCKED) {
                    add(payload("weighing.locked", w.confirmations.lastOrNull()?.at ?: w.createdAt ?: "") {
                        put("weighingId", w.id); w.weight?.let { put("weight", it) }
                    })
                }
            }
            if (lot.status == "closed") add(payload("lot.closed", nowIso()) { lot.loss?.loss?.let { put("loss", it) } })
        }
        // A slice of the workshop chain: sequence numbers have gaps, as in the real API.
        var prev = "0".repeat(64)
        var seq = 0L
        val events = payloads.map { (type, payload) ->
            seq += 3
            val hash = PhotoHash.sha256Hex("$prev|$seq|$payload".toByteArray())
            ChainedEvent(seq, prev, hash, payload, type, lot.id, payload["at"]?.toString()?.trim('"')).also { prev = hash }
        }
        LotEvents(events, ChainVerify(ok = true, length = (seq + 4).toInt()))
    }

    override suspend fun closeLot(id: String): Lot = io {
        val lot = lots[id] ?: throw ApiException(404, "LOT_NOT_FOUND", "No lot with this id.")
        if (lot.status == "closed") throw ApiException(409, "LOT_CLOSED", "This lot is already closed.")
        close(lot).also { lots[id] = it }
    }

    // Weighings

    override suspend fun postWeighing(data: WeighingData, photoJpeg: ByteArray, slipJpeg: ByteArray?): Weighing = io {
        byClientId[data.clientId]?.let { existing ->
            Log.d(TAG, "Repeat clientId ${data.clientId}: returning the first result")
            return@io weighings.getValue(existing)
        }
        val lot = lots[data.lotId] ?: throw ApiException(404, "LOT_NOT_FOUND", "No lot with this id.")
        val id = "w-${nextId++}"
        val photo = File(photoDir, "$id.jpg").apply { parentFile?.mkdirs(); writeBytes(photoJpeg) }

        val findings = mutableListOf<Finding>()
        fun block(code: String, message: String) = findings.add(Finding(code, "block", message))
        fun warn(code: String, message: String) = findings.add(Finding(code, "warn", message))

        if (!seenHashes.add(data.photoHash)) block("PHOTO_REUSED", "This photo was already used for another weighing.")
        val phone = parseDisplay(data.phoneReading)
        val cloud = when {
            phone == null -> parseDisplay(data.phoneReading)
            scenario() == FakeScenario.BLOCK -> misread(phone)
            else -> phone
        }
        if (phone == null) {
            block("PHONE_READING_UNREADABLE", "The phone could not read the display (no_number).")
        } else if (cloud != phone) {
            block("READINGS_DISAGREE", "The two readings disagree: $phone and $cloud. Retake the photo.")
        }
        if (lot.status == "closed") block("LOT_CLOSED", "This lot is closed. Open a new lot or a correction.")
        if (phone != null && scenario() == FakeScenario.WARN) {
            warn("OUTSIDE_SCALE_GAP", "The two scales differ by more than their usual gap. A third weighing may be needed.")
        }
        // Touch, slip and stones, as the API echoes them. Net gold of a returned piece is the reading less its stones.
        val touch = data.touch?.let(TouchText::normalize)
        if (slipJpeg != null && touch == null) throw ApiException(400, "TOUCH_MISSING", "Type the touch printed on the slip")
        val slip = slipJpeg?.let { File(photoDir, "$id-slip.jpg").apply { parentFile?.mkdirs(); writeBytes(it) } }
        val stoneMg = data.stoneCarats?.let(Carats::toMg)
        val returnedPiece = data.direction == Direction.RETURN && data.kind == Kind.PIECE
        val lotTouch = lot.touch ?: touchOfPurity(lot.purityPpt)
        if (touch != null && returnedPiece && touchBp(lotTouch) - touchBp(touch) > 40) {
            warn("TOUCH_BELOW_ISSUE", "Touch $touch is below the $lotTouch given out, by more than the agreed 0.40. Fine gold is short. A melt and fire assay settles it.")
        }
        if (phone != null && returnedPiece && stoneMg != null && stoneMg >= toMg(phone)) {
            block("STONES_EXCEED_GROSS", "The stones weigh as much as the whole piece or more. Check the stone weight.")
        }
        val ok = findings.none { it.severity == "block" }
        val net = if (ok && phone != null) fromMg(toMg(phone) - if (returnedPiece) (stoneMg ?: 0) else 0) else null
        val weighing = Weighing(
            id = id,
            lotId = lot.id,
            direction = data.direction,
            kind = data.kind,
            weight = if (ok) phone else null,
            phoneReading = data.phoneReading,
            cloudReading = cloud ?: "",
            cloud = CloudInfo(model = "sample", simulated = true),
            photoUrl = photo.toURI().toString(),
            status = if (ok) WeighingStatus.PENDING else WeighingStatus.BLOCKED,
            check = Check(ok, findings),
            createdAt = nowIso(),
            touch = TouchInfo(touch ?: lotTouch, touchBp(touch ?: lotTouch), measured = touch != null, slipUrl = slip?.toURI()?.toString()),
            stones = if (stoneMg != null || data.stoneCount != null) Stones(data.stoneCount, fromMg((stoneMg ?: 0).toLong()), Carats.fromMg(stoneMg ?: 0)) else null,
            gross = if (ok) phone else null,
            net = net,
        )
        weighings[id] = weighing
        weighingCreatedAt[id] = clock()
        byClientId[data.clientId] = id
        Log.i(TAG, "Weighing $id on lot ${lot.ref}: ${weighing.status} (${scenario()})")
        weighing
    }

    override suspend fun weighing(id: String): Weighing = io {
        settleConfirmations()
        weighings[id] ?: throw ApiException(404, "WEIGHING_NOT_FOUND", "No weighing with this id.")
    }

    /** Newest first, with the lot and its karigar, like GET /weighings. Everyone here is the owner, so [mine] changes nothing. */
    override suspend fun recentWeighings(limit: Int, mine: Boolean): List<Weighing> = io {
        settleConfirmations()
        weighings.values
            .sortedByDescending { w -> w.createdAt?.let { runCatching { OffsetDateTime.parse(it).toInstant() }.getOrNull() } }
            .take(limit.coerceIn(1, 100))
            .map { w ->
                val lot = lots[w.lotId]
                w.copy(lot = lot?.let { LotRef(it.id, it.ref, it.item) }, karigar = lot?.karigar)
            }
    }

    // Otto AI

    /** As the API: resolved items (decided elsewhere) only when asked for. */
    override suspend fun agentActions(status: String?): List<AgentAction> = io {
        actions.filter { if (status == null) it.status != ActionStatus.RESOLVED else it.status == status }.sortedByDescending { it.createdAt }
    }

    override suspend fun approveAction(id: String, editedText: String?): AgentAction = io {
        update(id) { it.copy(status = "sent", body = editedText ?: it.body) }
    }

    override suspend fun rejectAction(id: String, reason: String?): AgentAction = io {
        update(id) { it.copy(status = "rejected") }
    }

    // Trust

    /** The opt-in words for this workshop's name, as `optInWords(lang, workshop.name)` in the domain. */
    override suspend fun optInWords(lang: String): ShownText = io { FakeOptInWords.words(lang, workshop.name) }

    /** The notice in the asked language, as `privacyNotice(lang)` in the domain. */
    override suspend fun notice(lang: String): PrivacyNoticeText = io { FakeNotice.notice(lang) }

    /** As POST /parties/:id/notice: the current notice counts as read, shown in person, from now. */
    override suspend fun noticeShown(partyId: String, channel: String): Party = io {
        if (channel != OptInChannel.IN_PERSON && channel != OptInChannel.PAPER) throw ApiException(400, "VALIDATION", "channel must be in_person or paper")
        val index = parties.indexOfFirst { it.id == partyId }
        if (index < 0) throw ApiException(404, "NOT_FOUND", "Person not found")
        Log.i(TAG, "Notice shown to ${parties[index].name} ($channel, simulated)")
        parties[index].copy(notice = NoticeState(FakeNotice.VERSION, nowIso(), FakeNotice.VERSION)).also { parties[index] = it }
    }

    override suspend fun grievances(status: String?): List<OwnerGrievance> = io {
        // Write the sample voice note again if anything removed it.
        FakeVoiceNote.file(voiceDir)
        grievances.list(status)
    }

    override suspend fun answerGrievance(id: String, answer: String): OwnerGrievance = io { grievances.answer(id, answer) }

    // Disputes and assay (FakeDisputes): the sample's three, with the API's rules.

    private val disputeBook = FakeDisputes(weighings, lots, { parties }, ::nowIso, track = { weighingCreatedAt[it] = clock() })

    init {
        disputeBook.seed(::isoDaysAgo)
    }

    override suspend fun disputes(status: String?, lotId: String?, partyId: String?): List<Dispute> = io {
        settleConfirmations()
        disputeBook.list(status, lotId, partyId)
    }

    override suspend fun dispute(id: String): DisputeDetail = io {
        settleConfirmations()
        disputeBook.detail(id)
    }

    override suspend fun advanceDispute(id: String, stage: String, note: String, assayCentre: String?) = io {
        disputeBook.advance(id, stage, note, assayCentre)
    }

    override suspend fun recordAssay(id: String, touch: String, note: String?) = io { disputeBook.assay(id, touch, note) }

    override suspend fun closeDispute(id: String, outcome: String, agreedWeight: String?, agreedTouch: String?) = io {
        disputeBook.close(id, outcome, agreedWeight, agreedTouch)
    }

    private fun update(id: String, change: (AgentAction) -> AgentAction): AgentAction {
        val index = actions.indexOfFirst { it.id == id }
        if (index < 0) throw ApiException(404, "ACTION_NOT_FOUND", "No draft with this id.")
        if (actions[index].status != "pending") throw ApiException(409, "ACTION_DONE", "This draft was already handled.")
        return change(actions[index]).also { actions[index] = it }
    }

    // A person's page and the Planner

    override suspend fun party(id: String): Party = io {
        parties.firstOrNull { it.id == id } ?: throw ApiException(404, "NOT_FOUND", "Person not found")
    }

    override suspend fun updateParty(id: String, patch: PartyPatch): Party = io {
        val index = parties.indexOfFirst { it.id == id }
        if (index < 0) throw ApiException(404, "NOT_FOUND", "Person not found")
        val p = parties[index]
        val terms = patch.terms?.silverLabourPaisePerGram?.let { rate -> p.terms?.copy(silverLabourPaisePerGram = rate) } ?: p.terms
        p.copy(voiceReceipts = patch.voiceReceipts ?: p.voiceReceipts, terms = terms).also { parties[index] = it }
    }

    override suspend fun awayFor(partyId: String): List<AwayPeriod> = io {
        awayPeriods.filter { it.partyId == partyId && it.status != AwayStatus.CANCELLED }.sortedByDescending { it.from }
    }

    /** Same rules as the API: real dates, the last day not before the first, not over already, at most 120 days, no overlap. */
    override suspend fun proposeAway(partyId: String, away: NewAway): AwayResult = io {
        if (parties.none { it.id == partyId }) throw ApiException(404, "NOT_FOUND", "Person not found")
        val from = runCatching { LocalDate.parse(away.from) }.getOrNull()
        val to = runCatching { LocalDate.parse(away.to) }.getOrNull()
        if (from == null || to == null) throw ApiException(400, "BAD_AWAY_DATES", "Dates must be YYYY-MM-DD")
        if (to < from) throw ApiException(400, "BAD_AWAY_DATES", "The last day is before the first day")
        if (to < today) throw ApiException(400, "BAD_AWAY_DATES", "These dates are over already")
        val days = java.time.temporal.ChronoUnit.DAYS.between(from, to).toInt() + 1
        if (days > 120) throw ApiException(400, "BAD_AWAY_DATES", "A trip can be at most 120 days. Add a second one if it is longer")
        val clash = awayPeriods.firstOrNull { it.partyId == partyId && it.status != AwayStatus.CANCELLED && it.from <= away.to && away.from <= it.to }
        if (clash != null) throw ApiException(409, "AWAY_OVERLAPS", "These dates overlap days already noted: ${clash.from} to ${clash.to}")
        val created = AwayPeriod(
            id = "awy-${nextId++}", partyId = partyId, from = away.from, to = away.to, days = days,
            status = AwayStatus.PROPOSED, setBy = "owner", createdAt = nowIso(),
        )
        awayPeriods += created
        Log.i(TAG, "Away dates for $partyId entered; waiting for his tap")
        AwayResult(created)
    }

    override suspend fun cancelAway(partyId: String, awayId: String): AwayResult = io {
        val index = awayPeriods.indexOfFirst { it.id == awayId && it.partyId == partyId }
        if (index < 0) throw ApiException(404, "NOT_FOUND", "Away days not found")
        val a = awayPeriods[index]
        if (a.setBy != "owner") throw ApiException(403, "HIS_DATES", "He set these dates himself; only he can take them off")
        AwayResult(a.copy(status = AwayStatus.CANCELLED).also { awayPeriods[index] = it })
    }

    override suspend fun hallmarkTrips(lotId: String?): List<HallmarkTrip> = io {
        trips.filter { lotId == null || it.lot?.id == lotId }.sortedByDescending { OffsetDateTime.parse(it.sentAt).toInstant() }
    }

    override suspend fun sendToHallmarking(trip: NewHallmarkTrip, receiptJpeg: ByteArray?): HallmarkTrip = io {
        val centre = trip.centre.trim().replace(Regex("\\s+"), " ")
        if (centre.length < 2) throw ApiException(400, "BAD_DATA", "Give the centre's name")
        if (trip.lotId == null && trip.pieces == null) throw ApiException(400, "BAD_DATA", "Give the lot or the number of pieces")
        val lot = trip.lotId?.let { lots[it] ?: throw ApiException(404, "NOT_FOUND", "Lot not found") }
        val id = "hmt-${nextId++}"
        val photo = receiptJpeg?.let { File(photoDir, "$id.jpg").apply { parentFile?.mkdirs(); writeBytes(it) } }
        val created = HallmarkTrip(
            id = id, centre = centre, lot = lot?.let { LotRef(it.id, it.ref, it.item) }, pieces = trip.pieces,
            sentAt = trip.sentAt ?: nowIso(),
            receiptPhotoUrl = photo?.toURI()?.toString(), receiptPhotoSha256 = receiptJpeg?.let { PhotoHash.sha256Hex(it) },
            sent = trip.weight, purity = trip.weight?.let { lot?.let { l -> if (l.metal == "silver") "Silver ${l.purityPpt}" else when (l.purityPpt) { 916 -> "22K 916"; 750 -> "18K 750"; else -> "Gold ${l.purityPpt}" } } },
        )
        trips += created
        created
    }

    override suspend fun hallmarkBack(tripId: String, receivedAt: String?, receiptJpeg: ByteArray?, weight: String?): HallmarkTrip = io {
        val index = trips.indexOfFirst { it.id == tripId }
        if (index < 0) throw ApiException(404, "NOT_FOUND", "Hallmarking trip not found")
        val t = trips[index]
        if (t.receivedAt != null) throw ApiException(400, "ALREADY_BACK", "This trip is already marked as back")
        val at = receivedAt ?: nowIso()
        val minutes = java.time.Duration.between(OffsetDateTime.parse(t.sentAt), OffsetDateTime.parse(at)).toMinutes()
        if (minutes < 0) throw ApiException(400, "BACK_BEFORE_SENT", "It cannot come back before it was sent")
        // Grams: a trip that went with a weight is weighed back, never heavier than it went.
        val sentMg = t.sent?.let { toMg(it) }
        val backMg = if (sentMg != null) {
            val w = weight?.takeIf { Regex("^\\d{1,5}\\.\\d{3}$").matches(it) } ?: throw ApiException(400, "WEIGHT_BACK_NEEDED", "Weigh what came back from the centre")
            toMg(w).also { if (it > sentMg) throw ApiException(400, "BACK_EXCEEDS_SENT", "More came back ($w g) than was sent (${t.sent} g). Weigh again.") }
        } else null
        val photo = receiptJpeg?.let { File(photoDir, "$tripId-back.jpg").apply { parentFile?.mkdirs(); writeBytes(it) } }
        t.copy(
            back = backMg?.let { fromMg(it) },
            kept = if (sentMg != null && backMg != null) fromMg(sentMg - backMg) else null,
            receivedAt = at,
            turnaroundMinutes = minutes,
            receiptPhotoUrl = photo?.toURI()?.toString() ?: t.receiptPhotoUrl,
            receiptPhotoSha256 = receiptJpeg?.let { PhotoHash.sha256Hex(it) } ?: t.receiptPhotoSha256,
        ).also { trips[index] = it }
    }

    override suspend fun hallmarkCentres(): HallmarkCentres = io {
        val centres = turnaroundByCentre(trips)
        val usual = centres.firstOrNull { it.trips > 0 }
        HallmarkCentres(
            centres = centres.map { it.copy(usedByPlanner = it.centre == usual?.centre) },
            planner = usual?.let {
                if (it.measured && it.days != null) HallmarkPlan(it.centre, it.days, HallmarkSource.MEASURED, it.trips, it.medianMinutes)
                else HallmarkPlan(it.centre, 3, HallmarkSource.DEFAULT, it.trips, it.medianMinutes)
            } ?: HallmarkPlan(),
        )
    }

    // Money given: advances and part payments he signs for

    private val money = mutableListOf<MoneyEntry>()
    private val moneyCreatedAt = mutableMapOf<String, Long>()
    /** Settlements as the owner sees them; declared before the seed below fills it. */
    private val settlements = mutableListOf<Settlement>()

    init {
        seedMoney()
    }

    override suspend fun recordMoney(entry: NewMoneyEntry): MoneyEntry = io {
        entry.clientId?.let { cid -> money.firstOrNull { it.id == "m-$cid" }?.let { return@io it.copy(replayed = true) } }
        val party = parties.firstOrNull { it.id == entry.partyId } ?: throw ApiException(404, "NOT_FOUND", "Party not found")
        if (party.type == PartyType.SHOP) throw ApiException(400, "NOT_A_WORKER", "Advances and part payments are recorded for karigars and specialists")
        if (entry.amountPaise <= 0 || entry.amountPaise > 100_000_000) throw ApiException(400, "MONEY_INVALID", "This entry cannot be recorded: AMOUNT")
        val id = entry.clientId?.let { "m-$it" } ?: "m-${nextId++}"
        val at = nowIso()
        val created = MoneyEntry(
            id = id, partyId = party.id, party = PartyRef(party.id, party.name), kind = entry.kind,
            amountPaise = entry.amountPaise, amountText = rupeesText(entry.amountPaise), date = today.toString(), note = entry.note,
            status = MoneyStatus.PENDING, confirmations = listOf(Confirmation("giver", "app", "ok", at)), createdAt = at,
        )
        money.add(0, created)
        moneyCreatedAt[id] = clock()
        created
    }

    override suspend fun money(partyId: String?, status: String?): List<MoneyEntry> = io {
        settleMoney()
        money.filter { (partyId == null || it.partyId == partyId) && (status == null || it.status == status) }.sortedByDescending { it.date }
    }

    /**
     * Labour on returned pieces of closed lots at his rate (silver at his silver rate, none when it is not
     * set), less every entry he signed for, line by line. Payments against a settlement are never taken off.
     */
    override suspend fun settlementPreview(partyId: String): SettlementPreview = io {
        settleMoney()
        val party = parties.firstOrNull { it.id == partyId } ?: throw ApiException(404, "NOT_FOUND", "Party not found")
        val gold = party.terms?.labourPaisePerGram ?: 0L
        val silver = party.terms?.silverLabourPaisePerGram
        val paid = mutableMapOf<String, Long>()
        val lines = lots.values.filter { it.karigar.id == partyId && it.status == "closed" }.map { lot ->
            val piece = lot.loss?.piece ?: "0.000"
            val rate = if (lot.metal == "silver") silver else gold
            val labour = rate?.let { labourPaise(piece, it) } ?: 0L
            paid[lot.ref] = labour
            SettlementLotLine(lot.ref, lot.item, piece, rupeesText(labour), lot.metal, rate?.let { "${rupeesText(it)}/g" }, labourMissing = rate == null)
        }
        val labour = paid.values.sum()
        fun line(e: MoneyEntry) = MoneyLine(e.id, e.kind, e.date, e.amountPaise, rupeesText(-e.amountPaise))
        val mine = money.filter { it.partyId == partyId && it.kind != MoneyKind.PAYMENT }.sortedBy { it.date }
        val taken = mine.filter { it.status == MoneyStatus.LOCKED }
        val deducted = taken.sumOf { it.amountPaise }
        SettlementPreview(
            lines = lines, labour = rupeesText(labour), labourPaise = labour,
            money = SettlementMoney(
                lines = taken.map(::line), deductedPaise = deducted, deducted = rupeesText(deducted),
                waiting = mine.filter { it.status == MoneyStatus.PENDING }.map(::line),
                disputed = mine.filter { it.status == MoneyStatus.DISPUTED }.map(::line),
            ),
            netPaise = labour - deducted, net = rupeesText(labour - deducted),
            silverLabourMissing = lines.any { it.labourMissing },
        )
    }

    // Settlements and payments against the ones he approved

    private fun withPayment(s: Settlement): Settlement {
        if (s.status != Settlement.APPROVED) return s.copy(payment = null)
        val payments = money.filter { it.settlementId == s.id }.sortedBy { it.date }
        fun sum(status: String) = payments.filter { it.status == status }.sumOf { it.amountPaise + (it.tdsPaise ?: 0L) }
        val paid = sum(MoneyStatus.LOCKED)
        val waiting = sum(MoneyStatus.PENDING)
        val due = maxOf(0L, s.netPaise)
        val left = maxOf(0L, due - paid)
        return s.copy(
            payment = SettlementPayment(
                paidPaise = paid, paid = rupeesText(paid), tdsPaise = payments.filter { it.status == MoneyStatus.LOCKED }.sumOf { it.tdsPaise ?: 0L },
                waitingPaise = waiting, waiting = rupeesText(waiting), leftPaise = left, left = rupeesText(left),
                openPaise = maxOf(0L, left - waiting), payments = payments,
            ),
        )
    }

    override suspend fun settlements(partyId: String): List<Settlement> = io {
        settleMoney()
        settlements.filter { it.partyId == partyId }.sortedByDescending { it.createdAt }.map(::withPayment)
    }

    /** As the API: only against a settlement he approved, never more than is left counting waiting ones; waits for his OK. */
    override suspend fun recordPayment(settlementId: String, payment: NewPayment): MoneyEntry = io {
        payment.clientId?.let { cid -> money.firstOrNull { it.id == "m-$cid" }?.let { return@io it.copy(replayed = true) } }
        val s = settlements.firstOrNull { it.id == settlementId }?.let(::withPayment) ?: throw ApiException(404, "NOT_FOUND", "Settlement not found")
        val open = s.payment?.openPaise ?: throw ApiException(409, "SETTLEMENT_NOT_APPROVED", "A payment is recorded against a settlement he approved.")
        if (payment.amountPaise <= 0 || (payment.tdsPaise ?: 0L) < 0) throw ApiException(400, "PAYMENT_INVALID", "This payment cannot be recorded: AMOUNT")
        if (payment.mode !in PaymentMode.all) throw ApiException(400, "PAYMENT_INVALID", "This payment cannot be recorded: UNKNOWN_MODE")
        if (open <= 0) throw ApiException(409, "NOTHING_LEFT", "This settlement is paid already, or the rest waits for his OK.")
        if (payment.amountPaise + (payment.tdsPaise ?: 0L) > open) throw ApiException(400, "PAYMENT_MORE_THAN_LEFT", "This is more than is left to pay on the settlement.")
        val party = parties.first { it.id == s.partyId }
        val id = payment.clientId?.let { "m-$it" } ?: "m-${nextId++}"
        val at = nowIso()
        val created = MoneyEntry(
            id = id, partyId = party.id, party = PartyRef(party.id, party.name), kind = MoneyKind.PAYMENT,
            amountPaise = payment.amountPaise, amountText = rupeesText(payment.amountPaise), date = today.toString(),
            status = MoneyStatus.PENDING, confirmations = listOf(Confirmation("giver", "app", "ok", at)), createdAt = at,
            settlementId = s.id, mode = payment.mode, reference = payment.reference, tdsPaise = payment.tdsPaise?.takeIf { it > 0 },
            tdsText = payment.tdsPaise?.takeIf { it > 0 }?.let(::rupeesText),
        )
        money.add(0, created)
        moneyCreatedAt[id] = clock()
        created
    }

    /** Simulates the karigar tapping OK on money recorded in this session, as with weighings. Sample entries keep their state. */
    private fun settleMoney() {
        val now = clock()
        money.replaceAll { e ->
            val created = moneyCreatedAt[e.id]
            if (e.status != MoneyStatus.PENDING || created == null || now - created < confirmAfterMs) e
            else e.copy(status = MoneyStatus.LOCKED, lockedAt = nowIso(), confirmations = e.confirmations + Confirmation("receiver", "demo", "ok", nowIso()))
        }
    }

    private fun seedMoney() {
        fun entry(id: String, who: PartyRef, kind: String, paise: Long, daysAgo: Long, status: String, note: String?) {
            val at = isoDaysAgo(daysAgo, 18, 0)
            val signed = if (status == MoneyStatus.LOCKED) listOf(Confirmation("receiver", "whatsapp", "ok", at)) else emptyList()
            money += MoneyEntry(
                id = id, partyId = who.id, party = who, kind = kind, amountPaise = paise, amountText = rupeesText(paise),
                date = today.minusDays(daysAgo).toString(), note = note, status = status,
                confirmations = listOf(Confirmation("giver", "app", "ok", at)) + signed, createdAt = at,
                lockedAt = if (status == MoneyStatus.LOCKED) at else null,
            )
        }
        entry("m-1", PartyRef("p-manoj", "Manoj"), MoneyKind.ADVANCE, 200_000, 0, MoneyStatus.PENDING, "Weekly advance")
        entry("m-2", PartyRef("p-ravi", "Ravi"), MoneyKind.ADVANCE, 500_000, 9, MoneyStatus.LOCKED, "Weekly advance")
        entry("m-3", PartyRef("p-ravi", "Ravi"), MoneyKind.PART_PAYMENT, 300_000, 3, MoneyStatus.LOCKED, null)
        // Ravi approved his November settlement: ₹10,000.00 paid by bank transfer with ₹100.00 TDS taken off
        // (he said OK), ₹5,000.00 in cash still waiting for his OK.
        settlements += Settlement(
            id = "st-ravi-nov", partyId = "p-ravi", status = Settlement.APPROVED, labour = "₹42,000.00",
            lines = listOf(SettlementLotLine("9", "gold bangles", "120.000", "₹42,000.00", rate = "₹350.00/g")),
            netPaise = 3_400_000, net = rupeesText(3_400_000), createdAt = isoDaysAgo(12, 10, 0),
        )
        fun pay(id: String, paise: Long, tds: Long?, mode: String, daysAgo: Long, status: String, reference: String?) {
            val at = isoDaysAgo(daysAgo, 17, 0)
            money += MoneyEntry(
                id = id, partyId = "p-ravi", party = PartyRef("p-ravi", "Ravi"), kind = MoneyKind.PAYMENT, amountPaise = paise,
                amountText = rupeesText(paise), date = today.minusDays(daysAgo).toString(), status = status,
                confirmations = listOf(Confirmation("giver", "app", "ok", at)) + if (status == MoneyStatus.LOCKED) listOf(Confirmation("receiver", "whatsapp", "ok", at)) else emptyList(),
                createdAt = at, lockedAt = if (status == MoneyStatus.LOCKED) at else null,
                settlementId = "st-ravi-nov", mode = mode, reference = reference, tdsPaise = tds, tdsText = tds?.let(::rupeesText),
            )
        }
        pay("m-4", 990_000, 10_000, PaymentMode.BANK_TRANSFER, 8, MoneyStatus.LOCKED, "UTR 0001")
        pay("m-5", 500_000, null, PaymentMode.CASH, 1, MoneyStatus.PENDING, null)
    }

    // The server's side, imitated

    /** Simulates the karigar tapping OK on WhatsApp a few seconds after a weighing passes. */
    private fun settleConfirmations() {
        val now = clock()
        weighings.values.filter { it.status == WeighingStatus.PENDING }.forEach { w ->
            val created = weighingCreatedAt[w.id] ?: return@forEach
            if (now - created < confirmAfterMs) return@forEach
            val lot = lots[w.lotId] ?: return@forEach
            // via "demo": stands in for the karigar's WhatsApp tap, as POST /demo/simulate-reply does.
            val confirmation = Confirmation(side = "receiver", via = "demo", decision = "ok", at = nowIso())
            weighings[w.id] = w.copy(status = WeighingStatus.LOCKED, confirmations = w.confirmations + confirmation, lockedAt = nowIso())
            lots[lot.id] = applyLocked(lot, w)
            Log.i(TAG, "Simulated OK from ${lot.karigar.name} for ${w.id}")
        }
    }

    /** Issued and returned move only when a weighing locks. Confirming the scrap closes the lot. */
    private fun applyLocked(lot: Lot, w: Weighing): Lot {
        val gross = w.weight?.let(::toMg) ?: return lot
        // A returned piece counts by its net gold; its stones are not gold.
        val mg = w.net?.let(::toMg) ?: gross
        val soFar = lot.returnedSoFar ?: ReturnedSoFar()
        val fineMg = fineOf(mg, w.touch?.bp ?: touchBp(lot.touch ?: touchOfPurity(lot.purityPpt)))
        val fine = lot.fine ?: LotFine("0.000", "0.000", "0.000")
        val updated = when (w.direction) {
            Direction.ISSUE -> lot.copy(
                issued = fromMg(toMg(lot.issued) + mg),
                fine = LotFine(fromMg(toMg(fine.issued) + fineMg), fine.returned, fromMg(toMg(fine.out) + fineMg)),
            )
            Direction.RETURN -> {
                val piece = toMg(soFar.piece) + if (w.kind == Kind.SCRAP) 0 else mg
                val scrap = toMg(soFar.scrap) + if (w.kind == Kind.SCRAP) mg else 0
                val stones = w.stones?.takeIf { w.kind == Kind.PIECE }?.let { s ->
                    val before = lot.stones ?: LotStones("0.000", "0.000", "0.000")
                    LotStones(fromMg(toMg(before.gross) + gross), fromMg(toMg(before.stones) + toMg(s.weight)), fromMg(toMg(before.net) + mg))
                } ?: lot.stones
                lot.copy(
                    returned = fromMg(piece + scrap),
                    returnedSoFar = ReturnedSoFar(fromMg(piece), fromMg(scrap)),
                    stones = stones,
                    fine = LotFine(fine.issued, fromMg(toMg(fine.returned) + fineMg), fromMg(toMg(fine.out) - fineMg)),
                )
            }
            else -> lot
        }
        return if (w.direction == Direction.RETURN && w.kind == Kind.SCRAP) close(updated) else updated
    }

    private fun close(lot: Lot): Lot {
        val soFar = lot.returnedSoFar ?: ReturnedSoFar()
        val issued = toMg(lot.issued)
        val piece = toMg(soFar.piece)
        val scrap = toMg(soFar.scrap)
        val lossMg = issued - piece - scrap
        val lossBp = if (issued == 0L) 0 else ((lossMg * 10_000 + issued / 2) / issued).toInt()
        val verdict = when {
            lossMg < 0 -> "gain"
            lossBp > 100 -> "over_terms"
            lossBp >= 90 -> "near_limit"
            else -> "within_terms"
        }
        return lot.copy(
            status = "closed",
            loss = Loss(lot.issued, fromMg(piece), fromMg(scrap), fromMg(lossMg), lossBp, verdict),
            returnedSoFar = null,
            risk = Risk.ON_TRACK,
        )
    }

    /** Like the API's planner: the usual centre is measured at 2 days (4 trips back), so hallmarking takes 2, not the fixed 3. */
    private fun planBack(occasion: LocalDate): Plan {
        val hallmarkDays = 2
        val fitting = occasion.minusDays(11)
        val hallmark = fitting.minusDays(hallmarkDays.toLong())
        val due = hallmark.minusDays(4)
        return Plan(
            occasion.toString(), fitting.toString(), hallmark.toString(), due.toString(),
            hallmark = HallmarkPlan(USUAL_CENTRE, hallmarkDays, HallmarkSource.MEASURED, trips = 4, medianMinutes = 27 * 60),
        )
    }

    private suspend fun <T> io(block: suspend () -> T): T {
        delay(latencyMs)
        return mutex.withLock { block() }
    }

    private fun now(): OffsetDateTime = OffsetDateTime.ofInstant(java.time.Instant.ofEpochMilli(clock()), ist)

    private fun nowIso(): String = now().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME)

    private fun isoDaysAgo(days: Long, hour: Int, minute: Int): String =
        today.minusDays(days).atTime(hour, minute).atOffset(ist).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME)

    // Sample workshop. Placeholder names and numbers only.

    private val owner = User(id = "u-1", name = "Owner", role = "owner", workshopId = "ws-1", language = "en")

    private fun seed() {
        val karigarTerms = Terms(wastageBp = 100, labourPaisePerGram = 35_000, paymentDays = 14, whoHallmarks = "shop", scaleGapMg = 250, purityPpt = 916)
        val shopTerms = Terms(wastageBp = 80, labourPaisePerGram = 45_000, paymentDays = 14, whoHallmarks = "shop", scaleGapMg = 300, purityPpt = 916)
        // Every adult has read the current notice. Everyone but the hallmarking centre agreed to WhatsApp
        // messages, so messages to it would go as a link only. Rahul is under 18: his guardian has not said OK yet.
        fun optIn(days: Long, channel: String) = WhatsAppOptIn(OptInStatus.IN, isoDaysAgo(days, 11, 0), channel, FakeOptInWords.VERSION)
        val read = NoticeState(FakeOptInWords.NOTICE_VERSION, isoDaysAgo(20, 11, 0), FakeOptInWords.NOTICE_VERSION)
        parties += Party(
            "p-ravi", "Ravi", PartyType.KARIGAR, "ml", "+911000000001", karigarTerms, Balance("92.450", "148.720", "56.270"),
            whatsappOptIn = optIn(20, OptInChannel.IN_PERSON), notice = read,
        )
        parties += Party(
            "p-biswajit", "Biswajit", PartyType.KARIGAR, "bn", "+911000000002", karigarTerms, Balance("56.792", "56.792", "0.000"),
            whatsappOptIn = optIn(18, OptInChannel.PAPER), notice = read,
        )
        parties += Party(
            "p-manoj", "Manoj", PartyType.KARIGAR, "hi", "+911000000003", karigarTerms, Balance("44.426", "44.426", "0.000"),
            whatsappOptIn = optIn(15, OptInChannel.LINK), notice = read, silver = Balance("78.625", "78.625", "0.000"),
        )
        parties += Party(
            "p-ruby", "Ruby Jewellers", PartyType.SHOP, "en", "+911000000004", shopTerms, Balance("99.780", "99.780", "0.000"),
            whatsappOptIn = optIn(30, OptInChannel.IN_PERSON), notice = read,
        )
        parties += Party(
            "p-pearl", "Pearl Gold House", PartyType.SHOP, "ml", "+911000000005", shopTerms, Balance("85.000", "85.000", "0.000"),
            whatsappOptIn = optIn(30, OptInChannel.PAPER), notice = read,
        )
        parties += Party(
            "p-hallmark", "City Hallmarking Centre", PartyType.SPECIALIST, "en", "+911000000008", null, Balance("0.000"),
            notice = read,
        )
        parties += Party(
            "p-rahul", "Rahul", PartyType.KARIGAR, "bn", "+911000000006", karigarTerms, Balance("0.000", "0.000", "0.000"),
            under18 = true,
            guardian = Guardian("Tapan", "+911000000007", GuardianStatus.PENDING, null, OptInStatus.NONE),
            notice = NoticeState(current = FakeOptInWords.NOTICE_VERSION),
        )

        val ravi = PartyRef("p-ravi", "Ravi")
        val biswajit = PartyRef("p-biswajit", "Biswajit")
        val manoj = PartyRef("p-manoj", "Manoj")
        fun open(id: String, ref: String, k: PartyRef, item: String, due: LocalDate?, issued: String, risk: String, piece: String = "0.000", metal: String = "gold", purity: Int = 916, plan: Plan? = null) =
            Lot(
                id, ref, k, item, metal, purity, occasionDate = plan?.occasion, dueDate = due?.toString(), status = "open",
                issued = issued, returned = piece, loss = null, returnedSoFar = ReturnedSoFar(piece, "0.000"), risk = risk, plan = plan,
            )
        fun closed(id: String, ref: String, k: PartyRef, item: String, due: LocalDate, issued: String, piece: String, scrap: String, loss: String, lossBp: Int) =
            Lot(
                id, ref, k, item, "gold", 916, dueDate = due.toString(), status = "closed", issued = issued,
                returned = fromMg(toMg(piece) + toMg(scrap)), loss = Loss(issued, piece, scrap, loss, lossBp, "within_terms"),
                returnedSoFar = null, risk = Risk.ON_TRACK,
            )

        val bridalPlan = planBack(today.plusDays(19))
        listOf(
            open("l-16", "16", biswajit, "bangles, pair", today.plusDays(2), "62.000", Risk.WATCH, piece = "61.200"),
            open("l-18", "18", manoj, "bridal necklace", LocalDate.parse(bridalPlan.dueFromKarigar), "48.500", Risk.ON_TRACK, plan = bridalPlan),
            open("l-11", "11", manoj, "silver anklets", today.minusDays(3), "85.000", Risk.LATE, metal = "silver", purity = 925),
            open("l-17", "17", ravi, "ring set", today.plusDays(9), "24.500", Risk.ON_TRACK),
            closed("l-14", "14", ravi, "gold chain", today, "100.250", "98.900", "0.880", "0.470", 47),
            closed("l-9", "9", ravi, "earrings", today.minusDays(12), "20.000", "19.700", "0.160", "0.140", 70),
            // Stone-set bangles: 24 stones (7.50 ct) given with the gold, back set in the piece.
            open("l-19", "19", ravi, "stone-set bangles", today.plusDays(5), "50.120", Risk.ON_TRACK, piece = "49.600").copy(
                itemType = ItemType.STONE_SET,
                touch = "91.60",
                stones = LotStones("51.100", "1.500", "49.600"),
                fine = LotFine("45.910", "45.434", "0.476"),
            ),
        ).forEach { lots[it.id] = it.copy(touch = it.touch ?: touchOfPurity(it.purityPpt)) }
        // Bangles given at 91.70 came back tested at 91.20: below the 0.40 tolerance.
        lots["l-16"] = lots.getValue("l-16").copy(
            touch = "91.70",
            fine = LotFine("56.854", "55.814", "1.040"),
            touchCheck = TouchCheck("91.70", "91.20", "0.40", "below_tolerance"),
        )

        fun past(id: String, lotId: String, dir: String, kind: String, weight: String, days: Long, h: Int, m: Int) {
            val at = isoDaysAgo(days, h, m)
            weighings[id] = Weighing(
                id = id, lotId = lotId, direction = dir, kind = kind, weight = weight,
                phoneReading = "$weight g", cloudReading = weight, cloud = CloudInfo("sample", simulated = true), photoUrl = null,
                status = WeighingStatus.LOCKED, check = Check(true),
                confirmations = listOf(Confirmation("giver", "app", "ok", at), Confirmation("receiver", "whatsapp", "ok", at)),
                createdAt = at,
                lockedAt = at,
            )
        }
        past("w-1", "l-14", Direction.ISSUE, Kind.METAL, "100.250", 4, 10, 15)
        past("w-2", "l-14", Direction.RETURN, Kind.PIECE, "98.900", 1, 17, 5)
        past("w-3", "l-14", Direction.RETURN, Kind.SCRAP, "0.880", 1, 17, 9)
        past("w-4", "l-18", Direction.ISSUE, Kind.METAL, "48.500", 6, 11, 40)
        past("w-5", "l-11", Direction.ISSUE, Kind.METAL, "85.000", 10, 9, 30)
        past("w-6", "l-16", Direction.ISSUE, Kind.METAL, "62.000", 3, 12, 20)
        past("w-8", "l-16", Direction.RETURN, Kind.PIECE, "61.200", 0, 9, 40)
        past("w-7", "l-17", Direction.ISSUE, Kind.METAL, "24.500", 2, 16, 45)
        past("w-9", "l-19", Direction.ISSUE, Kind.METAL, "50.120", 3, 10, 5)
        past("w-10", "l-19", Direction.RETURN, Kind.PIECE, "51.100", 0, 11, 20)
        weighings["w-9"] = weighings.getValue("w-9").copy(stones = Stones(24, "1.500", "7.50"), touch = TouchInfo("91.60", 9160))
        weighings["w-10"] = weighings.getValue("w-10").copy(stones = Stones(24, "1.500", "7.50"), touch = TouchInfo("91.60", 9160), gross = "51.100", net = "49.600")
        weighings["w-6"] = weighings.getValue("w-6").copy(touch = TouchInfo("91.70", 9170, measured = true))
        weighings["w-8"] = weighings.getValue("w-8").copy(
            touch = TouchInfo("91.20", 9120, measured = true),
            check = Check(true, listOf(Finding("TOUCH_BELOW_ISSUE", "warn", "Touch 91.20 is below the 91.70 given out, by more than the agreed 0.40. Fine gold is short. A melt and fire assay settles it."))),
        )

        fun draft(
            id: String, kind: String, lotId: String?, partyId: String?, title: String, body: String, reason: String,
            hoursAgo: Long, source: String, model: String? = null, confidence: Int? = null,
        ) {
            actions += AgentAction(
                id = id, kind = kind, lotId = lotId, partyId = partyId, title = title, body = body, reason = reason,
                data = buildJsonObject { if (source == ActionSource.SIMULATED) put("simulated", true) },
                status = "pending",
                source = source,
                model = model,
                confidence = confidence?.let { JsonPrimitive(it) },
                createdAt = OffsetDateTime.now(ist).minusHours(hoursAgo).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME),
            )
        }
        draft(
            "a-1", "reminder", "l-11", "p-manoj", "Reminder to Manoj",
            "Namaste Manoj. Lot 11, silver anklets, 85.000 g, was due back 3 days ago. Could you bring it this week? Golden Hands Works.",
            "Lot 11 is 3 days past its due date and Manoj has not reported it done. Your rule is to remind after 2 days.",
            1, ActionSource.LYZR, model = "gpt-4.1-mini", confidence = 92,
        )
        draft(
            "a-2", "challan", "l-14", "p-ruby", "Delivery challan for Ruby Jewellers",
            "Lot 14, gold chain, 98.900 g, 22K (916). Job-work return with 0.880 g scrap. Challan ready to print.",
            "Lot 14 is closed and both sides confirmed every weighing. A challan must travel with the piece.",
            3, ActionSource.RULE,
        )
        draft(
            "a-3", "labour_bill", "l-14", "p-ruby", "Labour bill to Ruby Jewellers",
            "Lot 14 gold chain, 98.900 g at ₹350.00 per gram. Labour ₹34,615.00 plus 5% GST. Total ₹36,345.75.",
            "The chain is ready to deliver. Amounts come from the API's paper rules, not from a model.",
            3, ActionSource.RULE,
        )
        // Complaints: one open from Biswajit by WhatsApp 10 days ago, one from Ravi already answered, and one
        // open from Manoj by voice 3 days ago.
        grievances.add(
            "g-1", GrievanceParty("p-biswajit", "Biswajit", "bn"),
            "The weight on my receipt for lot 16 is not what I saw on the scale. Please check the photo.",
            GrievanceVia.WHATSAPP, today.minusDays(10).atTime(19, 20).atOffset(ist), lotId = "l-16",
        )
        grievances.add(
            "g-2", GrievanceParty("p-ravi", "Ravi", "ml"),
            "I did not get the receipt for lot 9.",
            GrievanceVia.LINK, today.minusDays(20).atTime(9, 5).atOffset(ist), lotId = "l-9",
        )
        grievances.answer("g-2", "Sent it again on WhatsApp. Sorry for the delay.", today.minusDays(18).atTime(10, 30).atOffset(ist))
        // A voice complaint from Manoj, with what the speech model heard in his language. The audio is a
        // generated tone (FakeVoiceNote), not a recording of anyone.
        grievances.add(
            "g-3", GrievanceParty("p-manoj", "Manoj", "hi"),
            "शिकायत: लॉट 11 की पायल का वज़न मेरी पर्ची से मेल नहीं खाता। फ़ोटो फिर से भेजो।",
            GrievanceVia.VOICE, today.minusDays(3).atTime(20, 40).atOffset(ist), lotId = "l-11",
            audioUrl = FakeVoiceNote.uri(voiceDir),
        )

        seedPlanner()
        draft(
            "a-4", "payment_match", null, "p-pearl", "Payment from Pearl Gold House",
            "₹18,375.00 received by UPI matches the labour bill for Lot 13. Mark it paid?",
            "A pasted bank SMS matched an open bill by amount and name. The bank feed is simulated.",
            26, ActionSource.SIMULATED,
        )
        // Decided elsewhere, so it left Needs you on its own: Biswajit confirmed at the bench.
        actions += AgentAction(
            id = "a-5", kind = "alert", lotId = "l-16", partyId = "p-biswajit", title = "Biswajit cannot be reached on WhatsApp",
            body = "Otto did not send the weight to confirm. Give Biswajit this link in person or on a call.",
            reason = "Biswajit has not agreed to WhatsApp messages from the workshop", status = ActionStatus.RESOLVED, source = ActionSource.RULE,
            createdAt = OffsetDateTime.now(ist).minusHours(30).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME),
            decidedAt = OffsetDateTime.now(ist).minusHours(28).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME),
            resolvedWhy = "Confirmed by both sides. The weight is locked.",
        )
    }

    /**
     * The Planner's sample facts. Biswajit is away for four days from tomorrow, which pushes Lot 16
     * past its due date. Hallmarking trips at two centres: the usual one has four back (about a day
     * each, so it is measured), the other two (too few) and one still at the centre with Lot 14.
     */
    private fun seedPlanner() {
        val from = today.plusDays(1)
        val to = today.plusDays(4)
        awayPeriods += AwayPeriod(
            id = "awy-biswajit", partyId = "p-biswajit", from = from.toString(), to = to.toString(), days = 4,
            status = AwayStatus.CONFIRMED, setBy = "karigar", createdAt = isoDaysAgo(1, 19, 10), confirmedAt = isoDaysAgo(1, 19, 10),
        )
        lots["l-16"]?.let { lots["l-16"] = it.copy(risk = Risk.LATE, away = LotAway(from.toString(), to.toString(), today.plusDays(6).toString(), 4)) }

        fun trip(id: String, centre: String, daysAgo: Long, hours: Long?, pieces: Int?, lot: LotRef? = null) {
            val sent = today.minusDays(daysAgo).atTime(10, 30).atOffset(ist)
            val back = hours?.let { sent.plusHours(it) }
            trips += HallmarkTrip(
                id = id, centre = centre, lot = lot, pieces = pieces,
                sentAt = sent.format(DateTimeFormatter.ISO_OFFSET_DATE_TIME),
                receivedAt = back?.format(DateTimeFormatter.ISO_OFFSET_DATE_TIME),
                turnaroundMinutes = hours?.let { it * 60 },
            )
        }
        trip("hmt-1", USUAL_CENTRE, 34, 26, 12)
        trip("hmt-2", USUAL_CENTRE, 27, 30, 8)
        trip("hmt-3", USUAL_CENTRE, 20, 22, 15)
        trip("hmt-4", USUAL_CENTRE, 13, 28, 10)
        trip("hmt-5", OTHER_CENTRE, 30, 99, 20)
        trip("hmt-6", OTHER_CENTRE, 16, 120, 18)
        trip("hmt-7", OTHER_CENTRE, 1, null, null, LotRef("l-14", "14", "gold chain"))
    }

    companion object {
        private const val TAG = "OttoFakeApi"
        const val USUAL_CENTRE = "Sample Hallmarking Centre"
        const val OTHER_CENTRE = "Town Assay Centre"

        /**
         * The server's turnaround per centre, imitated: the median of the last 10 trips back (lower whole
         * mean of the two middle ones when even), any part of a day counted as a day, measured from 3 trips.
         */
        fun turnaroundByCentre(trips: List<HallmarkTrip>): List<CentreTurnaround> =
            trips.groupBy { it.centre.trim().lowercase() }.values.map { group ->
                val latest = group.sortedByDescending { OffsetDateTime.parse(it.sentAt).toInstant() }
                val minutes = latest.filter { it.receivedAt != null }.take(10).map {
                    it.turnaroundMinutes ?: java.time.Duration.between(OffsetDateTime.parse(it.sentAt), OffsetDateTime.parse(it.receivedAt)).toMinutes()
                }.sorted()
                val median = when {
                    minutes.isEmpty() -> null
                    minutes.size % 2 == 1 -> minutes[minutes.size / 2]
                    else -> (minutes[minutes.size / 2 - 1] + minutes[minutes.size / 2]) / 2
                }
                CentreTurnaround(
                    centre = latest.first().centre,
                    trips = minutes.size,
                    medianMinutes = median,
                    days = median?.let { maxOf(1L, (it + 1439) / 1440).toInt() },
                    measured = minutes.size >= 3,
                    atCentre = group.count { it.receivedAt == null },
                    lastSentAt = latest.first().sentAt,
                )
            }.sortedWith(compareByDescending<CentreTurnaround> { it.trips }.thenByDescending { it.lastSentAt?.let { t -> OffsetDateTime.parse(t).toInstant() } })
        private val NUMBER = Regex("(\\d{1,6})[.,](\\d{1,4})")

        /** The fake server's reading of display text, three decimals only (like the real Checker). */
        fun parseDisplay(raw: String?): String? {
            val match = NUMBER.find(raw?.replace(Regex("\\s+"), "") ?: return null) ?: return null
            val (whole, frac) = match.destructured
            if (frac.length != 3 || whole.length > 5) return null
            return "${whole.trimStart('0').ifEmpty { "0" }}.$frac"
        }

        /** A typical seven-segment misread (2 and 8, 6 and 8, 1 and 7) on the last whole digit. */
        fun misread(reading: String): String {
            val dot = reading.indexOf('.')
            val i = dot - 1
            val swapped = when (reading[i]) {
                '2' -> '8'; '8' -> '6'; '6' -> '8'; '1' -> '7'; '7' -> '1'; else -> '8'
            }
            return reading.substring(0, i) + swapped + reading.substring(i + 1)
        }

        fun toMg(text: String): Long {
            val negative = text.startsWith("-")
            val (whole, frac) = text.removePrefix("-").split('.').let { it[0] to (it.getOrElse(1) { "0" }.padEnd(3, '0').take(3)) }
            val mg = whole.toLong() * 1000 + frac.toLong()
            return if (negative) -mg else mg
        }

        /** Labour on a returned piece, rounded half up to the paisa, in whole numbers only: 98.900 g at ₹350 -> 3461500. */
        fun labourPaise(piece: String, ratePaisePerGram: Long): Long = (toMg(piece) * ratePaisePerGram + 500) / 1000

        /** 346150000 -> "₹34,61,500.00", Indian grouping, as the API writes it. */
        fun rupeesText(paise: Long): String {
            val sign = if (paise < 0) "-" else ""
            val abs = kotlin.math.abs(paise)
            val digits = (abs / 100).toString()
            val last3 = digits.takeLast(3)
            val rest = digits.dropLast(3)
            val grouped = if (rest.isEmpty()) last3 else rest.reversed().chunked(2).joinToString(",").reversed() + "," + last3
            return "$sign₹$grouped.${(abs % 100).toString().padStart(2, '0')}"
        }
        /** "91.70" -> 9170. */
        fun touchBp(touch: String): Int = (Units.scaled(touch, 2) ?: 0L).toInt()

        /** 916 -> "91.60": a lot with no touch of its own counts at its purity. */
        fun touchOfPurity(ppt: Int): String = "${ppt / 10}.${(ppt % 10) * 10}".let { if (it.substringAfter('.').length == 1) it + "0" else it }

        /** Fine metal at a touch: nearest milligram, half away from zero, the API's one rule. */
        fun fineOf(mg: Long, touchBp: Int): Long = (mg * touchBp + 5_000) / 10_000

        fun fromMg(mg: Long): String {
            val sign = if (mg < 0) "-" else ""
            val abs = kotlin.math.abs(mg)
            return "$sign${abs / 1000}.${(abs % 1000).toString().padStart(3, '0')}"
        }
    }
}
