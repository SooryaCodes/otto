package com.zevoralabs.otto.ui.format

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class WeightTextTest {
    @Test
    fun `shows three decimals and the unit after a thin space`() {
        assertEquals("62.000\u202Fg", WeightText.format("62.000", "?"))
        assertEquals("0.485\u202Fg", WeightText.format("0.485", "?"))
        assertEquals("100.250\u202Fg", WeightText.format("100.250", "?"))
    }

    @Test
    fun `pads short values without rounding`() {
        assertEquals("62.000", WeightText.digits("62"))
        assertEquals("62.500", WeightText.digits("62.5"))
        assertEquals("0.050", WeightText.digits("0.05"))
        assertEquals("0.000", WeightText.digits("000.0"))
    }

    @Test
    fun `keeps the sign of a gain and drops it on zero`() {
        assertEquals("-0.120\u202Fg", WeightText.format("-0.12", "?"))
        assertEquals("0.000", WeightText.digits("-0.000"))
    }

    @Test
    fun `never rounds or hides a value it cannot show exactly`() {
        assertEquals("62.0005", WeightText.digits("62.0005"))
        assertEquals("62,000", WeightText.digits("62,000"))
        assertEquals("abc", WeightText.digits("abc"))
    }

    @Test
    fun `missing weight shows the missing text`() {
        assertNull(WeightText.digits(null))
        assertNull(WeightText.digits("  "))
        assertEquals("not read", WeightText.format(null, "not read"))
    }

    @Test
    fun `digits stay ASCII whatever the default locale`() {
        val before = java.util.Locale.getDefault()
        try {
            java.util.Locale.setDefault(java.util.Locale.forLanguageTag("bn-IN"))
            assertEquals("62.000\u202Fg", WeightText.format("62.000", "?"))
        } finally {
            java.util.Locale.setDefault(before)
        }
    }
}
