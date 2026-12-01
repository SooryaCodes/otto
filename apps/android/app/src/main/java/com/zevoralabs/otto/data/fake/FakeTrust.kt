package com.zevoralabs.otto.data.fake

import com.zevoralabs.otto.camera.PhotoHash
import com.zevoralabs.otto.data.api.ApiException
import com.zevoralabs.otto.data.model.Grievance
import com.zevoralabs.otto.data.model.GrievanceParty
import com.zevoralabs.otto.data.model.GrievanceState
import com.zevoralabs.otto.data.model.ShownText
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit

/**
 * The WhatsApp opt-in words, copied byte for byte from `optInWords` in
 * packages/domain/src/privacy.ts. Same words and workshop name give the same SHA-256 as the API
 * (FakeTrustTest checks it for "Sample Gold Works").
 */
internal object FakeOptInWords {
    const val VERSION = "whatsapp-2026-12-01"
    const val NOTICE_VERSION = "notice-2026-12-01"

    private val templates: Map<String, (String) -> String> = mapOf(
        "en" to { w -> "${w} will send you WhatsApp messages about the gold you are given and return: weights to confirm, receipts, reminders, settlements and answers to complaints. No advertising. Reply STOP at any time to end them." },
        "ml" to { w -> "${w} നിങ്ങൾക്ക് തരുന്നതും നിങ്ങൾ തിരികെ തരുന്നതുമായ സ്വർണത്തെക്കുറിച്ച് WhatsApp മെസേജുകൾ അയക്കും: ഉറപ്പിക്കാനുള്ള തൂക്കങ്ങൾ, രസീതുകൾ, ഓർമ്മപ്പെടുത്തലുകൾ, സെറ്റിൽമെന്റുകൾ, പരാതികൾക്കുള്ള മറുപടികൾ. പരസ്യങ്ങളില്ല. നിർത്താൻ എപ്പോൾ വേണമെങ്കിലും STOP എന്ന് മറുപടി അയക്കുക." },
        "hi" to { w -> "${w} आपको दिए और आपके लौटाए सोने के बारे में WhatsApp मैसेज भेजेगी: पक्का करने के लिए वज़न, रसीदें, याद दिलाना, हिसाब और शिकायतों के जवाब। कोई विज्ञापन नहीं। बंद करने के लिए कभी भी STOP लिखकर भेजें।" },
        "bn" to { w -> "${w} আপনাকে দেওয়া আর আপনার ফেরত দেওয়া সোনা নিয়ে WhatsApp মেসেজ পাঠাবে: নিশ্চিত করার ওজন, রসিদ, মনে করানো, হিসাব আর অভিযোগের উত্তর। কোনো বিজ্ঞাপন নয়। বন্ধ করতে যেকোনো সময় STOP লিখে পাঠান।" },
        "ta" to { w -> "${w} உங்களுக்கு கொடுக்கும், நீங்கள் திருப்பும் தங்கம் பற்றி WhatsApp செய்திகளை அனுப்பும்: உறுதி செய்ய வேண்டிய எடைகள், ரசீதுகள், நினைவூட்டல்கள், கணக்குத் தீர்வுகள், புகார்களுக்கான பதில்கள். விளம்பரம் இல்லை. நிறுத்த எப்போது வேண்டுமானாலும் STOP என்று பதில் அனுப்புங்கள்." },
    )

    /** An unknown language falls back to English, and says so in `lang`. */
    fun words(lang: String, workshop: String): ShownText {
        val chosen = if (lang in templates) lang else "en"
        val text = templates.getValue(chosen)(workshop)
        return ShownText(VERSION, chosen, text, PhotoHash.sha256Hex(text.toByteArray(Charsets.UTF_8)))
    }
}

/**
 * Complaints with the API's 90-day clock (`grievanceClock` in packages/domain/src/trust.ts),
 * worked out against today on every read so the sample stays right on any day.
 */
internal class FakeGrievances(private val today: () -> LocalDate, private val now: () -> OffsetDateTime) {
    private class Row(var grievance: Grievance, val raisedAt: OffsetDateTime, var answeredOn: LocalDate? = null)

    private val rows = mutableListOf<Row>()

    fun add(id: String, party: GrievanceParty, text: String, via: String, raisedAt: OffsetDateTime, lotId: String? = null) {
        rows += Row(
            Grievance(id = id, partyId = party.id, lotId = lotId, text = text, via = via, raisedAt = raisedAt.format(ISO), party = party),
            raisedAt = raisedAt,
        )
    }

    /** Newest first. `open` includes overdue ones, as the API does. */
    fun list(status: String?): List<Grievance> =
        rows.sortedByDescending { it.raisedAt }.map(::withClock).filter { status == null || it.status == status }

    fun answer(id: String, text: String, at: OffsetDateTime = now()): Grievance {
        val row = rows.firstOrNull { it.grievance.id == id }
            ?: throw ApiException(404, "GRIEVANCE_NOT_FOUND", "No complaint with this id.")
        if (row.answeredOn != null) throw ApiException(409, "GRIEVANCE_ANSWERED", "This complaint already has an answer.")
        val answer = text.trim()
        if (answer.length !in 2..1000) throw ApiException(400, "VALIDATION", "An answer needs 2 to 1000 characters.")
        row.grievance = row.grievance.copy(answer = answer, answeredAt = at.format(ISO))
        row.answeredOn = at.toLocalDate()
        return withClock(row)
    }

    private fun withClock(row: Row): Grievance {
        val due = row.raisedAt.toLocalDate().plusDays(ANSWER_DAYS)
        val answeredOn = row.answeredOn
        return if (answeredOn != null) {
            row.grievance.copy(
                status = GrievanceState.ANSWERED, state = GrievanceState.ANSWERED, dueDate = due.toString(),
                daysLeft = ChronoUnit.DAYS.between(answeredOn, due).toInt(), overdue = false, answeredLate = answeredOn > due,
            )
        } else {
            val left = ChronoUnit.DAYS.between(today(), due).toInt()
            row.grievance.copy(
                status = GrievanceState.OPEN, state = if (left < 0) GrievanceState.OVERDUE else GrievanceState.OPEN,
                dueDate = due.toString(), daysLeft = left, overdue = left < 0, answeredLate = false,
            )
        }
    }

    private companion object {
        /** DPDP Rules 2025: GRIEVANCE_ANSWER_DAYS in the domain. */
        const val ANSWER_DAYS = 90L
        val ISO: DateTimeFormatter = DateTimeFormatter.ISO_OFFSET_DATE_TIME
    }
}
