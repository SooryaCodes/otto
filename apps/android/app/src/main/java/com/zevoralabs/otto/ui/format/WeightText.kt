package com.zevoralabs.otto.ui.format

/**
 * Display rules for weights. The API sends weights as strings with three decimals ("62.000");
 * the app shows them with three decimals and a unit ("62.000 g") and never does arithmetic on
 * them. Text is only padded, never rounded: a value with more than three decimals, or one that
 * is not a plain number, is shown exactly as received so nothing is hidden or changed.
 */
object WeightText {
    private val NUMBER = Regex("^-?\\d+(\\.\\d+)?$")
    const val UNIT = "g"

    /** A thin space between the figure and the unit (DESIGN.md). */
    const val SEPARATOR = "\u2009"

    /** "62.000" -> "62.000", "62.5" -> "62.500", "62" -> "62.000", "-0.12" -> "-0.120". Blank gives null. */
    fun digits(raw: String?): String? {
        val text = raw?.trim() ?: return null
        if (text.isEmpty()) return null
        if (!NUMBER.matches(text)) return text
        val negative = text.startsWith("-")
        val body = text.removePrefix("-")
        val whole = body.substringBefore('.').trimStart('0').ifEmpty { "0" }
        val frac = body.substringAfter('.', "")
        if (frac.length > 3) return text
        val sign = if (negative && (whole != "0" || frac.any { it != '0' })) "-" else ""
        return "$sign$whole.${frac.padEnd(3, '0')}"
    }

    /** "62.000" -> "62.000 g" (thin space). Null or blank gives [missing]. */
    fun format(raw: String?, missing: String): String = digits(raw)?.let { "$it$SEPARATOR$UNIT" } ?: missing
}
