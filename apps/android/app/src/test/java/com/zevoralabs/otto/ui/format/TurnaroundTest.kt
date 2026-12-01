package com.zevoralabs.otto.ui.format

import org.junit.Assert.assertEquals
import org.junit.Test

class TurnaroundTest {
    @Test
    fun `splits minutes into days and rounded hours`() {
        assertEquals(Turnaround.Parts(1, 3), Turnaround.parts(27 * 60))
        assertEquals(Turnaround.Parts(1, 3), Turnaround.parts(26 * 60 + 40))
        assertEquals(Turnaround.Parts(0, 5), Turnaround.parts(5 * 60 + 10))
        assertEquals(Turnaround.Parts(5, 0), Turnaround.parts(5 * 24 * 60))
        assertEquals(Turnaround.Parts(0, 0), Turnaround.parts(0))
        assertEquals(Turnaround.Parts(0, 0), Turnaround.parts(-5))
    }
}
