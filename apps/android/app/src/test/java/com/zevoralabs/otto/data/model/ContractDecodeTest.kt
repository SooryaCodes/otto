package com.zevoralabs.otto.data.model

import com.zevoralabs.otto.data.api.OttoJson
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Responses captured from the running API (sample workshop, placeholder names) decode as the app expects. */
class ContractDecodeTest {
    @Test
    fun `open lot has no loss yet and shows what came back so far`() {
        val lot = OttoJson.decodeFromString(
            Lot.serializer(),
            """{"id":"lot_demo_2","ref":"L2","karigar":{"id":"pty_demo_ravi","name":"Ravi"},"item":"Stone-set bangles","metal":"gold",
            "purityPpt":916,"occasionDate":null,"dueDate":"2026-12-02","status":"open","issued":"50.120","returned":"0.000","loss":null,
            "returnedSoFar":{"piece":"0.000","scrap":"0.000"},"risk":"watch","plan":null,
            "weighings":[{"id":"wgh_demo_2","direction":"issue","kind":"piece","weight":"50.120","phoneReading":"50.120","cloudReading":"50.120",
            "status":"locked","findings":[],"photoUrl":"http://localhost:4000/v1/files/ws_demo/photos/wgh_demo_2.png",
            "createdAt":"2026-11-30T06:14:36.880Z","lockedAt":"2026-11-30T06:14:37.860Z"}]}""",
        )
        assertNull(lot.loss)
        assertEquals("0.000", lot.returnedSoFar!!.piece)
        assertEquals("", lot.weighings.single().lotId)
        assertEquals("locked", lot.weighings.single().status)
    }

    @Test
    fun `closed lot carries the final loss`() {
        val lots = OttoJson.decodeFromString(
            ListSerializer(Lot.serializer()),
            """[{"id":"lot_demo_3","ref":"L3","karigar":{"id":"pty_demo_manoj","name":"Manoj"},"item":"Plain bangles","metal":"gold",
            "purityPpt":916,"occasionDate":null,"dueDate":"2026-11-29","status":"closed","issued":"59.082","returned":"58.720",
            "loss":{"issued":"59.082","piece":"57.300","scrap":"1.420","loss":"0.362","lossBp":61,"verdict":"within_terms"},
            "returnedSoFar":null,"risk":"on_track"}]""",
        )
        assertEquals("0.362", lots.single().loss!!.loss)
        assertEquals("1.420", lots.single().loss!!.scrap)
        assertNull(lots.single().returnedSoFar)
    }

    @Test
    fun `weighing with side and via confirmations`() {
        val w = OttoJson.decodeFromString(
            Weighing.serializer(),
            """{"id":"wgh_demo_2","lotId":"lot_demo_2","direction":"issue","kind":"piece","weight":"50.120","phoneReading":"50.120",
            "cloudReading":"50.120","cloud":{"model":"simulated","simulated":true,"confidence":null},"photoUrl":"x","status":"locked",
            "check":{"ok":true,"findings":[]},"confirmations":[{"side":"giver","via":"app","decision":"ok","at":"2026-11-30T06:14:36.880Z"},
            {"side":"receiver","via":"demo","decision":"ok","at":"2026-11-30T06:14:36.880Z"}],"replayed":false,"createdAt":"2026-11-30T06:14:36.880Z"}""",
        )
        assertEquals("receiver", w.confirmations[1].side)
        assertTrue(w.simulated)
        assertTrue(w.check!!.ok)
    }

    @Test
    fun `events are a slice of the workshop chain`() {
        val events = OttoJson.decodeFromString(
            LotEvents.serializer(),
            """{"events":[{"seq":3,"prevHash":"77d6","hash":"e226","payload":{"at":"2026-11-30T06:14:37.802Z",
            "data":{"ref":"L2","item":"Stone-set bangles"},"type":"lot.opened","lotId":"lot_demo_2"},"type":"lot.opened",
            "lotId":"lot_demo_2","createdAt":"2026-11-30T06:14:36.880Z"}],"verify":{"ok":true,"length":19}}""",
        )
        assertEquals(19, events.verify.length)
        assertEquals("lot.opened", events.events.single().type)
        assertEquals("L2", events.events.single().payload!!.jsonObject["data"]!!.jsonObject["ref"]!!.jsonPrimitive.content)
    }

    @Test
    fun `agent action from a rule has no model or confidence`() {
        val actions = OttoJson.decodeFromString(
            ListSerializer(AgentAction.serializer()),
            """[{"id":"act_1","workshopId":"ws_demo","kind":"settlement","lotId":null,"partyId":"pty_demo_manoj",
            "title":"Settlement for Manoj","body":"1 lot.","reason":"Confirmed returns not settled yet","data":{"key":"k"},
            "status":"pending","source":"rule","model":null,"confidence":null,"createdAt":"2026-11-30T06:15:17.566Z",
            "decidedAt":null,"decidedBy":null},
            {"id":"act_2","kind":"reminder","title":"t","body":"b","reason":"r","status":"pending","source":"lyzr","model":"gpt","confidence":87,"createdAt":""}]""",
        )
        assertEquals(ActionSource.RULE, actions[0].source)
        assertNull(actions[0].model)
        assertEquals("87", actions[1].confidence!!.content)
    }

    @Test
    fun `board carries needs you, lots and alerts`() {
        val board = OttoJson.decodeFromString(
            Board.serializer(),
            """{"totals":{"heldFine":"103.033","openLots":3,"atRisk":1,"owedPaise":0,"needsYou":2},
            "karigars":[{"party":{"id":"pty_demo_ravi","name":"Ravi","type":"karigar","hasBenchPin":true},"heldFine":"45.910",
            "openLots":1,"nextDue":"2026-12-02","risk":"watch","lossVerdict":null,"owedPaise":0}],"lots":[],
            "alerts":[{"kind":"late","lotId":"lot_demo_1","text":"L1 is late"}]}""",
        )
        assertEquals(2, board.totals.needsYou)
        assertEquals("Ravi", board.karigars.single().party.name)
        assertEquals("L1 is late", board.alerts.single().text)
    }
}
