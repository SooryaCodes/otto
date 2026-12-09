package com.zevoralabs.otto.ui.disputes

import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.api.ApiException
import com.zevoralabs.otto.ui.components.UiText
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class DisputeInputTest {
    @Test
    fun `an agreed weight is written with three decimals and must be above zero`() {
        assertEquals("12.480", DisputeInput.weight("12.48"))
        assertEquals("12.000", DisputeInput.weight(" 12 "))
        assertNull(DisputeInput.weight("12.4805"))
        assertNull(DisputeInput.weight("0"))
        assertNull(DisputeInput.weight("12,48"))
    }

    @Test
    fun `an agreed touch is written with two decimals, above 0 and at most 100`() {
        assertEquals("91.40", DisputeInput.touch("91.4"))
        assertNull(DisputeInput.touch("100.01"))
        assertNull(DisputeInput.touch("0"))
    }

    @Test
    fun `the API's dispute errors are said in the owner's language`() {
        assertEquals(UiText.Res(R.string.dispute_error_stage), disputeErrorText(ApiException(400, "BAD_STAGE", "Disputes only move forward")))
        assertEquals(UiText.Res(R.string.dispute_need_centre), disputeErrorText(ApiException(400, "ASSAY_CENTRE", "Name the centre")))
        assertEquals(UiText.Raw("Something new"), disputeErrorText(ApiException(400, "SOMETHING", "Something new")))
    }
}
