package com.zevoralabs.otto.data.fake

import com.zevoralabs.otto.data.api.ApiException
import com.zevoralabs.otto.data.model.MoneyKind
import com.zevoralabs.otto.data.model.MoneyStatus
import com.zevoralabs.otto.data.model.NewMoneyEntry
import com.zevoralabs.otto.data.settings.FakeScenario
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.nio.file.Files

/** The fake server keeps money the way the real one does: waiting until his OK, netted only once locked. */
class FakeMoneyTest {
    private var now = 1_000_000L
    private val api = FakeOttoApi(Files.createTempDirectory("otto-fake").toFile(), { FakeScenario.values().first() }, latencyMs = 0, confirmAfterMs = 5_000, clock = { now })

    @Test
    fun `a sample advance waits for his OK and shows in the waiting list`() = runTest {
        val waiting = api.money(status = MoneyStatus.PENDING)
        assertEquals(listOf("p-manoj"), waiting.map { it.partyId })
        assertEquals("₹2,000.00", waiting.single().amountText)
    }

    @Test
    fun `recorded money waits, then locks on the simulated tap, and is netted line by line`() = runTest {
        val before = api.settlementPreview("p-ravi")
        val entry = api.recordMoney(NewMoneyEntry("p-ravi", MoneyKind.ADVANCE, 150_050, clientId = "c-1"))
        assertEquals(MoneyStatus.PENDING, entry.status)
        assertEquals("₹1,500.50", entry.amountText)

        // Not taken off while waiting.
        val waiting = api.settlementPreview("p-ravi")
        assertEquals(before.netPaise, waiting.netPaise)
        assertEquals(listOf(entry.id), waiting.money.waiting.map { it.id })

        now += 5_000
        val after = api.settlementPreview("p-ravi")
        assertEquals(before.netPaise - 150_050, after.netPaise)
        assertTrue(after.money.lines.any { it.id == entry.id && it.amountText == "-₹1,500.50" })

        // The same clientId returns the first entry.
        assertEquals(entry.id, api.recordMoney(NewMoneyEntry("p-ravi", MoneyKind.ADVANCE, 999, clientId = "c-1")).id)
    }

    @Test
    fun `labour is whole paise and written in Indian grouping`() {
        assertEquals(3_461_500L, FakeOttoApi.labourPaise("98.900", 35_000))
        assertEquals("₹34,615.00", FakeOttoApi.rupeesText(3_461_500))
        assertEquals("₹1,00,000.00", FakeOttoApi.rupeesText(10_000_000))
        assertEquals("-₹5,000.00", FakeOttoApi.rupeesText(-500_000))
    }

    @Test
    fun `money is not recorded for a shop`() = runTest {
        try {
            api.recordMoney(NewMoneyEntry("p-ruby", MoneyKind.ADVANCE, 100))
            fail("expected NOT_A_WORKER")
        } catch (e: ApiException) {
            assertEquals("NOT_A_WORKER", e.code)
        }
    }
}
