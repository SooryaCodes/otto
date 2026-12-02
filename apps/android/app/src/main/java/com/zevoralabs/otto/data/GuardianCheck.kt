package com.zevoralabs.otto.data

/** Same codes as the API's `GUARDIAN_NEEDED` details (packages/domain/src/trust.ts). */
enum class GuardianProblem(val code: String) {
    NAME_NEEDED("GUARDIAN_NAME_NEEDED"),
    NUMBER_NEEDED("GUARDIAN_NUMBER_NEEDED"),
    SAME_NUMBER("GUARDIAN_SAME_NUMBER"),
}

/**
 * The input check for a person under 18, a copy of `guardianProblems` in
 * packages/domain/src/trust.ts so the owner gets the answer before saving. The API runs the same
 * rule and has the last word.
 */
object GuardianCheck {
    /** Only the digits, so "+91 10000 00001" and "911000000001" compare equal. */
    fun digitsOf(phone: String?): String = phone.orEmpty().filter { it in '0'..'9' }

    fun sameNumber(a: String?, b: String?): Boolean {
        val x = digitsOf(a)
        return x.isNotEmpty() && x == digitsOf(b)
    }

    /** What is missing: the guardian's name, and their own number (at least 8 digits, not the person's). */
    fun problems(under18: Boolean, guardianName: String?, guardianWhatsapp: String?, whatsapp: String?): List<GuardianProblem> {
        if (!under18) return emptyList()
        return buildList {
            if (guardianName.isNullOrBlank()) add(GuardianProblem.NAME_NEEDED)
            if (digitsOf(guardianWhatsapp).length < 8) add(GuardianProblem.NUMBER_NEEDED)
            else if (sameNumber(guardianWhatsapp, whatsapp)) add(GuardianProblem.SAME_NUMBER)
        }
    }
}
