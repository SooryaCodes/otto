package com.zevoralabs.otto.data.model

import kotlinx.serialization.Serializable

/*
 * Disputes and assay (API.md "Disputes and assay"). When the numbers differ: the usual gap between the
 * two scales first, then a third scale both named (a weight) or a melt and fire assay (a touch), then a
 * neutral person. The app shows what the API sends, including what may be done now (`actions`); it never
 * works out the ladder itself. Closing never changes the reading: what both agreed is a new weighing that
 * waits for the karigar's OK.
 */

object DisputeStage {
    const val SCALE_GAP = "scale_gap"
    const val THIRD_SCALE = "third_scale"
    const val ASSAY = "assay"
    const val NEUTRAL_PERSON = "neutral_person"
    const val CLOSED = "closed"
}

object DisputeKind {
    const val WEIGHT = "weight"
    const val TOUCH = "touch"
}

/** What the API says the workshop may do now (rules in @otto/domain disputes.ts). */
object DisputePrimary {
    const val ADVANCE = "advance"
    const val ASSAY = "assay"
    const val CLOSE = "close"
}

/** The disputed weighing as GET /disputes lists it. */
@Serializable
data class DisputeWeighingRef(
    val id: String,
    val weight: String? = null,
    val touch: String? = null,
    val status: String = "",
    val direction: String = "",
)

/** One side's word on a weighing: OK or Problem, how, when, and any note. */
@Serializable
data class DisputeSaid(
    /** giver (the workshop) or receiver (the karigar). */
    val side: String = "",
    val name: String? = null,
    /** ok or problem. */
    val decision: String = "",
    val via: String? = null,
    val note: String? = null,
    val at: String? = null,
)

/** What both agreed when the dispute closed: a new weighing that counts only after his OK. */
@Serializable
data class DisputeCorrection(
    val id: String,
    val weight: String? = null,
    val touch: String? = null,
    /** pending (waiting for his OK), locked, or disputed again. */
    val status: String = WeighingStatus.PENDING,
    val createdAt: String? = null,
    val lockedAt: String? = null,
    val said: List<DisputeSaid> = emptyList(),
)

@Serializable
data class DisputeAssay(
    val centre: String = "",
    val touch: String? = null,
    val note: String? = null,
    val at: String? = null,
)

@Serializable
data class DisputeLotRef(
    val id: String,
    val ref: String = "",
    val item: String = "",
    val metal: String = "gold",
    /** "22K 916", as the API writes it. */
    val purity: String? = null,
    /** The touch the lot was given out at. */
    val touch: String? = null,
)

/** GET /disputes, newest first. */
@Serializable
data class Dispute(
    val id: String,
    val kind: String = DisputeKind.WEIGHT,
    val stage: String = DisputeStage.SCALE_GAP,
    val reason: String = "",
    val outcome: String? = null,
    val assay: DisputeAssay? = null,
    val weighing: DisputeWeighingRef,
    val correction: DisputeCorrection? = null,
    val lot: DisputeLotRef,
    val party: PartyRef,
    /** karigar (he tapped Problem) or workshop (raised on a weighing still waiting). */
    val openedBy: String = "karigar",
    val createdAt: String? = null,
    val closedAt: String? = null,
) {
    val open: Boolean get() = stage != DisputeStage.CLOSED
}

/** The weighing as it was read, with what each side said about it. */
@Serializable
data class DisputeWeighing(
    val id: String,
    val direction: String = "",
    val kind: String = "",
    val weight: String? = null,
    val touch: String? = null,
    val status: String = "",
    val photoUrl: String? = null,
    val slipUrl: String? = null,
    val phoneReading: String? = null,
    val cloudReading: String? = null,
    val stones: Stones? = null,
    val findings: List<Finding> = emptyList(),
    val capturedAt: String? = null,
    val createdAt: String? = null,
    val said: List<DisputeSaid> = emptyList(),
)

/** One step from the workshop's chain: opened, moved up, assayed or closed, with its note. */
@Serializable
data class DisputeStep(
    /** opened, moved, assayed or closed. */
    val kind: String = "",
    val stage: String = "",
    val note: String? = null,
    val centre: String? = null,
    val touch: String? = null,
    val weight: String? = null,
    val at: String? = null,
    val by: String? = null,
)

@Serializable
data class DisputeActions(
    /** The usual next step, or null at the last one. */
    val next: String? = null,
    /** Every step it may move to from here, in order. */
    val advance: List<String> = emptyList(),
    val recordAssay: Boolean = false,
    val close: Boolean = false,
    /** advance, assay or close: the one action the screen leads with. Null once closed. */
    val primary: String? = null,
)

@Serializable
data class DisputeParty(val id: String, val name: String, val language: String = "en")

/** GET /disputes/:id: everything the dispute screen shows. */
@Serializable
data class DisputeDetail(
    val id: String,
    val kind: String = DisputeKind.WEIGHT,
    val stage: String = DisputeStage.SCALE_GAP,
    val reason: String = "",
    val outcome: String? = null,
    val openedBy: String = "karigar",
    val createdAt: String? = null,
    val closedAt: String? = null,
    /** The steps that settle this kind, in order. */
    val ladder: List<String> = emptyList(),
    /** The usual gap both accept: grams for a weight ("0.250"), touch for a touch ("0.40"). */
    val usualGap: String? = null,
    val assay: DisputeAssay? = null,
    val weighing: DisputeWeighing,
    val correction: DisputeCorrection? = null,
    val lot: DisputeLotRef,
    val party: DisputeParty,
    val steps: List<DisputeStep> = emptyList(),
    val actions: DisputeActions = DisputeActions(),
)

/** POST /disputes/:id/advance. The centre is needed when moving to the assay. */
@Serializable
data class AdvanceDispute(val stage: String, val note: String, val assayCentre: String? = null)

/** POST /disputes/:id/assay: the touch printed on the assay certificate. */
@Serializable
data class AssayResult(val touch: String, val note: String? = null)

/** POST /disputes/:id/close: what a person decided, and what both now accept. */
@Serializable
data class CloseDispute(val outcome: String, val agreedWeight: String? = null, val agreedTouch: String? = null)
