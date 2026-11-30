package com.zevoralabs.otto.ui.format

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class UnitsTest {
    @Test
    fun `converts typed values to integers without floating point`() {
        assertEquals(225, Units.percentToBp("2.25"))
        assertEquals(100, Units.percentToBp("1"))
        assertEquals(35_000L, Units.rupeesToPaise("350.00"))
        assertEquals(35_050L, Units.rupeesToPaise("350.5"))
        assertEquals(250, Units.gramsToMg("0.250"))
        assertEquals(62_000, Units.gramsToMg("62"))
    }

    @Test
    fun `refuses values it would have to round or guess`() {
        assertNull(Units.percentToBp("2.255"))
        assertNull(Units.gramsToMg("0.2505"))
        assertNull(Units.rupeesToPaise("-5"))
        assertNull(Units.rupeesToPaise("1,000"))
        assertNull(Units.gramsToMg(""))
    }
}
