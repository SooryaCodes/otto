package com.zevoralabs.otto.data

import com.zevoralabs.otto.data.api.ApiException
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The same cases as packages/domain/test/trust.test.ts, so the form and the API agree. */
class GuardianCheckTest {
    @Test
    fun `asks for nothing when the person is 18 or over`() {
        assertEquals(emptyList<GuardianProblem>(), GuardianCheck.problems(false, null, null, null))
        assertEquals(emptyList<GuardianProblem>(), GuardianCheck.problems(false, "", "+91", "+911000000006"))
    }

    @Test
    fun `needs a guardian's name and a number`() {
        assertEquals(
            listOf(GuardianProblem.NAME_NEEDED, GuardianProblem.NUMBER_NEEDED),
            GuardianCheck.problems(true, null, null, null),
        )
        assertEquals(listOf(GuardianProblem.NAME_NEEDED), GuardianCheck.problems(true, "   ", "+911000000007", "+911000000006"))
    }

    @Test
    fun `a number needs at least 8 digits`() {
        assertEquals(listOf(GuardianProblem.NUMBER_NEEDED), GuardianCheck.problems(true, "Tapan", "+91", "+911000000006"))
        assertEquals(listOf(GuardianProblem.NUMBER_NEEDED), GuardianCheck.problems(true, "Tapan", "+91 1000", "+911000000006"))
        assertEquals(emptyList<GuardianProblem>(), GuardianCheck.problems(true, "Tapan", "10000000", "+911000000006"))
    }

    @Test
    fun `the guardian's number must not be the person's own, compared by digits only`() {
        assertEquals(
            listOf(GuardianProblem.SAME_NUMBER),
            GuardianCheck.problems(true, "Tapan", "+91 10000 00001", "911000000001"),
        )
        assertEquals(emptyList<GuardianProblem>(), GuardianCheck.problems(true, "Tapan", "+911000000007", "+911000000006"))
    }

    @Test
    fun `codes match the API's GUARDIAN_NEEDED details`() {
        assertEquals(
            listOf("GUARDIAN_NAME_NEEDED", "GUARDIAN_NUMBER_NEEDED", "GUARDIAN_SAME_NUMBER"),
            GuardianProblem.entries.map { it.code },
        )
    }

    @Test
    fun `an empty number never matches`() {
        assertFalse(GuardianCheck.sameNumber("", ""))
        assertFalse(GuardianCheck.sameNumber(null, "+911000000001"))
        assertTrue(GuardianCheck.sameNumber("+91-1000-000001", "911000000001"))
    }

    @Test
    fun `reads the API's GUARDIAN_NEEDED problems, and says when one is new to this app`() {
        fun refusal(details: String?) = GuardianRefusal.of(
            ApiException(400, "GUARDIAN_NEEDED", "needed", details?.let { Json.parseToJsonElement(it) }),
        )
        assertEquals(
            GuardianRefusal(listOf(GuardianProblem.NAME_NEEDED, GuardianProblem.NUMBER_NEEDED), unknown = false),
            refusal("""{"problems":["GUARDIAN_NAME_NEEDED","GUARDIAN_NUMBER_NEEDED"]}"""),
        )
        assertEquals(GuardianRefusal(listOf(GuardianProblem.SAME_NUMBER), unknown = true), refusal("""{"problems":["GUARDIAN_SAME_NUMBER","GUARDIAN_AGE"]}"""))
        assertEquals(GuardianRefusal(emptyList(), unknown = true), refusal(null))
        assertNull(GuardianRefusal.of(ApiException(400, "VALIDATION", "bad")))
        assertNull(GuardianRefusal.of(IllegalStateException("x")))
    }
}
