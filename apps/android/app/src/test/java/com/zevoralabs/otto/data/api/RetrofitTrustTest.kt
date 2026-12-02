package com.zevoralabs.otto.data.api

import com.zevoralabs.otto.data.model.NewGuardian
import com.zevoralabs.otto.data.model.NewParty
import com.zevoralabs.otto.data.model.OptInChannel
import com.zevoralabs.otto.data.model.OptInChoice
import com.zevoralabs.otto.data.model.PartyType
import com.zevoralabs.otto.data.model.Terms
import kotlinx.coroutines.test.runTest
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test

/** The trust endpoints: paths, query strings and bodies as the feat/trust contract says. */
class RetrofitTrustTest {
    private val server = MockWebServer()
    private lateinit var api: RetrofitOttoApi

    @Before
    fun setUp() {
        server.start()
        api = RetrofitOttoApi.create(baseUrl = server.url("/v1").toString(), token = { "test-token" }, debugLogging = false)
    }

    @After
    fun tearDown() = server.shutdown()

    private fun json(body: String, code: Int = 200) =
        MockResponse().setResponseCode(code).setHeader("Content-Type", "application/json").setBody(body)

    private val grievance = """{"id":"grv_1","partyId":"p","text":"Wrong weight","via":"whatsapp","status":"answered","state":"answered",
        "raisedAt":"2026-11-20T10:00:00.000Z","dueDate":"2027-02-18","daysLeft":80,"overdue":false,"answer":"Checked",
        "answeredAt":"2026-11-30T10:00:00.000Z","answeredLate":false,"party":{"id":"p","name":"Biswajit","language":"bn"}}"""

    @Test
    fun `opt-in words are asked for in the person's language`() = runTest {
        server.enqueue(json("""{"version":"whatsapp-2026-12-01","lang":"bn","text":"t","sha256":"abc"}"""))

        val words = api.optInWords("bn")

        val request = server.takeRequest()
        assertEquals("GET", request.method)
        assertEquals("/v1/whatsapp/opt-in-words?lang=bn", request.path)
        assertEquals("Bearer test-token", request.getHeader("Authorization"))
        assertEquals("abc", words.sha256)
    }

    @Test
    fun `open grievances and an answer use the contract paths`() = runTest {
        server.enqueue(json("[$grievance]"))
        server.enqueue(json(grievance))

        api.grievances("open")
        val answered = api.answerGrievance("grv_1", "Checked")

        assertEquals("/v1/grievances?status=open", server.takeRequest().path)
        val post = server.takeRequest()
        assertEquals("POST", post.method)
        assertEquals("/v1/grievances/grv_1/answer", post.path)
        assertEquals("""{"answer":"Checked"}""", post.body.readUtf8())
        assertEquals("Biswajit", answered.party!!.name)
    }

    @Test
    fun `creating someone under 18 posts the guardian and opt-ins`() = runTest {
        server.enqueue(
            json(
                """{"id":"p-1","name":"Rahul","type":"karigar","language":"bn","whatsapp":"+911000000006","under18":true,
                "guardian":{"name":"Tapan","whatsapp":"+911000000007","status":"pending","decidedAt":null,"optIn":"none"}}""",
                code = 201,
            ),
        )

        val party = api.createParty(
            NewParty(
                "Rahul", PartyType.KARIGAR, "bn", "+911000000006", Terms(100, 35_000, 14, "shop", 250, 916),
                under18 = true, guardian = NewGuardian("Tapan", "+911000000007"), optIn = OptInChoice(OptInChannel.PAPER),
            ),
        )

        val body = server.takeRequest().body.readUtf8()
        assertTrue(body.contains("\"under18\":true"))
        assertTrue(body.contains("\"guardian\":{\"name\":\"Tapan\",\"whatsapp\":\"+911000000007\"}"))
        assertTrue(body.contains("\"optIn\":{\"channel\":\"paper\"}"))
        assertEquals("pending", party.guardian!!.status)
    }

    @Test
    fun `a missing guardian surfaces the API's GUARDIAN_NEEDED`() = runTest {
        server.enqueue(
            json(
                """{"error":{"code":"GUARDIAN_NEEDED","message":"A guardian is needed","details":{"problems":["GUARDIAN_SAME_NUMBER"]}}}""",
                code = 400,
            ),
        )
        try {
            api.createParty(NewParty("Rahul", PartyType.KARIGAR, "bn", "+911000000006", Terms(100, 35_000, 14, "shop", 250, 916), under18 = true))
            fail("expected ApiException")
        } catch (e: ApiException) {
            assertEquals(400, e.httpStatus)
            assertEquals("GUARDIAN_NEEDED", e.code)
        }
    }
}
