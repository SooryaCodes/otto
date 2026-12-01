package com.zevoralabs.otto.camera

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Log
import java.io.ByteArrayOutputStream

/**
 * A photo of a hallmarking centre's receipt, made small enough to send: the longer side at most
 * [MAX_SIDE] pixels, JPEG at [QUALITY]. Readable print survives; a phone's 12 MP photo does not need to.
 */
object ReceiptJpeg {
    const val MAX_SIDE = 1600
    const val QUALITY = 85
    private const val TAG = "OttoReceipt"

    fun fromBitmap(bitmap: Bitmap): ByteArray {
        val scaled = scaleDown(bitmap)
        return ByteArrayOutputStream().use { out ->
            scaled.compress(Bitmap.CompressFormat.JPEG, QUALITY, out)
            out.toByteArray()
        }
    }

    /** Null when the picked file cannot be read as an image. Call off the main thread. */
    fun fromUri(resolver: ContentResolver, uri: Uri): ByteArray? = runCatching {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        val sample = sampleSize(bounds.outWidth, bounds.outHeight)
        val bitmap = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample }) }
            ?: return@runCatching null
        fromBitmap(bitmap)
    }.onFailure { Log.w(TAG, "Receipt photo not read: ${it.message}") }.getOrNull()

    /** The power of two that brings the longer side down to about twice [MAX_SIDE] before the exact scale. */
    fun sampleSize(width: Int, height: Int): Int {
        var sample = 1
        val longer = maxOf(width, height)
        while (longer / (sample * 2) >= MAX_SIDE * 2) sample *= 2
        return sample
    }

    private fun scaleDown(bitmap: Bitmap): Bitmap {
        val longer = maxOf(bitmap.width, bitmap.height)
        if (longer <= MAX_SIDE) return bitmap
        val w = bitmap.width * MAX_SIDE / longer
        val h = bitmap.height * MAX_SIDE / longer
        return Bitmap.createScaledBitmap(bitmap, maxOf(1, w), maxOf(1, h), true)
    }
}
