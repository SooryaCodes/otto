package com.zevoralabs.otto.camera

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test

class PhotoHashTest {
    @Test
    fun `hashes known vectors as lowercase hex`() {
        // FIPS 180-2 test vectors.
        assertEquals(
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
            PhotoHash.sha256Hex(ByteArray(0)),
        )
        assertEquals(
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
            PhotoHash.sha256Hex("abc".toByteArray(Charsets.US_ASCII)),
        )
    }

    @Test
    fun `hashes the exact bytes so one changed byte gives a different hash`() {
        // A fake JPEG: SOI marker, some bytes, EOI marker.
        val jpeg = byteArrayOf(0xFF.toByte(), 0xD8.toByte(), 1, 2, 3, 0xFF.toByte(), 0xD9.toByte())
        val same = jpeg.copyOf()
        val changed = jpeg.copyOf().also { it[3] = 9 }
        assertEquals(PhotoHash.sha256Hex(jpeg), PhotoHash.sha256Hex(same))
        assertNotEquals(PhotoHash.sha256Hex(jpeg), PhotoHash.sha256Hex(changed))
        assertEquals(64, PhotoHash.sha256Hex(jpeg).length)
    }

    @Test
    fun `handles every byte value including high bytes`() {
        val all = ByteArray(256) { it.toByte() }
        assertEquals(
            "40aff2e9d2d8922e47afd4648e6967497158785fbd1da870e7110266bf944880",
            PhotoHash.sha256Hex(all),
        )
    }
}
