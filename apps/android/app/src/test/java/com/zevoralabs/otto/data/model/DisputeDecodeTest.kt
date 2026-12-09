package com.zevoralabs.otto.data.model

import com.zevoralabs.otto.data.api.OttoJson
import kotlinx.serialization.builtins.ListSerializer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** GET /disputes and GET /disputes/:id as the API sends them (sample workshop, placeholder names). */
class DisputeDecodeTest {
    @Test
    fun `one dispute decodes with the reading, what each side said, its steps and what may be done now`() {
        val d = OttoJson.decodeFromString(
            DisputeDetail.serializer(),
            """{"id":"dsp_demo_1","kind":"weight","stage":"third_scale","reason":"My scale shows 7.500","outcome":null,"openedBy":"karigar",
            "createdAt":"2026-12-09T17:40:01.120Z","closedAt":null,"ladder":["scale_gap","third_scale","neutral_person"],"usualGap":"0.300","assay":null,
            "weighing":{"id":"wgh_demo_12","direction":"issue","kind":"metal","weight":"8.000","touch":null,"status":"disputed",
            "photoUrl":"http://localhost:4033/v1/files/ws_demo/photos/wgh_demo_12.svg","slipUrl":null,"phoneReading":"8.000","cloudReading":"8.000",
            "stones":null,"findings":[],"capturedAt":"2026-12-09T17:40:00.900Z","createdAt":"2026-12-09T17:40:00.910Z",
            "said":[{"side":"giver","name":"Owner","decision":"ok","via":"app","note":null,"at":"2026-12-09T17:40:00.950Z"},
            {"side":"receiver","name":"Biswajit","decision":"problem","via":"demo","note":"My scale shows 7.500","at":"2026-12-09T17:40:01.100Z"}]},
            "correction":null,"lot":{"id":"lot_demo_1","ref":"L1","item":"Bridal necklace","metal":"gold","purity":"22K 916","touch":"91.60"},
            "party":{"id":"pty_demo_biswajit","name":"Biswajit","language":"bn"},
            "steps":[{"kind":"opened","stage":"scale_gap","note":"My scale shows 7.500","at":"2026-12-09T17:40:01.130Z","by":"Biswajit"},
            {"kind":"moved","stage":"third_scale","note":"The gap is 0.500 g, more than our usual 0.300 g.","centre":null,"at":"2026-12-09T17:40:01.140Z","by":"Owner"}],
            "actions":{"next":"neutral_person","advance":["assay","neutral_person"],"recordAssay":false,"close":true,"primary":"close"}}""",
        )
        assertEquals(DisputeStage.THIRD_SCALE, d.stage)
        assertEquals(listOf("scale_gap", "third_scale", "neutral_person"), d.ladder)
        assertEquals("8.000", d.weighing.weight)
        assertEquals(listOf("ok", "problem"), d.weighing.said.map { it.decision })
        assertEquals("My scale shows 7.500", d.weighing.said.last().note)
        assertEquals(listOf("opened", "moved"), d.steps.map { it.kind })
        assertEquals(DisputePrimary.CLOSE, d.actions.primary)
        assertEquals(listOf("assay", "neutral_person"), d.actions.advance)
        assertNull(d.correction)
    }

    @Test
    fun `a closed dispute carries the agreed weighing waiting for his OK`() {
        val d = OttoJson.decodeFromString(
            DisputeDetail.serializer(),
            """{"id":"dsp_1","kind":"weight","stage":"closed","reason":"Mine says 6.800","outcome":"Third scale read 6.900","openedBy":"karigar",
            "ladder":["scale_gap","third_scale","neutral_person"],"usualGap":"0.200",
            "weighing":{"id":"wgh_1","direction":"issue","kind":"metal","weight":"7.000","status":"disputed","said":[]},
            "correction":{"id":"wgh_2","weight":"6.900","touch":null,"status":"pending","createdAt":"2026-12-09T17:41:00.000Z","lockedAt":null,
            "said":[{"side":"giver","name":"Owner","decision":"ok","via":"app","note":null,"at":"2026-12-09T17:41:00.000Z"}]},
            "lot":{"id":"lot_1","ref":"L9","item":"Dispute studs"},"party":{"id":"pty_1","name":"Dispute Mine"},
            "steps":[{"kind":"closed","stage":"closed","note":"Third scale read 6.900","weight":"6.900","touch":null,"at":"2026-12-09T17:41:00.000Z","by":"Owner"}],
            "actions":{"next":null,"advance":[],"recordAssay":false,"close":false,"primary":null}}""",
        )
        assertEquals(WeighingStatus.PENDING, d.correction!!.status)
        assertEquals("6.900", d.correction!!.weight)
        assertNull(d.actions.primary)
        assertFalse(d.actions.close)
    }

    @Test
    fun `the list decodes, open first by stage, with the agreed weighing on a closed one`() {
        val list = OttoJson.decodeFromString(
            ListSerializer(Dispute.serializer()),
            """[{"id":"dsp_demo_1","kind":"weight","stage":"third_scale","reason":"My scale shows 7.500","outcome":null,"assay":null,
            "weighing":{"id":"wgh_demo_12","weight":"8.000","touch":null,"status":"disputed","direction":"issue"},"correction":null,
            "lot":{"id":"lot_demo_1","ref":"L1","item":"Bridal necklace"},"party":{"id":"pty_demo_biswajit","name":"Biswajit"},
            "openedBy":"karigar","createdAt":"2026-12-09T17:40:01.120Z","closedAt":null},
            {"id":"dsp_2","kind":"touch","stage":"closed","reason":"Touch 91.00 against 91.70 given","outcome":"Assay said 91.45",
            "assay":{"centre":"Sample Assay Centre","touch":"91.45","note":"Certificate 0001","at":"2026-12-09T17:42:00.000Z"},
            "weighing":{"id":"wgh_3","weight":"19.800","touch":"91.00","status":"disputed","direction":"return"},
            "correction":{"id":"wgh_4","weight":"19.800","touch":"91.45","status":"locked"},
            "lot":{"id":"lot_2","ref":"L10","item":"Dispute studs"},"party":{"id":"pty_2","name":"Dispute Touch"},
            "openedBy":"workshop","createdAt":"2026-12-09T17:41:00.000Z","closedAt":"2026-12-09T17:43:00.000Z"}]""",
        )
        assertTrue(list[0].open)
        assertFalse(list[1].open)
        assertEquals("91.45", list[1].assay!!.touch)
        assertEquals(WeighingStatus.LOCKED, list[1].correction!!.status)
        assertEquals("workshop", list[1].openedBy)
    }

    @Test
    fun `a dispute alert on the board names the dispute`() {
        val board = OttoJson.decodeFromString(
            Board.serializer(),
            """{"totals":{"heldFine":"10.000"},"alerts":[{"kind":"dispute","disputeId":"dsp_demo_1","lotId":"lot_demo_1","partyId":"pty_demo_biswajit",
            "text":"Biswajit and the workshop differ on 8.000 g: L1 Bridal necklace"},{"kind":"late","lotId":"lot_demo_2","text":"L2 is past its due date"}]}""",
        )
        assertEquals("dsp_demo_1", board.alerts[0].disputeId)
        assertNull(board.alerts[1].disputeId)
    }
}
