package com.zevoralabs.otto.data.api

import com.zevoralabs.otto.data.model.Board
import com.zevoralabs.otto.data.model.ItemType
import com.zevoralabs.otto.data.model.Lot
import com.zevoralabs.otto.data.model.WeighingData
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okio.Buffer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Touch, stones and silver as the API sends and takes them (docs/engineering/API.md). */
class TouchContractTest {
    private val base = WeighingData(
        lotId = "lot_1",
        direction = "return",
        kind = "piece",
        phoneReading = "51.100 g",
        photoHash = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
        capturedAt = "2026-11-30T10:15:00+05:30",
        clientId = "6f1c2a52-8f0e-4a7b-9c51-0d2a3b4c5d6e",
    )

    private fun dataJson(body: okhttp3.MultipartBody) =
        OttoJson.parseToJsonElement(Buffer().also { body.part(0).body.writeTo(it) }.readUtf8()).jsonObject

    @Test
    fun `sends touch and stones only when they were entered`() {
        val plain = dataJson(WeighingMultipart.body(base, byteArrayOf(1)))
        assertFalse(plain.containsKey("touch"))
        assertFalse(plain.containsKey("stoneCarats"))

        val full = dataJson(WeighingMultipart.body(base.copy(touch = "91.20", stoneCount = 24, stoneCarats = "7.50"), byteArrayOf(1)))
        assertEquals("91.20", full["touch"]!!.jsonPrimitive.content)
        assertEquals("24", full["stoneCount"]!!.jsonPrimitive.content)
        assertEquals("7.50", full["stoneCarats"]!!.jsonPrimitive.content)
    }

    @Test
    fun `adds the slip photo as a third part named slip`() {
        val body = WeighingMultipart.body(base, byteArrayOf(1), slip = byteArrayOf(2, 3))
        assertEquals(3, body.parts.size)
        assertEquals("form-data; name=\"slip\"; filename=\"${base.clientId}-slip.jpg\"", body.part(2).headers!!["Content-Disposition"])
        assertEquals(2, WeighingMultipart.body(base, byteArrayOf(1)).parts.size)
    }

    @Test
    fun `reads gross, stones, net, fine and the touch check on a lot`() {
        val lot = OttoJson.decodeFromString(
            Lot.serializer(),
            """
            {"id":"lot_5","ref":"L5","karigar":{"id":"k","name":"Selvam"},"item":"Kundan necklace","metal":"gold","purityPpt":916,
             "status":"open","itemType":"kundan","touch":"91.60","creditTouch":null,
             "stones":{"gross":"45.400","stones":"6.000","net":"39.400"},
             "fine":{"issued":"36.640","returned":"36.090","out":"0.550"},
             "touchCheck":{"issued":"91.70","returned":"91.20","tolerance":"0.40","verdict":"below_tolerance"},
             "weighings":[{"id":"w","direction":"return","kind":"piece","weight":"45.400","status":"locked",
               "touch":{"value":"91.60","bp":9160,"measured":true,"slipUrl":"https://example.test/s.jpg"},
               "stones":{"count":36,"weight":"6.000","carats":"30.00"},"gross":"45.400","net":"39.400","fine":"36.090"}]}
            """.trimIndent(),
        )
        assertTrue(ItemType.hasStones(lot.itemType))
        assertEquals("39.400", lot.stones!!.net)
        assertEquals("0.550", lot.fine!!.out)
        assertEquals("below_tolerance", lot.touchCheck!!.verdict)
        val w = lot.weighings.single()
        assertEquals("30.00", w.stones!!.carats)
        assertEquals(36, w.stones!!.count)
        assertTrue(w.touch!!.measured)
        assertEquals("39.400", w.net)
    }

    @Test
    fun `keeps silver apart on the board and reads older payloads without it`() {
        val board = OttoJson.decodeFromString(
            Board.serializer(),
            """{"totals":{"heldFine":"9.160","heldFineSilver":"92.500"},"karigars":[{"party":{"id":"k","name":"A"},"heldFine":"9.160","heldFineSilver":"92.500"}]}""",
        )
        assertEquals("92.500", board.totals.heldFineSilver)
        assertEquals("92.500", board.karigars.single().heldFineSilver)
        val old = OttoJson.decodeFromString(Board.serializer(), """{"totals":{"heldFine":"1.000"}}""")
        assertNull(old.totals.heldFineSilver)
    }
}
