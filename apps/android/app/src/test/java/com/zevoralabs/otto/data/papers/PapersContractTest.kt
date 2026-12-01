package com.zevoralabs.otto.data.papers

import com.zevoralabs.otto.data.api.ApiException
import com.zevoralabs.otto.data.api.OttoJson
import com.zevoralabs.otto.data.model.Lot
import com.zevoralabs.otto.data.model.PartyRef
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

class PapersContractTest {
    private val lot = Lot(id = "l-17", ref = "17", karigar = PartyRef("p-1", "Ravi"), item = "ring set", metal = "gold", purityPpt = 916, status = "open")
    private val fake = FakePapersApi(lot = { lot })

    @Test
    fun `decodes the API's e-way answer, extra fields and all`() {
        val body = """
            {"purpose":"issue","level":"required","warn":true,"message":"E-way bill needed","weight":"90.000","goodsPaise":101250000,
             "labourPaise":0,"taxPaise":3037500,"totalPaise":104287500,"totalText":"₹10,42,875.00","thresholdPaise":100000000,
             "missingRates":[],"isSale":false,"recipient":null,"items":[],"needsCaCheck":true,
             "partA":{"fields":[{"code":"A.1","label":"GSTIN of Supplier","value":"32AAAAA0000A1Z5","toFill":false}],"reason":{"code":"3","text":"Job Work"},"partBRequired":false,"notes":["Only Part A"]}}
        """.trimIndent()
        val r = OttoJson.decodeFromString(EwayResult.serializer(), body)
        assertTrue(r.warn)
        assertEquals(EwayResult.REQUIRED, r.level)
        assertEquals("32AAAAA0000A1Z5", r.partA.fields.single().value)
    }

    @Test
    fun `sample data warns at 90 g of 22K and stays quiet at 62 g`() = runTest {
        val big = fake.checkEway(EwayRequest(EwayRequest.ISSUE, listOf(EwayItem("l-17", "90.000"))))
        assertTrue(big.warn)
        assertEquals(104_287_500L, big.totalPaise)
        assertEquals("₹10,42,875.00", big.totalText)
        assertTrue(big.simulated)
        val small = fake.checkEway(EwayRequest(EwayRequest.ISSUE, listOf(EwayItem("l-17", "62.000"))))
        assertFalse(small.warn)
        assertEquals(71_842_500L, small.totalPaise)
    }

    @Test
    fun `sample data refuses a bad HUID and a duplicate`() = runTest {
        try {
            fake.addHuids("l-17", NewHuids(items = listOf(NewHuid("AB12C"))), byteArrayOf(1))
            fail("expected BAD_HUID")
        } catch (e: ApiException) {
            assertEquals("BAD_HUID", e.code)
        }
        val added = fake.addHuids("l-17", NewHuids(items = listOf(NewHuid("zx98yw", weight = "14.320"))), byteArrayOf(1))
        assertEquals("ZX98YW", added.single().huid)
        try {
            fake.addHuids("l-17", NewHuids(items = listOf(NewHuid("ZX98YW"))), byteArrayOf(1))
            fail("expected HUID_TAKEN")
        } catch (e: ApiException) {
            assertEquals("HUID_TAKEN", e.code)
        }
    }
}
