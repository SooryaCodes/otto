package com.zevoralabs.otto.ui.format

import org.junit.Assert.assertEquals
import org.junit.Test

class RateLabelTest {
    @Test
    fun `labels gold from the purity it was saved for, never a fixed 22K`() {
        assertEquals("24K 999", RateLabel.purity("gold", 999))
        assertEquals("22K 916", RateLabel.purity("gold", 916))
        assertEquals("18K 750", RateLabel.purity("gold", 750))
        assertEquals("990", RateLabel.purity("gold", 990))
    }

    @Test
    fun `labels silver by its fineness`() {
        assertEquals("999", RateLabel.purity("silver", 999))
        assertEquals("925", RateLabel.purity("silver", 925))
    }
}
