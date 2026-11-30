package com.zevoralabs.otto.data.api

import com.zevoralabs.otto.data.model.WeighingData
import com.zevoralabs.otto.data.model.WorkshopPatch
import com.zevoralabs.otto.data.model.WorkshopScale
import kotlinx.coroutines.test.runTest
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test

/** The real client against a local HTTP server: paths, headers and bodies as API.md says. */
class RetrofitOttoApiTest {
    private val server = MockWebServer()
    private lateinit var api: RetrofitOttoApi

    @Before
    fun setUp() {
        server.start()
        api = RetrofitOttoApi.create(
            baseUrl = server.url("/v1").toString().removeSuffix("/"),
            token = { "test-token" },
            debugLogging = false,
        )
    }

    @After
    fun tearDown() = server.shutdown()

    private fun json(body: String, code: Int = 200) =
        MockResponse().setResponseCode(code).setHeader("Content-Type", "application/json").setBody(body)

    @Test
    fun `login posts phone and password to v1 auth login`() = runTest {
        server.enqueue(json("""{"accessToken":"t","user":{"id":"u","name":"Owner","role":"owner","workshopId":"w","language":"ml"}}"""))

        val result = api.login("+911000000000", "secret")

        val request = server.takeRequest()
        assertEquals("POST", request.method)
        assertEquals("/v1/auth/login", request.path)
        assertEquals("""{"phone":"+911000000000","password":"secret"}""", request.body.readUtf8())
        assertEquals("t", result.accessToken)
        assertEquals("ml", result.user.language)
    }

    @Test
    fun `weighing is a multipart post with bearer token and returns the check`() = runTest {
        server.enqueue(
            json(
                """{"id":"w-1","lotId":"l-14","direction":"issue","kind":"metal","weight":null,
                "phoneReading":"62.000","cloudReading":"68.000","photoUrl":"https://x/p.jpg","status":"blocked",
                "check":{"ok":false,"findings":[{"code":"READINGS_DISAGREE","severity":"block","message":"The two readings disagree: 62.000 and 68.000. Retake the photo."}]},
                "confirmations":[],"createdAt":"2026-11-30T10:15:02+05:30"}""",
                code = 201,
            ),
        )
        val data = WeighingData("l-14", "issue", "metal", "62.000", "abc123", "2026-11-30T10:15:00+05:30", "client-1")

        val weighing = api.postWeighing(data, byteArrayOf(1, 2, 3))

        val request = server.takeRequest()
        assertEquals("/v1/weighings", request.path)
        assertEquals("Bearer test-token", request.getHeader("Authorization"))
        assertTrue(request.getHeader("Content-Type")!!.startsWith("multipart/form-data; boundary="))
        val body = request.body.readUtf8()
        assertTrue(body.contains("name=\"data\""))
        assertTrue(body.contains("\"clientId\":\"client-1\""))
        assertTrue(body.contains("name=\"photo\"; filename=\"client-1.jpg\""))
        assertTrue(body.indexOf("name=\"data\"") < body.indexOf("name=\"photo\""))
        assertEquals("blocked", weighing.status)
        assertEquals(null, weighing.weight)
        assertEquals("READINGS_DISAGREE", weighing.check!!.findings.single().code)
    }

    @Test
    fun `query parameters follow the contract`() = runTest {
        server.enqueue(json("[]"))
        server.enqueue(json("[]"))
        server.enqueue(json("[]"))

        api.lots("open")
        api.parties("karigar")
        api.agentActions("pending")

        assertEquals("/v1/lots?status=open", server.takeRequest().path)
        assertEquals("/v1/parties?type=karigar", server.takeRequest().path)
        assertEquals("/v1/agent/actions?status=pending", server.takeRequest().path)
    }

    @Test
    fun `approve sends edited text and reject sends the reason`() = runTest {
        val action = """{"id":"a-1","kind":"reminder","title":"t","body":"b","reason":"r","status":"sent","source":"lyzr","createdAt":"","model":"m","confidence":92}"""
        server.enqueue(json(action))
        server.enqueue(json(action))

        api.approveAction("a-1", "New text")
        api.rejectAction("a-1", null)

        val approve = server.takeRequest()
        assertEquals("/v1/agent/actions/a-1/approve", approve.path)
        assertEquals("""{"editedText":"New text"}""", approve.body.readUtf8())
        val reject = server.takeRequest()
        assertEquals("/v1/agent/actions/a-1/reject", reject.path)
        assertEquals("{}", reject.body.readUtf8())
    }

    @Test
    fun `close lot posts to the close path`() = runTest {
        server.enqueue(json("""{"id":"l-1","ref":"L1","karigar":{"id":"k","name":"Ravi"},"item":"chain","metal":"gold","purityPpt":916,"status":"closed","loss":{"loss":"0.100","lossBp":10,"verdict":"within_terms"}}"""))

        val lot = api.closeLot("l-1")

        val request = server.takeRequest()
        assertEquals("POST", request.method)
        assertEquals("/v1/lots/l-1/close", request.path)
        assertEquals("closed", lot.status)
    }

    @Test
    fun `workshop is read with GET and saved with PATCH, sending only what changes`() = runTest {
        val body = """{"id":"ws_demo","name":"Sample Gold Works","gstin":"32AAAAA0000A1Z5","pan":null,"address":"Kerala",
            "stateCode":"32","invoicePrefix":"SGW","isDemo":true,"scale":{"decimals":3,"capacityMg":6000000}}"""
        server.enqueue(json(body))
        server.enqueue(json(body.replace("Sample Gold Works", "New Name").replace("\"decimals\":3", "\"decimals\":2")))

        val read = api.workshop()
        val saved = api.updateWorkshop(WorkshopPatch(name = "New Name", scale = WorkshopScale(decimals = 2, capacityMg = 6_000_000)))

        val get = server.takeRequest()
        assertEquals("GET", get.method)
        assertEquals("/v1/workshop", get.path)
        assertEquals("Bearer test-token", get.getHeader("Authorization"))
        assertEquals("Sample Gold Works", read.name)
        assertEquals(6_000_000L, read.scale.capacityMg)
        assertTrue(read.isDemo)
        val patch = server.takeRequest()
        assertEquals("PATCH", patch.method)
        assertEquals("/v1/workshop", patch.path)
        // gstin, pan and the rest are left out, so the API keeps them as they are.
        assertEquals("""{"name":"New Name","scale":{"decimals":2,"capacityMg":6000000}}""", patch.body.readUtf8())
        assertEquals("New Name", saved.name)
        assertEquals(2, saved.scale.decimals)
    }

    @Test
    fun `a staff PATCH of the workshop surfaces the API's OWNER_ONLY error`() = runTest {
        server.enqueue(json("""{"error":{"code":"OWNER_ONLY","message":"Only the owner can change the workshop settings"}}""", code = 403))
        try {
            api.updateWorkshop(WorkshopPatch(name = "X Works"))
            fail("expected ApiException")
        } catch (e: ApiException) {
            assertEquals(403, e.httpStatus)
            assertEquals("OWNER_ONLY", e.code)
        }
        assertEquals("""{"name":"X Works"}""", server.takeRequest().body.readUtf8())
    }

    @Test
    fun `recent weighings ask for the whole workshop and carry lot and karigar`() = runTest {
        server.enqueue(
            json(
                """[{"id":"wgh_2","lotId":"lot_1","direction":"return","kind":"scrap","weight":"0.880","phoneReading":"0.880",
                "cloudReading":"0.880","photoUrl":"http://localhost:4000/v1/files/p.svg","status":"pending",
                "check":{"ok":true,"findings":[]},"confirmations":[],"replayed":false,"createdAt":"2026-11-30T07:50:38.922Z",
                "lot":{"id":"lot_1","ref":"L1","item":"Bridal necklace"},"karigar":{"id":"pty_1","name":"Biswajit"}}]""",
            ),
        )

        val recent = api.recentWeighings(limit = 20, mine = false)

        assertEquals("/v1/weighings?limit=20&mine=false", server.takeRequest().path)
        val w = recent.single()
        assertEquals("0.880", w.weight)
        assertEquals("L1", w.lot!!.ref)
        assertEquals("Bridal necklace", w.lot.item)
        assertEquals("Biswajit", w.karigar!!.name)
    }

    @Test
    fun `error bodies become ApiException with the API code`() = runTest {
        server.enqueue(json("""{"error":{"code":"LOT_NOT_FOUND","message":"No lot with this id."}}""", code = 404))
        try {
            api.lot("nope")
            fail("expected ApiException")
        } catch (e: ApiException) {
            assertEquals(404, e.httpStatus)
            assertEquals("LOT_NOT_FOUND", e.code)
            assertEquals("No lot with this id.", e.message)
        }
    }

    @Test
    fun `an unreachable server is reported as offline`() = runTest {
        server.shutdown()
        try {
            api.board()
            fail("expected OfflineException")
        } catch (e: OfflineException) {
            // expected
        }
    }
}
