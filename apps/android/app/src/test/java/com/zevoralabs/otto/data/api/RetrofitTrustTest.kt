package com.zevoralabs.otto.data.api

import com.zevoralabs.otto.data.GuardianProblem
import com.zevoralabs.otto.data.GuardianRefusal
import com.zevoralabs.otto.data.model.NewGuardian
import com.zevoralabs.otto.data.model.NewParty
import com.zevoralabs.otto.data.model.NoticeShown
import com.zevoralabs.otto.data.model.OptInChannel
import com.zevoralabs.otto.data.model.OptInChoice
import com.zevoralabs.otto.data.model.PartyType
import com.zevoralabs.otto.data.model.Terms
import kotlinx.coroutines.test.runTest
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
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
            // details.problems reaches the form, which shows each under its field.
            assertEquals(listOf(GuardianProblem.SAME_NUMBER), GuardianRefusal.of(e)!!.problems)
        }
    }

    @Test
    fun `the notice is asked for in the person's language`() = runTest {
        server.enqueue(
            json("""{"version":"notice-2026-12-01","lang":"bn","text":"T\nA","sha256":"abc","lines":["T","A"],"draft":true}"""),
        )

        val notice = api.notice("bn")

        val request = server.takeRequest()
        assertEquals("GET", request.method)
        assertEquals("/v1/notice?lang=bn", request.path)
        assertEquals(listOf("T", "A"), notice.lines)
        assertEquals("abc", notice.sha256)
    }

    @Test
    fun `showing the notice in person posts the channel, when adding and later`() = runTest {
        val party = """{"id":"p-1","name":"Rahul","type":"karigar","language":"bn","whatsapp":"+911000000006",
            "notice":{"version":"notice-2026-12-01","at":"2026-12-08T10:00:00.000Z","current":"notice-2026-12-01"}}"""
        server.enqueue(json(party, code = 201))
        server.enqueue(json(party, code = 201))

        api.createParty(
            NewParty("Rahul", PartyType.KARIGAR, "bn", "+911000000006", Terms(100, 35_000, 14, "shop", 250, 916), noticeShown = NoticeShown(OptInChannel.IN_PERSON)),
        )
        val later = api.noticeShown("p-1", OptInChannel.IN_PERSON)

        assertTrue(server.takeRequest().body.readUtf8().contains("\"noticeShown\":{\"channel\":\"in_person\"}"))
        val post = server.takeRequest()
        assertEquals("POST", post.method)
        assertEquals("/v1/parties/p-1/notice", post.path)
        assertEquals("""{"channel":"in_person"}""", post.body.readUtf8())
        assertEquals(false, later.notice.needed)
    }

    @Test
    fun `a party without noticeShown leaves it out`() = runTest {
        server.enqueue(json("""{"id":"p-1","name":"Ravi","type":"karigar"}""", code = 201))
        api.createParty(NewParty("Ravi", PartyType.KARIGAR, "ml", "+911000000001", Terms(100, 35_000, 14, "shop", 250, 916)))
        assertFalse(server.takeRequest().body.readUtf8().contains("noticeShown"))
    }
}
