package com.zevoralabs.otto.ui.format

/**
 * Input help for HUIDs and for the e-way check. The API checks every HUID again (@otto/domain);
 * this only tells the owner at once when a code cannot be right.
 */
object HuidText {
    private val VALID = Regex("^[A-Z0-9]{6}$")

    /** " ab 12-cd " -> "AB12CD": spaces and dashes people type between groups are dropped. */
    fun normalize(raw: String): String = raw.replace(Regex("[\\s-]+"), "").uppercase()

    /** Six letters or digits, as BIS prints it on the piece and the receipt. */
    fun isValid(raw: String): Boolean = VALID.matches(normalize(raw))
}

/** The weight a phone reading shows, as the API's "62.000", for the e-way check before saving. */
object ReadingWeight {
    private val NUMBER = Regex("(\\d{1,5})[.,](\\d{2,3})(?!\\d)")

    /** "62.000 g" -> "62.000", "62,50" -> "62.500". No number, or an odd one, gives null. */
    fun forCheck(reading: String?): String? {
        val match = NUMBER.find(reading?.replace(Regex("\\s+"), "") ?: return null) ?: return null
        val (whole, frac) = match.destructured
        return "${whole.trimStart('0').ifEmpty { "0" }}.${frac.padEnd(3, '0')}"
    }

    /** "62.000" -> 62000 milligrams. Only the three-decimal form is accepted. */
    fun milligrams(weight: String): Long? {
        val m = Regex("^(\\d{1,6})\\.(\\d{3})$").find(weight) ?: return null
        return m.groupValues[1].toLong() * 1000 + m.groupValues[2].toLong()
    }
}
