package com.zevoralabs.otto.camera

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.util.Log
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.Text
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.TextRecognizer
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

/**
 * Reads the scale display on the phone with ML Kit text recognition (Latin, bundled model).
 * It returns the raw text only. It never decides what the weight is: the API's Checker does.
 */
class ScaleTextReader {
    val recognizer: TextRecognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)

    /** Reads the captured JPEG, upright and cropped to the guide frame. Empty string if nothing was read. */
    suspend fun readCaptured(
        jpeg: ByteArray,
        rotationDegrees: Int,
        viewWidth: Float,
        viewHeight: Float,
    ): String {
        val decoded = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.size) ?: return ""
        val upright = if (rotationDegrees != 0) {
            Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, Matrix().apply { postRotate(rotationDegrees.toFloat()) }, true)
        } else {
            decoded
        }
        val cropped = if (viewWidth > 0 && viewHeight > 0) {
            val r = GuideFrame.inImage(viewWidth, viewHeight, upright.width.toFloat(), upright.height.toFloat())
            val w = r.width.toInt().coerceAtLeast(1)
            val h = r.height.toInt().coerceAtLeast(1)
            Bitmap.createBitmap(upright, r.left.toInt(), r.top.toInt(), w.coerceAtMost(upright.width - r.left.toInt()), h.coerceAtMost(upright.height - r.top.toInt()))
        } else {
            upright
        }
        val text = recognize(cropped)
        Log.d(TAG, "Captured frame read: '${text.replace('\n', ' ')}'")
        return text
    }

    private suspend fun recognize(bitmap: Bitmap): String = suspendCancellableCoroutine { cont ->
        recognizer.process(InputImage.fromBitmap(bitmap, 0))
            .addOnSuccessListener { cont.resume(joinLines(it)) }
            .addOnFailureListener {
                Log.w(TAG, "Text recognition failed", it)
                cont.resume("")
            }
    }

    fun close() = recognizer.close()

    companion object {
        private const val TAG = "OttoReader"

        /** All recognised lines, top to bottom, as the raw text the API receives. */
        fun joinLines(text: Text): String =
            text.textBlocks.flatMap { it.lines }
                .sortedBy { it.boundingBox?.top ?: 0 }
                .joinToString("\n") { it.text }
                .trim()

        /** Lines whose centre lies inside the guide frame (view coordinates), for the live reading. */
        fun linesInside(text: Text, guide: PxRect): String =
            text.textBlocks.flatMap { it.lines }
                .filter { line ->
                    val box = line.boundingBox ?: return@filter false
                    guide.contains(box.exactCenterX(), box.exactCenterY())
                }
                .sortedBy { it.boundingBox?.top ?: 0 }
                .joinToString(" ") { it.text }
                .trim()
    }
}
