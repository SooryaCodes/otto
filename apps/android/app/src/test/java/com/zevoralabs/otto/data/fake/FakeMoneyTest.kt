package com.zevoralabs.otto.data.fake

import com.zevoralabs.otto.data.model.TermsPatch
import com.zevoralabs.otto.data.model.PartyPatch
import com.zevoralabs.otto.data.model.ActionStatus
import com.zevoralabs.otto.data.model.NewPayment
import com.zevoralabs.otto.data.model.PaymentMode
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
        val waiting = api.money(status = MoneyStatus.PENDING).filter { it.kind != MoneyKind.PAYMENT }
        assertEquals(listOf("p-manoj"), waiting.map { it.partyId })
        assertEquals("₹2,000.00", waiting.single().amountText)
    }

    @Test
    fun `a payment he has not confirmed waits in the list, and an approved settlement shows paid and left`() = runTest {
        val payments = api.money(status = MoneyStatus.PENDING).filter { it.kind == MoneyKind.PAYMENT }
        assertEquals(listOf("p-ravi"), payments.map { it.partyId })
        assertEquals(PaymentMode.CASH, payments.single().mode)
        val s = api.settlements("p-ravi").single()
        val p = s.payment!!
        // ₹9,900.00 by bank transfer with ₹100.00 TDS, confirmed: ₹10,000.00 paid. ₹5,000.00 in cash waits.
        assertEquals("₹10,000.00", p.paid)
        assertEquals(500_000L, p.waitingPaise)
        assertEquals("₹24,000.00", p.left)
        assertEquals(1_900_000L, p.openPaise)
    }

    @Test
    fun `a payment is refused over what is left and is never taken off a later settlement`() = runTest {
        val tooMuch = runCatching { api.recordPayment("st-ravi-nov", NewPayment(1_900_001, PaymentMode.UPI)) }.exceptionOrNull() as ApiException
        assertEquals("PAYMENT_MORE_THAN_LEFT", tooMuch.code)
        val paid = api.recordPayment("st-ravi-nov", NewPayment(1_900_000, PaymentMode.UPI, reference = "UPI 1"))
        assertEquals(MoneyStatus.PENDING, paid.status)
        assertEquals(0L, api.settlements("p-ravi").single().payment!!.openPaise)
        assertEquals("NOTHING_LEFT", (runCatching { api.recordPayment("st-ravi-nov", NewPayment(100, PaymentMode.CASH)) }.exceptionOrNull() as ApiException).code)
        assertTrue(api.settlementPreview("p-ravi").money.lines.none { it.kind == MoneyKind.PAYMENT })
    }

    @Test
    fun `resolved items leave Needs you and show only when asked for`() = runTest {
        assertTrue(api.agentActions(null).none { it.status == ActionStatus.RESOLVED })
        val resolved = api.agentActions(ActionStatus.RESOLVED)
        assertEquals("Confirmed by both sides. The weight is locked.", resolved.single().resolvedWhy)
    }

    @Test
    fun `a silver rate set on his terms is kept`() = runTest {
        val p = api.updateParty("p-manoj", PartyPatch(terms = TermsPatch(silverLabourPaisePerGram = 1_500)))
        assertEquals(1_500L, p.terms?.silverLabourPaisePerGram)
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
