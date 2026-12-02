package com.zevoralabs.otto.data.fake

import com.zevoralabs.otto.data.api.ApiException
import com.zevoralabs.otto.data.model.NewHallmarkTrip
import com.zevoralabs.otto.data.settings.FakeScenario
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.fail
import org.junit.Test
import java.nio.file.Files

/** One hallmarking trip carries the times and the grams; the sample data keeps the API's rules. */
class HallmarkGramsTest {
    private fun api() = FakeOttoApi(photoDir = Files.createTempDirectory("fake").toFile(), scenario = { FakeScenario.PASS }, latencyMs = 0)

    private suspend fun expectCode(code: String, block: suspend () -> Unit) {
        try {
            block()
            fail("expected $code")
        } catch (e: ApiException) {
            assertEquals(code, e.code)
        }
    }

    @Test
    fun `a trip with a weight is weighed back, never heavier than it went`() = runTest {
        val fake = api()
        val trip = fake.sendToHallmarking(NewHallmarkTrip(centre = "Test Assay Centre", lotId = "l-14", weight = "98.900"))
        assertEquals("98.900", trip.sent)
        assertEquals("22K 916", trip.purity)
        expectCode("WEIGHT_BACK_NEEDED") { fake.hallmarkBack(trip.id) }
        expectCode("BACK_EXCEEDS_SENT") { fake.hallmarkBack(trip.id, weight = "99.000") }
        val back = fake.hallmarkBack(trip.id, weight = "98.890")
        assertEquals("98.890", back.back)
        assertEquals("0.010", back.kept)
    }

    @Test
    fun `a trip without a weight still works as before`() = runTest {
        val fake = api()
        val trip = fake.sendToHallmarking(NewHallmarkTrip(centre = "Test Assay Centre", pieces = 3))
        assertNull(trip.sent)
        val back = fake.hallmarkBack(trip.id)
        assertNull(back.back)
    }
}
