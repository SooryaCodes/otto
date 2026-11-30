package com.zevoralabs.otto.camera

import org.junit.Assert.assertEquals
import org.junit.Test

class GuideFrameTest {
    @Test
    fun `guide is centred horizontally in the view`() {
        val r = GuideFrame.inView(1000f, 2000f)
        assertEquals(80f, r.left, 0.01f)
        assertEquals(920f, r.right, 0.01f)
        assertEquals(2000f * 0.42f - 2000f * 0.26f / 2f, r.top, 0.01f)
    }

    @Test
    fun `maps to the image when the view crops the image sides`() {
        // A 3:4 image filling a taller 1:2 view: the image is scaled by height and its sides are cropped.
        val view = GuideFrame.inView(1000f, 2000f)
        val r = GuideFrame.inImage(1000f, 2000f, 1500f, 2000f)
        val scale = 1f // 2000 / 2000
        val offsetX = (1500f * scale - 1000f) / 2f
        assertEquals((view.left + offsetX) / scale, r.left, 0.01f)
        assertEquals(view.top, r.top, 0.01f)
        assertEquals(view.width, r.width, 0.01f)
    }

    @Test
    fun `stays inside the image`() {
        val r = GuideFrame.inImage(1080f, 2200f, 480f, 640f)
        assert(r.left >= 0f && r.top >= 0f && r.right <= 480f && r.bottom <= 640f)
    }
}
