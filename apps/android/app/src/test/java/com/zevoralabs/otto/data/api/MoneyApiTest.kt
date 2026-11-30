package com.zevoralabs.otto.data.api

import com.zevoralabs.otto.data.model.MoneyKind
import com.zevoralabs.otto.data.model.NewMoneyEntry
import kotlinx.coroutines.test.runTest
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/** Money given: the client posts whole paise with no nulls, and reads the settlement line by line. */
class MoneyApiTest {
    private val server = MockWebServer()
    private lateinit var api: RetrofitOttoApi

    @Before
    fun setUp() {
        server.start()
        api = RetrofitOttoApi.create(baseUrl = server.url("/v1").toString().removeSuffix("/"), token = { "test-token" }, debugLogging = false)
    }

    @After
    fun tearDown() = server.shutdown()

    private fun json(body: String, code: Int = 200) =
        MockResponse().setResponseCode(code).setHeader("Content-Type", "application/json").setBody(body)

    @Test
    fun `an advance is posted in paise and comes back waiting for his OK`() = runTest {
        server.enqueue(
            json(
                """{"id":"mny_1","partyId":"pty_demo_ravi","party":{"id":"pty_demo_ravi","name":"Ravi"},"kind":"advance","amountPaise":250000,
                "amountText":"₹2,500.00","date":"2026-11-30","note":null,"status":"pending","disputeNote":null,
                "confirmations":[{"side":"giver","via":"app","decision":"ok","at":"2026-11-30T06:14:36.880Z"}],
                "createdAt":"2026-11-30T06:14:36.880Z","lockedAt":null,"replayed":false}""",
                code = 201,
            ),
        )

        val entry = api.recordMoney(NewMoneyEntry("pty_demo_ravi", MoneyKind.ADVANCE, 250_000, clientId = "c-1"))

        val request = server.takeRequest()
        assertEquals("POST", request.method)
        assertEquals("/v1/money", request.path)
        // No "note": null: the API's schema takes a missing note, not a null one.
        assertEquals("""{"partyId":"pty_demo_ravi","kind":"advance","amountPaise":250000,"clientId":"c-1"}""", request.body.readUtf8())
        assertEquals("Bearer test-token", request.getHeader("Authorization"))
        assertEquals("pending", entry.status)
        assertEquals("₹2,500.00", entry.amountText)
    }

    @Test
    fun `waiting money is asked for by status`() = runTest {
        server.enqueue(json("[]"))
        api.money(status = "pending")
        assertEquals("/v1/money?status=pending", server.takeRequest().path)
    }

    @Test
    fun `settlement preview nets signed entries and lists the rest`() = runTest {
        server.enqueue(
            json(
                """{"id":null,"status":"preview","party":{"id":"pty_demo_manoj","name":"Manoj"},"partyId":"pty_demo_manoj","labour":"₹11,460.00",
                "saved":"0.000","over":"0.000","wastageIsWage":false,
                "lines":[{"ref":"L3","item":"Plain bangles","issued":"59.082","piece":"57.300","scrap":"1.420","loss":"0.362","allowed":"1.477","saved":"1.115","labour":"₹11,460.00"}],
                "money":{"lines":[{"id":"mny_demo_1","kind":"advance","date":"2026-11-12","amountPaise":500000,"amountText":"-₹5,000.00","label":"Advance, 2026-11-12: -₹5,000.00"}],
                "deductedPaise":500000,"deducted":"₹5,000.00",
                "waiting":[{"id":"mny_2","kind":"part_payment","date":"2026-11-30","amountPaise":40000,"amountText":"-₹400.00","label":"x"}],"disputed":[]},
                "labourPaise":1146000,"netPaise":646000,"net":"₹6,460.00","karigarNote":null}""",
            ),
        )

        val preview = api.settlementPreview("pty_demo_manoj")

        assertEquals("/v1/settlements/preview?partyId=pty_demo_manoj", server.takeRequest().path)
        assertEquals("₹6,460.00", preview.net)
        assertEquals(listOf("mny_demo_1"), preview.money.lines.map { it.id })
        assertEquals(1, preview.money.waiting.size)
        assertTrue(preview.lines.single().labour.startsWith("₹"))
    }
}
