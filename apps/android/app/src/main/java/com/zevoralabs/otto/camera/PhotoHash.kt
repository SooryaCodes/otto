package com.zevoralabs.otto.camera

import java.security.MessageDigest

/**
 * SHA-256 of the exact JPEG bytes that are saved and uploaded, as lowercase hex.
 * The API uses it to refuse a photo that was already used for another weighing.
 */
object PhotoHash {
    fun sha256Hex(bytes: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
        val out = CharArray(digest.size * 2)
        digest.forEachIndexed { i, b ->
            val v = b.toInt() and 0xFF
            out[i * 2] = HEX[v ushr 4]
            out[i * 2 + 1] = HEX[v and 0x0F]
        }
        return String(out)
    }

    private val HEX = "0123456789abcdef".toCharArray()
}
