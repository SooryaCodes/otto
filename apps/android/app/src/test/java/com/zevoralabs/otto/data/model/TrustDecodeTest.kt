package com.zevoralabs.otto.data.model

import com.zevoralabs.otto.data.api.OttoJson
import kotlinx.serialization.builtins.ListSerializer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Trust batch shapes (feat/trust contract) decode, and older responses without them still do. */
class TrustDecodeTest {
    @Test
    fun `party carries under 18, guardian, opt-in, notice and the open window`() {
        val party = OttoJson.decodeFromString(
            Party.serializer(),
            """{"id":"pty_demo_rahul","name":"Rahul","type":"karigar","language":"bn","whatsapp":"+911000000006",
            "under18":true,"guardian":{"name":"Tapan","whatsapp":"+911000000007","status":"pending","decidedAt":null,"optIn":"none"},
            "whatsappOptIn":{"status":"in","at":"2026-12-01T05:00:00.000Z","channel":"in_person","version":"whatsapp-2026-12-01"},
            "notice":{"version":null,"at":null,"current":"notice-2026-12-01"},"windowOpenUntil":"2026-12-02T05:00:00.000Z"}""",
        )
        assertTrue(party.under18)
        assertEquals("Tapan", party.guardian!!.name)
        assertEquals(GuardianStatus.PENDING, party.guardian.status)
        assertEquals(OptInStatus.NONE, party.guardian.optIn)
        assertEquals(OptInStatus.IN, party.whatsappOptIn.status)
        assertEquals(OptInChannel.IN_PERSON, party.whatsappOptIn.channel)
        assertNull(party.notice.version)
        assertEquals("notice-2026-12-01", party.notice.current)
        assertTrue(party.notice.needed)
        assertEquals("2026-12-02T05:00:00.000Z", party.windowOpenUntil)
    }

    @Test
    fun `the notice is needed until the current version is read, and never on an API without it`() {
        assertTrue(NoticeState(version = "notice-2026-11-01", current = "notice-2026-12-01").needed)
        assertFalse(NoticeState(version = "notice-2026-12-01", at = "2026-12-08T10:00:00.000Z", current = "notice-2026-12-01").needed)
        assertFalse(NoticeState().needed)
    }

    @Test
    fun `a party from an older API without the trust fields still decodes`() {
        val parties = OttoJson.decodeFromString(
            ListSerializer(Party.serializer()),
            """[{"id":"pty_demo_ravi","name":"Ravi","type":"karigar","language":"ml","whatsapp":"+911000000001",
            "terms":null,"balance":{"heldFine":"45.910"}}]""",
        )
        val ravi = parties.single()
        assertFalse(ravi.under18)
        assertNull(ravi.guardian)
        assertEquals(OptInStatus.NONE, ravi.whatsappOptIn.status)
        assertNull(ravi.notice.version)
        assertFalse(ravi.notice.needed)
        assertNull(ravi.windowOpenUntil)
    }

    @Test
    fun `a null guardian and null opt-in fields decode`() {
        val party = OttoJson.decodeFromString(
            Party.serializer(),
            """{"id":"p","name":"Shafeeq","type":"specialist","under18":false,"guardian":null,
            "whatsappOptIn":{"status":"none","at":null,"channel":null,"version":null},"windowOpenUntil":null}""",
        )
        assertNull(party.guardian)
        assertNull(party.whatsappOptIn.channel)
    }

    @Test
    fun `owner grievances decode with the party and the clock`() {
        val list = OttoJson.decodeFromString(
            ListSerializer(OwnerGrievance.serializer()),
            """[{"id":"grv_1","partyId":"pty_demo_biswajit","lotId":null,"text":"The scrap weight looks wrong.","via":"whatsapp",
            "status":"open","state":"overdue","raisedAt":"2026-08-20T10:00:00.000Z","dueDate":"2026-11-18","daysLeft":-12,"overdue":true,
            "answer":null,"answeredAt":null,"answeredLate":false,"audioUrl":null,
            "party":{"id":"pty_demo_biswajit","name":"Biswajit","language":"bn"}},
            {"id":"grv_2","partyId":"pty_demo_ravi","lotId":"lot_demo_2","text":"Voice note","via":"voice","status":"answered",
            "state":"answered","raisedAt":"2026-11-01T10:00:00.000Z","dueDate":"2027-01-30","daysLeft":85,"overdue":false,
            "answer":"Checked, it was right.","answeredAt":"2026-11-06T10:00:00.000Z","answeredLate":false,
            "audioUrl":"http://localhost:4000/v1/files/a.ogg","party":{"id":"pty_demo_ravi","name":"Ravi","language":"ml"}}]""",
        )
        val late = list[0]
        assertEquals("Biswajit", late.party!!.name)
        assertEquals(GrievanceVia.WHATSAPP, late.via)
        assertEquals(GrievanceState.OVERDUE, late.state)
        assertEquals(-12, late.daysLeft)
        assertTrue(late.overdue)
        assertEquals("2026-11-18", late.dueDate)
        val answered = list[1]
        assertEquals(GrievanceState.ANSWERED, answered.status)
        assertEquals("Checked, it was right.", answered.answer)
        assertEquals("lot_demo_2", answered.lotId)
        assertEquals("http://localhost:4000/v1/files/a.ogg", answered.audioUrl)
    }

    @Test
    fun `a karigar's grievance has no party`() {
        val g = OttoJson.decodeFromString(
            Grievance.serializer(),
            """{"id":"grv_3","partyId":"p","text":"Hello there","via":"link","status":"open","state":"open",
            "raisedAt":"2026-11-30T10:00:00.000Z","dueDate":"2027-02-28","daysLeft":90,"overdue":false}""",
        )
        assertNull(g.party)
        assertNull(g.answer)
        assertEquals(90, g.daysLeft)
    }

    @Test
    fun `opt-in words decode as shown text`() {
        val words = OttoJson.decodeFromString(
            ShownText.serializer(),
            """{"version":"whatsapp-2026-12-01","lang":"bn","text":"Sample Gold Works ...","sha256":"d155f5"}""",
        )
        assertEquals("bn", words.lang)
        assertEquals("whatsapp-2026-12-01", words.version)
    }

    @Test
    fun `a new adult party sends under18 false and leaves guardian and opt-in out`() {
        val body = OttoJson.encodeToString(
            NewParty.serializer(),
            NewParty("Ravi", PartyType.KARIGAR, "ml", "+911000000001", Terms(100, 35_000, 14, "shop", 250, 916)),
        )
        assertTrue(body.contains("\"under18\":false"))
        assertFalse(body.contains("guardian"))
        assertFalse(body.contains("optIn"))
    }

    @Test
    fun `a new under-18 party sends the guardian and both opt-ins`() {
        val body = OttoJson.encodeToString(
            NewParty.serializer(),
            NewParty(
                "Rahul", PartyType.KARIGAR, "bn", "+911000000006", Terms(100, 35_000, 14, "shop", 250, 916),
                under18 = true,
                guardian = NewGuardian("Tapan", "+911000000007", OptInChoice(OptInChannel.PAPER)),
                optIn = OptInChoice(OptInChannel.IN_PERSON),
            ),
        )
        assertTrue(body.contains("\"under18\":true"))
        assertTrue(body.contains("\"guardian\":{\"name\":\"Tapan\",\"whatsapp\":\"+911000000007\",\"optIn\":{\"channel\":\"paper\"}}"))
        assertTrue(body.endsWith("\"optIn\":{\"channel\":\"in_person\"}}"))
    }
}
