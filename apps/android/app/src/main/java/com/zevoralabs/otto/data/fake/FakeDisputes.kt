package com.zevoralabs.otto.data.fake

import com.zevoralabs.otto.data.api.ApiException
import com.zevoralabs.otto.data.model.BoardAlert
import com.zevoralabs.otto.data.model.Check
import com.zevoralabs.otto.data.model.CloudInfo
import com.zevoralabs.otto.data.model.Confirmation
import com.zevoralabs.otto.data.model.Direction
import com.zevoralabs.otto.data.model.Dispute
import com.zevoralabs.otto.data.model.DisputeActions
import com.zevoralabs.otto.data.model.DisputeAssay
import com.zevoralabs.otto.data.model.DisputeCorrection
import com.zevoralabs.otto.data.model.DisputeDetail
import com.zevoralabs.otto.data.model.DisputeKind
import com.zevoralabs.otto.data.model.DisputeLotRef
import com.zevoralabs.otto.data.model.DisputeParty
import com.zevoralabs.otto.data.model.DisputePrimary
import com.zevoralabs.otto.data.model.DisputeSaid
import com.zevoralabs.otto.data.model.DisputeStage
import com.zevoralabs.otto.data.model.DisputeStep
import com.zevoralabs.otto.data.model.DisputeWeighing
import com.zevoralabs.otto.data.model.DisputeWeighingRef
import com.zevoralabs.otto.data.model.Finding
import com.zevoralabs.otto.data.model.Kind
import com.zevoralabs.otto.data.model.Lot
import com.zevoralabs.otto.data.model.Party
import com.zevoralabs.otto.data.model.TouchInfo
import com.zevoralabs.otto.data.model.Weighing
import com.zevoralabs.otto.data.model.WeighingStatus
import com.zevoralabs.otto.ui.format.TouchText

/**
 * The fake server's ladder, ported from packages/domain/src/disputes.ts so the sample answers the way the
 * API does. Only the fake uses it: screens show the `actions` the server sends.
 */
object FakeLadder {
    val STAGES = listOf(DisputeStage.SCALE_GAP, DisputeStage.THIRD_SCALE, DisputeStage.ASSAY, DisputeStage.NEUTRAL_PERSON)

    private fun base(kind: String) =
        if (kind == DisputeKind.TOUCH) listOf(DisputeStage.SCALE_GAP, DisputeStage.ASSAY, DisputeStage.NEUTRAL_PERSON)
        else listOf(DisputeStage.SCALE_GAP, DisputeStage.THIRD_SCALE, DisputeStage.NEUTRAL_PERSON)

    fun ladder(kind: String, reached: List<String> = emptyList()): List<String> = STAGES.filter { it in base(kind) || it in reached }

    fun canAdvance(from: String, to: String): Boolean =
        from != DisputeStage.CLOSED && to in STAGES && STAGES.indexOf(to) > STAGES.indexOf(from)

    fun next(stage: String, kind: String): String? =
        if (stage == DisputeStage.CLOSED) null else base(kind).firstOrNull { canAdvance(stage, it) } ?: STAGES.firstOrNull { canAdvance(stage, it) }

    fun actions(stage: String, kind: String, assayRecorded: Boolean): DisputeActions {
        if (stage == DisputeStage.CLOSED) return DisputeActions()
        val next = next(stage, kind)
        val recordAssay = stage == DisputeStage.ASSAY
        val primary = when {
            stage == DisputeStage.SCALE_GAP && next != null -> DisputePrimary.ADVANCE
            recordAssay && !assayRecorded -> DisputePrimary.ASSAY
            else -> DisputePrimary.CLOSE
        }
        return DisputeActions(next, STAGES.filter { canAdvance(stage, it) }, recordAssay, close = true, primary = primary)
    }
}

/**
 * Disputes in the sample workshop: one weight at the third scale, one touch at the assay centre, and one
 * closed whose agreed weight waits for his OK. Same rules as the API: forward only, the assay needs a
 * centre, closing never changes the reading and makes a new weighing that counts only after his OK.
 * Placeholder names and numbers only.
 */
internal class FakeDisputes(
    private val weighings: MutableMap<String, Weighing>,
    private val lots: MutableMap<String, Lot>,
    private val parties: () -> List<Party>,
    private val nowIso: () -> String,
    /** Hands a new agreed weighing to the simulated karigar, who taps OK a few seconds later. */
    private val track: (String) -> Unit,
) {
    private class Rec(
        val id: String,
        val weighingId: String,
        val kind: String,
        var stage: String,
        val reason: String,
        /** A party id (he tapped Problem) or the owner's user id. */
        val openedBy: String,
        val createdAt: String,
        var outcome: String? = null,
        var closedAt: String? = null,
        var assayCentre: String? = null,
        var assayTouch: String? = null,
        var assayNote: String? = null,
        var assayAt: String? = null,
        var correctionId: String? = null,
        val steps: MutableList<DisputeStep> = mutableListOf(),
    )

    private val recs = mutableListOf<Rec>()

    /** His words with a Problem, by weighing. */
    private val notes = mutableMapOf<String, String>()
    private var nextId = 1

    // Reads

    fun list(status: String?, lotId: String?, partyId: String?): List<Dispute> =
        recs.sortedByDescending { it.createdAt }
            .filter { status == null || (status == "open") == (it.stage != DisputeStage.CLOSED) }
            .mapNotNull { r ->
                val w = weighings[r.weighingId] ?: return@mapNotNull null
                val lot = lots[w.lotId] ?: return@mapNotNull null
                if (lotId != null && lot.id != lotId) return@mapNotNull null
                if (partyId != null && lot.karigar.id != partyId) return@mapNotNull null
                Dispute(
                    id = r.id, kind = r.kind, stage = r.stage, reason = r.reason, outcome = r.outcome,
                    assay = assayOf(r),
                    weighing = DisputeWeighingRef(w.id, w.weight, w.touch?.takeIf { it.measured }?.value, w.status, w.direction),
                    correction = r.correctionId?.let { weighings[it] }?.let { DisputeCorrection(it.id, it.weight, it.touch?.value, it.status) },
                    lot = DisputeLotRef(lot.id, lot.ref, lot.item),
                    party = lot.karigar,
                    openedBy = openedBy(r, lot),
                    createdAt = r.createdAt,
                    closedAt = r.closedAt,
                )
            }

    fun detail(id: String): DisputeDetail {
        val r = rec(id)
        val w = weighings.getValue(r.weighingId)
        val lot = lots.getValue(w.lotId)
        val party = parties().first { it.id == lot.karigar.id }
        val by = openedBy(r, lot)
        val said = (saidOn(w, lot) + if (by == "workshop") listOf(DisputeSaid("giver", OWNER, "problem", "app", r.reason, r.createdAt)) else emptyList())
            .sortedBy { it.at ?: "" }
        val c = r.correctionId?.let { weighings[it] }
        return DisputeDetail(
            id = r.id, kind = r.kind, stage = r.stage, reason = r.reason, outcome = r.outcome, openedBy = by,
            createdAt = r.createdAt, closedAt = r.closedAt,
            ladder = FakeLadder.ladder(r.kind, r.steps.map { it.stage }),
            usualGap = if (r.kind == DisputeKind.WEIGHT) FakeOttoApi.fromMg((party.terms?.scaleGapMg ?: 300).toLong()) else "0.40",
            assay = assayOf(r),
            weighing = DisputeWeighing(
                id = w.id, direction = w.direction, kind = w.kind, weight = w.weight,
                touch = w.touch?.takeIf { it.measured }?.value, status = w.status, photoUrl = w.photoUrl, slipUrl = w.touch?.slipUrl,
                phoneReading = w.phoneReading, cloudReading = w.cloudReading, stones = w.stones, findings = w.allFindings,
                capturedAt = w.createdAt, createdAt = w.createdAt, said = said,
            ),
            correction = c?.let { DisputeCorrection(it.id, it.weight, it.touch?.value, it.status, it.createdAt, it.lockedAt, saidOn(it, lot)) },
            lot = DisputeLotRef(lot.id, lot.ref, lot.item, lot.metal, purityText(lot), lot.touch),
            party = DisputeParty(party.id, party.name, party.language),
            steps = r.steps.toList(),
            actions = FakeLadder.actions(r.stage, r.kind, r.assayTouch != null),
        )
    }

    /** Each open dispute is a line in Needs you, as the API's board alerts are. */
    fun alerts(): List<BoardAlert> = list("open", null, null).map { d ->
        val what = if (d.kind == DisputeKind.TOUCH && d.weighing.touch != null) "touch ${d.weighing.touch}" else "${d.weighing.weight ?: "a weight"} g"
        BoardAlert("dispute", d.lot.id, "${d.party.name} and the workshop differ on $what: Lot ${d.lot.ref} ${d.lot.item}", d.id, d.party.id)
    }

    // Changes

    fun advance(id: String, stage: String, note: String, assayCentre: String?) {
        val r = rec(id)
        if (r.stage == DisputeStage.CLOSED) throw ApiException(400, "CLOSED", "This dispute is closed")
        if (stage !in FakeLadder.STAGES) throw ApiException(400, "BAD_REQUEST", "stage must be third_scale, assay or neutral_person")
        if (!FakeLadder.canAdvance(r.stage, stage)) throw ApiException(400, "BAD_STAGE", "Disputes only move forward")
        val centre = assayCentre?.trim()?.takeIf { it.length >= 2 }
        if (stage == DisputeStage.ASSAY && centre == null) throw ApiException(400, "ASSAY_CENTRE", "Name the assay centre both sides agreed on")
        if (note.length > 500) throw ApiException(400, "BAD_REQUEST", "The note is too long")
        r.stage = stage
        if (stage == DisputeStage.ASSAY) r.assayCentre = centre
        r.steps += DisputeStep("moved", stage, note, centre.takeIf { stage == DisputeStage.ASSAY }, at = nowIso(), by = OWNER)
    }

    fun assay(id: String, touch: String, note: String?) {
        val r = rec(id)
        if (r.stage != DisputeStage.ASSAY) throw ApiException(400, "NOT_AT_ASSAY", "Send the dispute to an assay centre first")
        val value = TouchText.normalize(touch) ?: throw ApiException(400, "BAD_TOUCH", "Touch must be above 0 and at most 100, like 91.45")
        r.assayTouch = value
        r.assayNote = note
        r.assayAt = nowIso()
        r.steps += DisputeStep("assayed", DisputeStage.ASSAY, note, r.assayCentre, value, at = r.assayAt, by = OWNER)
    }

    fun close(id: String, outcome: String, agreedWeight: String?, agreedTouch: String?) {
        val r = rec(id)
        if (r.stage == DisputeStage.CLOSED) throw ApiException(400, "CLOSED", "This dispute is already closed")
        if (outcome.trim().length < 3) throw ApiException(400, "BAD_REQUEST", "Write what was decided")
        if (agreedWeight != null && !Regex("^\\d{1,5}\\.\\d{3}$").matches(agreedWeight)) throw ApiException(400, "BAD_REQUEST", "Weight like 12.480")
        val touch = agreedTouch?.let { TouchText.normalize(it) ?: throw ApiException(400, "BAD_TOUCH", "Touch must be above 0 and at most 100, like 91.45") }
        val w = weighings.getValue(r.weighingId)
        val at = nowIso()
        if (agreedWeight != null || touch != null) {
            val weight = agreedWeight ?: w.weight
            if (weight == null || FakeOttoApi.toMg(weight) <= 0) throw ApiException(400, "AGREED_WEIGHT_NEEDED", "Write the weight both sides agreed")
            val stoneMg = w.stones?.weight?.let(FakeOttoApi::toMg) ?: 0
            if (stoneMg > FakeOttoApi.toMg(weight)) throw ApiException(400, "STONES_EXCEED_GROSS", "The stones weigh more than the agreed weight")
            val c = correctionOf(w, "w-agreed-${nextId++}", weight, touch, r.id, at)
            weighings[c.id] = c
            r.correctionId = c.id
            track(c.id)
        }
        r.stage = DisputeStage.CLOSED
        r.outcome = outcome.trim()
        r.closedAt = at
        r.steps += DisputeStep("closed", DisputeStage.CLOSED, r.outcome, weight = agreedWeight, touch = touch, at = at, by = OWNER)
    }

    // Sample

    /** Called once by the fake server after its people, lots and weighings exist. */
    fun seed(isoDaysAgo: (Long, Int, Int) -> String) {
        // Manoj's bridal necklace: 12.000 g given, his scale said 11.700, more than the usual 0.250 g gap.
        disputed("w-d1", "l-18", Direction.ISSUE, Kind.METAL, "12.000", isoDaysAgo(1, 11, 20), isoDaysAgo(1, 11, 24), "whatsapp", "My scale shows 11.700")
        open("dsp-1", "w-d1", DisputeKind.WEIGHT, "p-manoj", "My scale shows 11.700", isoDaysAgo(1, 11, 24)).apply {
            moved(DisputeStage.THIRD_SCALE, "The gap is 0.300 g, more than our usual 0.250 g. Both weigh it at the hallmarking centre.", isoDaysAgo(1, 15, 0))
        }

        // Ravi's ring set came back tested at 91.00 against 91.60 given. He says his gold is 91.60: off to the assay centre.
        disputed("w-d2", "l-17", Direction.RETURN, Kind.PIECE, "24.050", isoDaysAgo(2, 16, 10), isoDaysAgo(2, 16, 14), "bench", "My gold is 91.60. Test it again.", touch = "91.00")
        weighings["w-d2"] = weighings.getValue("w-d2").copy(
            check = Check(true, listOf(Finding("TOUCH_BELOW_ISSUE", "warn", "Touch 91.00 is below the 91.60 given out, by more than the agreed 0.40. Fine gold is short. A melt and fire assay settles it."))),
        )
        open("dsp-2", "w-d2", DisputeKind.TOUCH, "p-ravi", "My gold is 91.60. Test it again.", isoDaysAgo(2, 16, 14)).apply {
            moved(DisputeStage.ASSAY, "Both named the centre. A sample goes for melt and fire assay.", isoDaysAgo(1, 10, 30), centre = ASSAY_CENTRE)
            assayCentre = ASSAY_CENTRE
        }

        // Biswajit's bangles: 12.500 g given, his scale said 12.150. The third scale read 12.480; that waits for his OK.
        disputed("w-d3", "l-16", Direction.ISSUE, Kind.METAL, "12.500", isoDaysAgo(3, 10, 0), isoDaysAgo(3, 10, 5), "whatsapp", "I got 12.150 on my scale")
        open("dsp-3", "w-d3", DisputeKind.WEIGHT, "p-biswajit", "I got 12.150 on my scale", isoDaysAgo(3, 10, 5)).apply {
            moved(DisputeStage.THIRD_SCALE, "The gap is 0.350 g, more than our usual 0.250 g. Both weigh it at the hallmarking centre.", isoDaysAgo(3, 12, 0))
            val closedAt = isoDaysAgo(2, 12, 30)
            val agreed = correctionOf(weighings.getValue("w-d3"), "w-d4", "12.480", null, id, closedAt)
            // A sample: it keeps waiting for his OK (not handed to the simulated tap).
            weighings[agreed.id] = agreed
            correctionId = agreed.id
            stage = DisputeStage.CLOSED
            outcome = "The third scale read 12.480 g. Both accept it."
            this.closedAt = closedAt
            steps += DisputeStep("closed", DisputeStage.CLOSED, outcome, weight = "12.480", at = closedAt, by = OWNER)
        }
    }

    private fun disputed(id: String, lotId: String, dir: String, kind: String, weight: String, at: String, problemAt: String, via: String, note: String, touch: String? = null) {
        val lot = lots.getValue(lotId)
        weighings[id] = Weighing(
            id = id, lotId = lotId, direction = dir, kind = kind, weight = weight,
            phoneReading = "$weight g", cloudReading = weight, cloud = CloudInfo("sample", simulated = true), photoUrl = null,
            status = WeighingStatus.DISPUTED, check = Check(true),
            confirmations = listOf(Confirmation("giver", "app", "ok", at), Confirmation("receiver", via, "problem", problemAt)),
            createdAt = at,
            touch = touch?.let { TouchInfo(it, FakeOttoApi.touchBp(it), measured = true) } ?: lot.touch?.let { TouchInfo(it, FakeOttoApi.touchBp(it)) },
            gross = weight,
            net = weight,
        )
        notes[id] = note
    }

    private fun open(id: String, weighingId: String, kind: String, by: String, reason: String, at: String): Rec {
        val r = Rec(id, weighingId, kind, DisputeStage.SCALE_GAP, reason, by, at)
        val lot = lots.getValue(weighings.getValue(weighingId).lotId)
        r.steps += DisputeStep("opened", DisputeStage.SCALE_GAP, reason, at = at, by = lot.karigar.name)
        recs += r
        return r
    }

    private fun Rec.moved(to: String, note: String, at: String, centre: String? = null) {
        stage = to
        steps += DisputeStep("moved", to, note, centre, at = at, by = OWNER)
    }

    private fun correctionOf(w: Weighing, id: String, weight: String, touch: String?, disputeId: String, at: String): Weighing {
        val stoneMg = w.stones?.weight?.let(FakeOttoApi::toMg) ?: 0
        val net = if (w.direction == Direction.RETURN && w.kind == Kind.PIECE) FakeOttoApi.fromMg(FakeOttoApi.toMg(weight) - stoneMg) else weight
        return w.copy(
            id = id,
            weight = weight,
            phoneReading = null,
            cloudReading = null,
            cloud = null,
            status = WeighingStatus.PENDING,
            check = Check(true, listOf(Finding("AGREED_AFTER_DISPUTE", "warn", "Agreed after dispute $disputeId on weighing ${w.id}. It counts only after his OK."))),
            findings = emptyList(),
            // The owner's side signs as he closes, as with any weighing he takes.
            confirmations = listOf(Confirmation("giver", "app", "ok", at)),
            createdAt = at,
            lockedAt = null,
            touch = touch?.let { TouchInfo(it, FakeOttoApi.touchBp(it), measured = true) } ?: w.touch,
            gross = weight,
            net = net,
        )
    }

    private fun saidOn(w: Weighing, lot: Lot): List<DisputeSaid> = w.confirmations.map { c ->
        DisputeSaid(
            side = c.side ?: "",
            name = if (c.side == "giver") OWNER else lot.karigar.name,
            decision = c.decision ?: "",
            via = c.via,
            note = notes[w.id].takeIf { c.side == "receiver" && c.decision == "problem" },
            at = c.at,
        )
    }

    private fun openedBy(r: Rec, lot: Lot) = if (r.openedBy == lot.karigar.id) "karigar" else "workshop"

    private fun assayOf(r: Rec) = r.assayCentre?.let { DisputeAssay(it, r.assayTouch, r.assayNote, r.assayAt) }

    private fun rec(id: String) = recs.firstOrNull { it.id == id } ?: throw ApiException(404, "NOT_FOUND", "Dispute not found")

    private fun purityText(lot: Lot) =
        if (lot.metal == "silver") "Silver ${lot.purityPpt}" else when (lot.purityPpt) { 916 -> "22K 916"; 750 -> "18K 750"; 999 -> "24K 999"; else -> "Gold ${lot.purityPpt}" }

    companion object {
        const val OWNER = "Owner"
        const val ASSAY_CENTRE = "Sample Assay Centre, Thrissur"
    }
}
