package com.zevoralabs.otto.ui.format

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TouchTextTest {
    @Test
    fun writesTouchWithTwoDecimals() {
        assertEquals("91.70", TouchText.normalize("91.70"))
        assertEquals("91.70", TouchText.normalize("91.7"))
        assertEquals("92.00", TouchText.normalize("92"))
        assertEquals("100.00", TouchText.normalize("100"))
        assertEquals("91.05", TouchText.normalize(" 91.05 "))
    }

    @Test
    fun refusesWhatItWouldHaveToGuess() {
        listOf("91.705", "91,70", "abc", "0", "100.01", "-91.7", "").forEach { assertNull(it, TouchText.normalize(it)) }
        assertTrue(TouchText.isBlankOrValid(""))
        assertFalse(TouchText.isBlankOrValid("91.705"))
    }

    @Test
    fun caratsAreExactMilligrams() {
        assertEquals(1500, Carats.toMg("7.50"))
        assertEquals(1500, Carats.toMg("7.5"))
        assertEquals(2400, Carats.toMg("12"))
        assertEquals(2, Carats.toMg("0.01"))
        assertNull(Carats.toMg("7.505"))
        assertEquals("7.50", Carats.normalize("7.5"))
    }

    @Test
    fun showsMilligramsAsCaratsLikeTheApi() {
        assertEquals("7.50", Carats.fromMg(1500))
        assertEquals("1.00", Carats.fromMg(200))
        assertEquals("0.01", Carats.fromMg(1))
        assertEquals("30.00", Carats.fromMg(6000))
    }
}
