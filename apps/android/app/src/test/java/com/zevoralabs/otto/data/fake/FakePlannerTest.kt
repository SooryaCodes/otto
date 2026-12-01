package com.zevoralabs.otto.data.fake

import com.zevoralabs.otto.data.api.ApiException
import com.zevoralabs.otto.data.model.AwayStatus
import com.zevoralabs.otto.data.model.HallmarkSource
import com.zevoralabs.otto.data.model.NewAway
import com.zevoralabs.otto.data.model.NewHallmarkTrip
import com.zevoralabs.otto.data.model.PartyPatch
import com.zevoralabs.otto.data.model.Risk
import com.zevoralabs.otto.data.settings.FakeScenario
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.nio.file.Files
import java.time.LocalDate
import java.time.ZoneOffset

/** The sample data source covers the Planner: an away trip that makes a lot late, and trips at two centres. */
class FakePlannerTest {
    private fun api() = FakeOttoApi(photoDir = Files.createTempDirectory("fake").toFile(), scenario = { FakeScenario.PASS }, latencyMs = 0)
    private val today: LocalDate get() = LocalDate.now(ZoneOffset.ofHoursMinutes(5, 30))

    @Test
    fun `sample away trip pushes one lot late`() = runTest {
        val api = api()
        val lot = api.lot("l-16")
        assertEquals(Risk.LATE, lot.risk)
        assertEquals(4, lot.away!!.lateByDays)
        val away = api.awayFor("p-biswajit").single()
        assertEquals(AwayStatus.CONFIRMED, away.status)
        assertEquals("karigar", away.setBy)
    }

    @Test
    fun `owner entries wait for his tap, never overlap, and only owner entries can be taken off`() = runTest {
        val api = api()
        val made = api.proposeAway("p-ravi", NewAway(today.plusDays(3).toString(), today.plusDays(5).toString())).away
        assertEquals(AwayStatus.PROPOSED, made.status)
        assertEquals(3, made.days)
        try {
            api.proposeAway("p-ravi", NewAway(today.plusDays(4).toString(), today.plusDays(6).toString()))
            fail("overlap accepted")
        } catch (e: ApiException) {
            assertEquals("AWAY_OVERLAPS", e.code)
        }
        try {
            api.cancelAway("p-biswajit", "awy-biswajit")
            fail("took off his own dates")
        } catch (e: ApiException) {
            assertEquals(403, e.httpStatus)
        }
        assertEquals(AwayStatus.CANCELLED, api.cancelAway("p-ravi", made.id).away.status)
        assertTrue(api.awayFor("p-ravi").isEmpty())
    }

    @Test
    fun `turnaround is measured at the usual centre and not yet at the other`() = runTest {
        val c = api().hallmarkCentres()
        val usual = c.centres.first { it.centre == FakeOttoApi.USUAL_CENTRE }
        val other = c.centres.first { it.centre == FakeOttoApi.OTHER_CENTRE }
        assertEquals(4, usual.trips)
        assertEquals(27L * 60, usual.medianMinutes)
        assertEquals(2, usual.days)
        assertTrue(usual.measured && usual.usedByPlanner)
        assertEquals(2, other.trips)
        assertFalse(other.measured)
        assertEquals(1, other.atCentre)
        assertEquals(HallmarkSource.MEASURED, c.planner!!.source)
    }

    @Test
    fun `a trip is sent with its receipt and marked back once`() = runTest {
        val api = api()
        val open = api.hallmarkTrips("l-14").single()
        assertNull(open.receivedAt)
        val back = api.hallmarkBack(open.id, receiptJpeg = byteArrayOf(1, 2, 3))
        assertNotNull(back.turnaroundMinutes)
        assertNotNull(back.receiptPhotoSha256)
        try {
            api.hallmarkBack(open.id)
            fail("marked back twice")
        } catch (e: ApiException) {
            assertEquals("ALREADY_BACK", e.code)
        }
        val sent = api.sendToHallmarking(NewHallmarkTrip(centre = "  Town   Assay Centre ", lotId = "l-17"))
        assertEquals("Town Assay Centre", sent.centre)
        assertEquals("l-17", sent.lot!!.id)
        assertEquals(3, api.hallmarkCentres().centres.first { it.centre == FakeOttoApi.OTHER_CENTRE }.trips)
    }

    @Test
    fun `voice receipts setting is kept`() = runTest {
        val api = api()
        assertFalse(api.party("p-ravi").voiceReceipts)
        assertTrue(api.updateParty("p-ravi", PartyPatch(voiceReceipts = true)).voiceReceipts)
        assertTrue(api.party("p-ravi").voiceReceipts)
    }
}
