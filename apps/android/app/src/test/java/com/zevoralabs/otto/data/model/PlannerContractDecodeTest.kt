package com.zevoralabs.otto.data.model

import com.zevoralabs.otto.data.api.OttoJson
import kotlinx.serialization.builtins.ListSerializer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Planner responses (away days, hallmarking trips, centres) as the API sends them, sample workshop. */
class PlannerContractDecodeTest {
    @Test
    fun `lot pushed late by away days carries the dates and the plan its measured hallmarking`() {
        val lot = OttoJson.decodeFromString(
            Lot.serializer(),
            """{"id":"lot_demo_1","ref":"L1","karigar":{"id":"pty_demo_biswajit","name":"Biswajit"},"item":"Bridal necklace","metal":"gold",
            "purityPpt":916,"occasionDate":"2027-01-09","dueDate":"2026-12-22","status":"open","agreedWastageBp":450,"issued":"62.000",
            "returned":"0.000","loss":null,"returnedSoFar":{"piece":"0.000","scrap":"0.000"},"risk":"late",
            "away":{"from":"2026-12-06","to":"2026-12-09","projected":"2026-12-26","lateByDays":4},
            "plan":{"occasion":"2027-01-09","fitting":"2026-12-29","hallmarkFrom":"2026-12-27","dueFromKarigar":"2026-12-23",
            "hallmark":{"centre":"Sample Hallmarking Centre","days":2,"source":"measured","trips":4,"medianMinutes":1620}},"weighings":[]}""",
        )
        assertEquals("late", lot.risk)
        assertEquals(LotAway("2026-12-06", "2026-12-09", "2026-12-26", 4), lot.away)
        assertEquals(HallmarkPlan("Sample Hallmarking Centre", 2, HallmarkSource.MEASURED, 4, 1620), lot.plan!!.hallmark)
    }

    @Test
    fun `an older server without the new fields still decodes`() {
        val lot = OttoJson.decodeFromString(
            Lot.serializer(),
            """{"id":"l","ref":"L9","karigar":{"id":"k","name":"Ravi"},"item":"Ring","metal":"gold","purityPpt":916,"status":"open",
            "plan":{"occasion":"2027-01-09","fitting":"2026-12-29","hallmarkFrom":"2026-12-26","dueFromKarigar":"2026-12-22"}}""",
        )
        assertNull(lot.away)
        assertNull(lot.plan!!.hallmark)
        val party = OttoJson.decodeFromString(Party.serializer(), """{"id":"p","name":"Ravi","type":"karigar"}""")
        assertFalse(party.voiceReceipts)
    }

    @Test
    fun `party carries its voice receipt setting`() {
        val party = OttoJson.decodeFromString(
            Party.serializer(),
            """{"id":"pty_demo_ravi","name":"Ravi","type":"karigar","language":"ml","whatsapp":"+911000000001","hasBenchPin":true,
            "voiceReceipts":true,"terms":{"wastageBp":50,"labourPaisePerGram":35000,"paymentDays":14,"whoHallmarks":"shop","scaleGapMg":300,
            "purityPpt":916,"wastageIsWage":false},"balance":{"heldFine":"45.910","issuedFine":"45.910","returnedFine":"0.000"},"openLots":[]}""",
        )
        assertTrue(party.voiceReceipts)
    }

    @Test
    fun `away periods and the result of entering one`() {
        val list = OttoJson.decodeFromString(
            ListSerializer(AwayPeriod.serializer()),
            """[{"id":"awy_1","partyId":"pty_demo_manoj","from":"2026-12-01","to":"2026-12-03","days":3,"status":"proposed","setBy":"owner",
            "createdAt":"2026-11-30T14:00:00.000Z","confirmedAt":null}]""",
        )
        assertEquals(AwayStatus.PROPOSED, list.single().status)
        assertEquals("owner", list.single().setBy)
        val result = OttoJson.decodeFromString(
            AwayResult.serializer(),
            """{"away":{"id":"awy_2","partyId":"pty_demo_ravi","from":"2026-12-02","to":"2026-12-05","days":4,"status":"confirmed","setBy":"karigar",
            "createdAt":"2026-11-30T14:00:00.000Z","confirmedAt":"2026-11-30T14:00:00.000Z"},
            "affected":[{"lotId":"lot_demo_2","ref":"L2","item":"Stone-set bangles","dueDate":"2026-12-02","projected":"2026-12-06","lateByDays":4}],"drafted":2}""",
        )
        assertEquals(4, result.affected.single().lateByDays)
        assertEquals(2, result.drafted)
        assertEquals(AwayResult(list.single()), OttoJson.decodeFromString(AwayResult.serializer(), """{"away":${OttoJson.encodeToString(AwayPeriod.serializer(), list.single())}}"""))
    }

    @Test
    fun `hallmarking trips, one back and one still at the centre`() {
        val trips = OttoJson.decodeFromString(
            ListSerializer(HallmarkTrip.serializer()),
            """[{"id":"hmt_1","centre":"New Test Centre","lot":{"id":"lot_x","ref":"L7","item":"Set"},"pieces":null,
            "sentAt":"2026-11-25T08:00:00.000Z","receivedAt":"2026-11-30T08:00:00.000Z","turnaroundMinutes":7200,
            "receiptPhotoUrl":"http://localhost:4025/v1/files/ws_demo/hallmarking/hmt_1.jpg","receiptPhotoSha256":"ab12"},
            {"id":"hmt_2","centre":"Town Assay Centre","lot":null,"pieces":6,"sentAt":"2026-11-29T05:00:00.000Z","receivedAt":null,
            "turnaroundMinutes":null,"receiptPhotoUrl":null,"receiptPhotoSha256":null}]""",
        )
        assertEquals(7200L, trips[0].turnaroundMinutes)
        assertEquals("L7", trips[0].lot!!.ref)
        assertNull(trips[1].receivedAt)
        assertEquals(6, trips[1].pieces)
    }

    @Test
    fun `centres with their measured turnaround and what the Planner uses`() {
        val c = OttoJson.decodeFromString(
            HallmarkCentres.serializer(),
            """{"centres":[{"centre":"Sample Hallmarking Centre","trips":4,"medianMinutes":1620,"days":2,"measured":true,"atCentre":0,
            "lastSentAt":"2026-11-17T05:00:00.000Z","usedByPlanner":true},
            {"centre":"Town Assay Centre","trips":2,"medianMinutes":6570,"days":5,"measured":false,"atCentre":1,"lastSentAt":"2026-11-29T05:00:00.000Z","usedByPlanner":false}],
            "planner":{"centre":"Sample Hallmarking Centre","days":2,"source":"measured","trips":4,"medianMinutes":1620},"fallbackDays":3,"minTrips":3,"lastTrips":10}""",
        )
        assertTrue(c.centres[0].measured)
        assertFalse(c.centres[1].measured)
        assertEquals(1, c.centres[1].atCentre)
        assertEquals(HallmarkSource.MEASURED, c.planner!!.source)
        assertEquals(3, c.fallbackDays)
    }
}
