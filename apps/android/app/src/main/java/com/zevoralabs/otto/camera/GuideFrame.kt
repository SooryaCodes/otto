package com.zevoralabs.otto.camera

/** A rectangle in pixels. Plain numbers so it can be tested off the device. */
data class PxRect(val left: Float, val top: Float, val right: Float, val bottom: Float) {
    val width: Float get() = right - left
    val height: Float get() = bottom - top
    fun contains(x: Float, y: Float): Boolean = x in left..right && y in top..bottom
}

/**
 * The guide frame drawn over the camera preview, as fractions of the preview. The live reading
 * only keeps text inside it, and the captured photo is cropped to it before the phone reads it.
 */
object GuideFrame {
    const val WIDTH_FRACTION = 0.84f
    const val HEIGHT_FRACTION = 0.26f
    const val CENTER_Y_FRACTION = 0.42f

    fun inView(viewWidth: Float, viewHeight: Float): PxRect {
        val w = viewWidth * WIDTH_FRACTION
        val h = viewHeight * HEIGHT_FRACTION
        val left = (viewWidth - w) / 2f
        val top = viewHeight * CENTER_Y_FRACTION - h / 2f
        return PxRect(left, top, left + w, top + h)
    }

    /**
     * Maps the guide from the preview to the upright captured image. The preview shows the
     * camera image scaled to fill the view and centre-cropped (PreviewView FILL_CENTER), so the
     * same scale and offset apply. The result is clamped to the image.
     */
    fun inImage(viewWidth: Float, viewHeight: Float, imageWidth: Float, imageHeight: Float): PxRect {
        val guide = inView(viewWidth, viewHeight)
        val scale = maxOf(viewWidth / imageWidth, viewHeight / imageHeight)
        val offsetX = (imageWidth * scale - viewWidth) / 2f
        val offsetY = (imageHeight * scale - viewHeight) / 2f
        fun x(v: Float) = ((v + offsetX) / scale).coerceIn(0f, imageWidth)
        fun y(v: Float) = ((v + offsetY) / scale).coerceIn(0f, imageHeight)
        return PxRect(x(guide.left), y(guide.top), x(guide.right), y(guide.bottom))
    }
}
