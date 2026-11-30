package com.zevoralabs.otto.ui.format

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PhotoUrlsTest {
    private val emulator = "http://10.0.2.2:4000/v1"

    @Test
    fun `localhost photo urls point at the configured server`() {
        assertEquals(
            "http://10.0.2.2:4000/v1/files/ws_demo/photos/wgh_demo_2.png",
            PhotoUrls.resolve("http://localhost:4000/v1/files/ws_demo/photos/wgh_demo_2.png", emulator),
        )
    }

    @Test
    fun `relative urls resolve against the server`() {
        assertEquals("http://10.0.2.2:4000/v1/files/p.png", PhotoUrls.resolve("/v1/files/p.png", emulator))
    }

    @Test
    fun `other urls are left alone`() {
        assertEquals("https://cdn.example.com/p.jpg", PhotoUrls.resolve("https://cdn.example.com/p.jpg", emulator))
        assertEquals("file:/data/p.jpg", PhotoUrls.resolve("file:/data/p.jpg", emulator))
        assertEquals("http://localhost:4000/p.png", PhotoUrls.resolve("http://localhost:4000/p.png", "http://localhost:4000/v1"))
        assertNull(PhotoUrls.resolve(null, emulator))
    }
}
