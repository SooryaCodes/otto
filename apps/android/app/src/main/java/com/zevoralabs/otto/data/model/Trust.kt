package com.zevoralabs.otto.data.model

import kotlinx.serialization.Serializable

/*
 * Trust batch shapes (feat/trust contract): a guardian for anyone under 18, WhatsApp opt-in,
 * the privacy notice a person last read, and complaints (grievances) with their 90-day clock.
 * Every field has a default, so a Party from an older API still decodes. The API decides every
 * rule; the app only shows these values.
 */

object GuardianStatus {
    const val PENDING = "pending"
    const val CONFIRMED = "confirmed"
    const val REFUSED = "refused"
}

object OptInStatus {
    const val IN = "in"
    const val OUT = "out"
    const val NONE = "none"
}

/** How a person agreed to WhatsApp messages. The owner can record only in person or on paper. */
object OptInChannel {
    const val IN_PERSON = "in_person"
    const val PAPER = "paper"
    const val LINK = "link"
    const val WHATSAPP = "whatsapp"
}

/** The guardian of a person under 18, and whether they said OK. */
@Serializable
data class Guardian(
    val name: String = "",
    val whatsapp: String = "",
    val status: String = GuardianStatus.PENDING,
    val decidedAt: String? = null,
    /** The guardian's own WhatsApp opt-in: in, out or none. */
    val optIn: String = OptInStatus.NONE,
)

@Serializable
data class WhatsAppOptIn(
    val status: String = OptInStatus.NONE,
    val at: String? = null,
    val channel: String? = null,
    val version: String? = null,
)

/** `version` is the notice the person last read; `current` is the API's NOTICE_VERSION. */
@Serializable
data class NoticeState(
    val version: String? = null,
    val at: String? = null,
    val current: String = "",
) {
    /** They must read the current notice before they can confirm anything. Unknown on an API without the notice. */
    val needed: Boolean get() = current.isNotBlank() && version != current
}

/**
 * GET /notice?lang=: the privacy notice in one language, exactly as the API stores it when it is
 * shown. `lines[0]` is the title, "" separates blocks and "- " starts a list item.
 */
@Serializable
data class PrivacyNoticeText(
    val version: String,
    val lang: String,
    val text: String,
    val sha256: String,
    val lines: List<String> = emptyList(),
    val draft: Boolean = true,
)

/** POST /parties `noticeShown` and POST /parties/:id/notice: the owner showed the notice in person or on paper. */
@Serializable
data class NoticeShown(val channel: String)

/** POST /parties: the person (or guardian) agreed face to face or on a signed paper. */
@Serializable
data class OptInChoice(val channel: String)

/** POST /parties: required when the person is under 18. */
@Serializable
data class NewGuardian(
    val name: String,
    val whatsapp: String,
    val optIn: OptInChoice? = null,
)

/** A text exactly as shown, with what proves it later (GET /whatsapp/opt-in-words). */
@Serializable
data class ShownText(
    val version: String,
    val lang: String,
    val text: String,
    val sha256: String,
)

// Complaints (grievances)

object GrievanceVia {
    const val LINK = "link"
    const val WHATSAPP = "whatsapp"
    const val VOICE = "voice"
    const val IN_PERSON = "in_person"
}

object GrievanceState {
    const val OPEN = "open"
    const val ANSWERED = "answered"
    const val OVERDUE = "overdue"
}

@Serializable
data class GrievanceParty(val id: String, val name: String = "", val language: String = "en")

/**
 * A complaint and its clock. The karigar's account gets it without [party]; the owner's list
 * (GET /grievances, see [OwnerGrievance]) adds who raised it.
 */
@Serializable
data class Grievance(
    val id: String,
    val partyId: String = "",
    val lotId: String? = null,
    val text: String = "",
    val via: String = GrievanceVia.LINK,
    val status: String = GrievanceState.OPEN,
    /** open, answered or overdue. */
    val state: String = GrievanceState.OPEN,
    val raisedAt: String = "",
    /** YYYY-MM-DD. */
    val dueDate: String = "",
    /** Negative when late. */
    val daysLeft: Int = 0,
    val overdue: Boolean = false,
    val answer: String? = null,
    val answeredAt: String? = null,
    val answeredLate: Boolean = false,
    /** Set when the complaint came as a voice note. */
    val audioUrl: String? = null,
    /** Owner endpoints only: who raised it. */
    val party: GrievanceParty? = null,
)

/** GET /grievances and POST /grievances/:id/answer: a [Grievance] with its `party`. */
typealias OwnerGrievance = Grievance

@Serializable
data class AnswerRequest(val answer: String)
