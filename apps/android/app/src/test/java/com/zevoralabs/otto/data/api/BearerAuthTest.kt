package com.zevoralabs.otto.data.api

import kotlinx.coroutines.test.runTest
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test

/** A 401 to a signed-in request ends the session; a 401 at sign in, or any other error, does not. */
class BearerAuthTest {
    private val server = MockWebServer()
    private val refused = mutableListOf<String>()
    private var token: String? = "old-token"

    @Before
    fun setUp() = server.start()

    @After
    fun tearDown() = server.shutdown()

    private fun api() = RetrofitOttoApi.create(
        baseUrl = server.url("/v1").toString().removeSuffix("/"),
        token = { token },
        debugLogging = false,
        onTokenRejected = { refused += it },
    )

    private fun json(body: String, code: Int) =
        MockResponse().setResponseCode(code).setHeader("Content-Type", "application/json").setBody(body)

    @Test
    fun `an expired session is reported with the token that was refused`() = runTest {
        server.enqueue(json("""{"error":{"code":"UNAUTHENTICATED","message":"Your session has expired. Sign in again."}}""", 401))

        try {
            api().board()
            fail("expected ApiException")
        } catch (e: ApiException) {
            assertEquals(401, e.httpStatus)
        }

        assertEquals("Bearer old-token", server.takeRequest().getHeader("Authorization"))
        assertEquals(listOf("old-token"), refused)
    }

    @Test
    fun `a wrong password at sign in is not a refused session`() = runTest {
        token = null
        server.enqueue(json("""{"error":{"code":"UNAUTHENTICATED","message":"Wrong phone or password."}}""", 401))

        try {
            api().login("+911000000000", "wrong")
            fail("expected ApiException")
        } catch (e: ApiException) {
            assertEquals(401, e.httpStatus)
        }

        assertTrue(refused.isEmpty())
    }

    @Test
    fun `other errors leave the session alone`() = runTest {
        server.enqueue(json("""{"error":{"code":"FORBIDDEN","message":"Owners only."}}""", 403))

        try {
            api().board()
            fail("expected ApiException")
        } catch (e: ApiException) {
            assertEquals(403, e.httpStatus)
        }

        assertTrue(refused.isEmpty())
    }
}
