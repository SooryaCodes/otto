package com.zevoralabs.otto.ui.format

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HuidTextTest {
    @Test
    fun `accepts six letters or digits typed any way`() {
        assertTrue(HuidText.isValid("AB12CD"))
        assertTrue(HuidText.isValid(" ab 12-cd "))
        assertEquals("AB12CD", HuidText.normalize(" ab 12-cd "))
    }

    @Test
    fun `refuses codes that cannot be a HUID`() {
        assertFalse(HuidText.isValid("AB12C"))
        assertFalse(HuidText.isValid("AB12CDE"))
        assertFalse(HuidText.isValid("AB12C!"))
        assertFalse(HuidText.isValid(""))
    }

    @Test
    fun `reads the weight a phone reading shows, for the e-way check`() {
        assertEquals("62.000", ReadingWeight.forCheck("62.000 g"))
        assertEquals("62.500", ReadingWeight.forCheck("62,50"))
        assertEquals("0.485", ReadingWeight.forCheck("000.485"))
        assertNull(ReadingWeight.forCheck("no number"))
        assertNull(ReadingWeight.forCheck(null))
        assertEquals(62_000L, ReadingWeight.milligrams("62.000"))
        assertNull(ReadingWeight.milligrams("62.5"))
    }
}
