package com.zevoralabs.otto.data.api

import com.zevoralabs.otto.data.model.WeighingData
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okio.Buffer
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class WeighingMultipartTest {
    private val data = WeighingData(
        lotId = "l-14",
        direction = "issue",
        kind = "metal",
        phoneReading = "62.000 g",
        photoHash = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
        capturedAt = "2026-11-30T10:15:00+05:30",
        clientId = "6f1c2a52-8f0e-4a7b-9c51-0d2a3b4c5d6e",
    )
    private val jpeg = byteArrayOf(0xFF.toByte(), 0xD8.toByte(), 10, 20, 30, 0xFF.toByte(), 0xD9.toByte())

    @Test
    fun `body is form data with a data part then a photo part`() {
        val body = WeighingMultipart.body(data, jpeg)

        assertEquals("multipart", body.type.type)
        assertEquals("form-data", body.type.subtype)
        assertEquals(2, body.parts.size)
        assertEquals("form-data; name=\"data\"", body.part(0).headers!!["Content-Disposition"])
        assertEquals(
            "form-data; name=\"photo\"; filename=\"${data.clientId}.jpg\"",
            body.part(1).headers!!["Content-Disposition"],
        )
        assertEquals("image/jpeg", body.part(1).body.contentType().toString())
        assertTrue(body.part(0).body.contentType().toString().startsWith("application/json"))
    }

    @Test
    fun `data part carries exactly the fields in API md`() {
        val part = WeighingMultipart.dataPart(data)
        val text = Buffer().also { part.body.writeTo(it) }.readUtf8()
        val json = Json.parseToJsonElement(text).jsonObject

        assertEquals(
            setOf("lotId", "direction", "kind", "phoneReading", "photoHash", "capturedAt", "clientId"),
            json.keys,
        )
        assertEquals("62.000 g", json["phoneReading"]!!.jsonPrimitive.content)
        assertEquals(data.clientId, json["clientId"]!!.jsonPrimitive.content)
        assertEquals(data.photoHash, json["photoHash"]!!.jsonPrimitive.content)
    }

    @Test
    fun `photo part carries the same bytes that were hashed`() {
        val part = WeighingMultipart.photoPart(data.clientId, jpeg)
        val sent = Buffer().also { part.body.writeTo(it) }.readByteArray()

        assertArrayEquals(jpeg, sent)
        assertEquals(com.zevoralabs.otto.camera.PhotoHash.sha256Hex(jpeg), com.zevoralabs.otto.camera.PhotoHash.sha256Hex(sent))
    }

    @Test
    fun `an empty phone reading is still sent, as an empty string`() {
        val part = WeighingMultipart.dataPart(data.copy(phoneReading = ""))
        val json = Json.parseToJsonElement(Buffer().also { part.body.writeTo(it) }.readUtf8()).jsonObject
        assertEquals("", json["phoneReading"]!!.jsonPrimitive.content)
    }
}
