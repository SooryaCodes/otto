package com.zevoralabs.otto.ui.lots

import com.zevoralabs.otto.R
import org.junit.Assert.assertEquals
import org.junit.Test

/** A closed lot's missing pure gold is a loss, not gold still with the karigar. */
class FineOutLabelTest {
    @Test
    fun `an open lot shows pure still out`() {
        assertEquals(R.string.lot_fine_out, fineOutLabel("open"))
    }

    @Test
    fun `a closed lot shows pure lost`() {
        assertEquals(R.string.lot_fine_lost, fineOutLabel("closed"))
    }
}
