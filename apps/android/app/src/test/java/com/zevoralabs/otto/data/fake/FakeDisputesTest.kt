package com.zevoralabs.otto.data.fake

import com.zevoralabs.otto.data.api.ApiException
import com.zevoralabs.otto.data.model.DisputeKind
import com.zevoralabs.otto.data.model.DisputePrimary
import com.zevoralabs.otto.data.model.DisputeStage
import com.zevoralabs.otto.data.model.WeighingStatus
import com.zevoralabs.otto.data.settings.FakeScenario
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.nio.file.Files

/** The fake server keeps disputes the way the API does: forward only, the assay first, and closing never locks the reading. */
class FakeDisputesTest {
    private var now = 1_000_000L
    private val api = FakeOttoApi(Files.createTempDirectory("otto-fake").toFile(), { FakeScenario.values().first() }, latencyMs = 0, confirmAfterMs = 5_000, clock = { now })

    private suspend fun code(block: suspend () -> Unit): String {
        try {
            block()
        } catch (e: ApiException) {
            return e.code
        }
        fail("expected an error")
        return ""
    }

    @Test
    fun `the ladder matches the domain rules`() {
        assertEquals(listOf("scale_gap", "third_scale", "neutral_person"), FakeLadder.ladder(DisputeKind.WEIGHT))
        assertEquals(listOf("scale_gap", "assay", "neutral_person"), FakeLadder.ladder(DisputeKind.TOUCH))
        assertEquals(listOf("scale_gap", "third_scale", "assay", "neutral_person"), FakeLadder.ladder(DisputeKind.WEIGHT, listOf("assay")))
        assertEquals(DisputePrimary.ADVANCE, FakeLadder.actions(DisputeStage.SCALE_GAP, DisputeKind.WEIGHT, false).primary)
        assertEquals(DisputePrimary.ASSAY, FakeLadder.actions(DisputeStage.ASSAY, DisputeKind.TOUCH, false).primary)
        assertEquals(DisputePrimary.CLOSE, FakeLadder.actions(DisputeStage.ASSAY, DisputeKind.TOUCH, true).primary)
        assertEquals(DisputePrimary.CLOSE, FakeLadder.actions(DisputeStage.THIRD_SCALE, DisputeKind.WEIGHT, false).primary)
        assertNull(FakeLadder.actions(DisputeStage.CLOSED, DisputeKind.WEIGHT, false).primary)
        assertEquals(listOf("assay", "neutral_person"), FakeLadder.actions(DisputeStage.THIRD_SCALE, DisputeKind.WEIGHT, false).advance)
    }

    @Test
    fun `the sample has one at the third scale, one at the assay and one closed waiting for his OK`() = runTest {
        val all = api.disputes()
        assertEquals(setOf("dsp-1", "dsp-2", "dsp-3"), all.map { it.id }.toSet())
        assertEquals(listOf("dsp-1", "dsp-2"), api.disputes(status = "open").map { it.id })
        assertEquals(listOf("dsp-3"), api.disputes(lotId = "l-16").map { it.id })
        val closed = api.dispute("dsp-3")
        assertEquals("12.500", closed.weighing.weight)
        assertEquals(WeighingStatus.DISPUTED, closed.weighing.status)
        assertEquals(WeighingStatus.PENDING, closed.correction!!.status)
        assertEquals("12.480", closed.correction!!.weight)
        // Each open one is a line in Needs you, named so it opens on itself.
        assertEquals(listOf("dsp-1", "dsp-2"), api.board().alerts.mapNotNull { it.disputeId })
    }

    @Test
    fun `moves forward only, and the assay needs its centre`() = runTest {
        assertEquals("BAD_STAGE", code { api.advanceDispute("dsp-2", DisputeStage.THIRD_SCALE, "back a step") })
        assertEquals("NOT_AT_ASSAY", code { api.recordAssay("dsp-1", "91.60") })
        val before = api.dispute("dsp-1")
        assertEquals(DisputePrimary.CLOSE, before.actions.primary)
        assertEquals("ASSAY_CENTRE", code { api.advanceDispute("dsp-1", DisputeStage.ASSAY, "Send a sample", null) })
        api.advanceDispute("dsp-1", DisputeStage.NEUTRAL_PERSON, "Third scale did not settle it")
        val moved = api.dispute("dsp-1")
        assertEquals(DisputeStage.NEUTRAL_PERSON, moved.stage)
        assertEquals("Third scale did not settle it", moved.steps.last().note)
        assertEquals("CLOSED", code { api.advanceDispute("dsp-3", DisputeStage.NEUTRAL_PERSON, "too late") })
    }

    @Test
    fun `the assay touch comes first, then closing makes a new weighing that locks only on his OK`() = runTest {
        assertEquals(DisputePrimary.ASSAY, api.dispute("dsp-2").actions.primary)
        assertEquals("BAD_TOUCH", code { api.recordAssay("dsp-2", "120") })
        api.recordAssay("dsp-2", "91.4", "Certificate 0001")
        val assayed = api.dispute("dsp-2")
        assertEquals("91.40", assayed.assay!!.touch)
        assertEquals(DisputePrimary.CLOSE, assayed.actions.primary)

        api.closeDispute("dsp-2", "The assay settles it at 91.40", agreedTouch = "91.40")
        val closed = api.dispute("dsp-2")
        assertEquals(DisputeStage.CLOSED, closed.stage)
        assertNull(closed.actions.primary)
        // The reading never changes; the agreed one waits for him.
        assertEquals(WeighingStatus.DISPUTED, closed.weighing.status)
        assertEquals("91.00", closed.weighing.touch)
        val agreed = closed.correction
        assertNotNull(agreed)
        assertEquals(WeighingStatus.PENDING, agreed!!.status)
        assertEquals("91.40", agreed.touch)
        assertEquals("24.050", agreed.weight)
        assertTrue(api.lot("l-17").weighings.any { it.id == agreed.id && it.status == WeighingStatus.PENDING })

        // The simulated tap: his OK locks the agreed one, never the reading.
        now += 5_000
        val later = api.dispute("dsp-2")
        assertEquals(WeighingStatus.LOCKED, later.correction!!.status)
        assertEquals(WeighingStatus.DISPUTED, later.weighing.status)
    }

    @Test
    fun `closing needs a few words, and an agreed weight above zero`() = runTest {
        assertEquals("BAD_REQUEST", code { api.closeDispute("dsp-1", "ok") })
        assertEquals("BAD_REQUEST", code { api.closeDispute("dsp-1", "Agreed", agreedWeight = "12.48") })
        assertEquals("AGREED_WEIGHT_NEEDED", code { api.closeDispute("dsp-1", "Agreed", agreedWeight = "0.000") })
        api.closeDispute("dsp-1", "Both weighed again and agreed")
        val closed = api.dispute("dsp-1")
        assertNull(closed.correction)
        assertEquals(listOf("opened", "moved", "closed"), closed.steps.map { it.kind })
    }
}
