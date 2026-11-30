package com.zevoralabs.otto.ui.format

import java.net.URI

/**
 * The API may return photo URLs on `localhost` (as the server sees itself). From the emulator or
 * a phone, localhost is the device, so those URLs are pointed at the configured server's host.
 * Relative URLs are resolved against the server too. Anything else is used as is.
 */
object PhotoUrls {
    private val LOCAL_HOSTS = setOf("localhost", "127.0.0.1", "0.0.0.0")

    fun resolve(photoUrl: String?, baseUrl: String): String? {
        if (photoUrl.isNullOrBlank()) return null
        val base = runCatching { URI(baseUrl.trim()) }.getOrNull() ?: return photoUrl
        if (photoUrl.startsWith("/")) return URI(base.scheme, null, base.host, base.port, photoUrl, null, null).toString()
        val photo = runCatching { URI(photoUrl) }.getOrNull() ?: return photoUrl
        if (photo.scheme !in setOf("http", "https") || photo.host !in LOCAL_HOSTS || base.host in LOCAL_HOSTS) return photoUrl
        return URI(base.scheme, photo.userInfo, base.host, base.port, photo.path, photo.query, photo.fragment).toString()
    }
}
