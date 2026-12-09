package com.zevoralabs.otto.data.api

import kotlinx.coroutines.test.runTest
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test

/** Disputes: filters in the query, bodies with no nulls (the API's schema takes a missing field, not a null), errors by code. */
class DisputeApiTest {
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
    fun `the list is asked for open, for one lot`() = runTest {
        server.enqueue(json("[]"))
        api.disputes(status = "open", lotId = "lot_demo_1")
        assertEquals("/v1/disputes?status=open&lotId=lot_demo_1", server.takeRequest().path)
    }

    @Test
    fun `moving on, the assay and the close post only what was given`() = runTest {
        // The API answers with its dispute row; the app does not read it.
        val row = """{"id":"dsp_demo_1","workshopId":"ws_demo","weighingId":"wgh_demo_12","stage":"assay","assayTouchBp":null}"""
        repeat(3) { server.enqueue(json(row, code = 201)) }

        api.advanceDispute("dsp_demo_1", "assay", "Both named the centre", "Sample Assay Centre")
        api.recordAssay("dsp_demo_1", "91.45")
        api.closeDispute("dsp_demo_1", "The assay settles it", agreedTouch = "91.45")

        server.takeRequest().let {
            assertEquals("/v1/disputes/dsp_demo_1/advance", it.path)
            assertEquals("""{"stage":"assay","note":"Both named the centre","assayCentre":"Sample Assay Centre"}""", it.body.readUtf8())
        }
        server.takeRequest().let {
            assertEquals("/v1/disputes/dsp_demo_1/assay", it.path)
            assertEquals("""{"touch":"91.45"}""", it.body.readUtf8())
        }
        server.takeRequest().let {
            assertEquals("/v1/disputes/dsp_demo_1/close", it.path)
            assertEquals("""{"outcome":"The assay settles it","agreedTouch":"91.45"}""", it.body.readUtf8())
        }
    }

    @Test
    fun `a refused step comes back as its code`() = runTest {
        server.enqueue(json("""{"error":{"code":"BAD_STAGE","message":"Disputes only move forward"}}""", code = 400))
        try {
            api.advanceDispute("dsp_demo_1", "third_scale", "back")
            fail("expected BAD_STAGE")
        } catch (e: ApiException) {
            assertEquals("BAD_STAGE", e.code)
        }
    }
}
