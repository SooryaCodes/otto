package com.zevoralabs.otto.ui.format

/**
 * Turns what a person types in a form into the integers the API expects, without floating
 * point: "2.25" % -> 225 basis points, "350.00" ₹ -> 35000 paise, "0.250" g -> 250 mg.
 * This is input parsing only; the app does no arithmetic on stored gold or money.
 */
object Units {
    private val DECIMAL = Regex("^\\d{1,9}(\\.\\d+)?$")

    /** "2.25" with 2 places -> 225. Null if not a plain non-negative number with at most [places] decimals. */
    fun scaled(text: String, places: Int): Long? {
        val t = text.trim()
        if (!DECIMAL.matches(t)) return null
        val whole = t.substringBefore('.')
        val frac = t.substringAfter('.', "")
        if (frac.length > places) return null
        var factor = 1L
        repeat(places) { factor *= 10 }
        return whole.toLong() * factor + (frac.padEnd(places, '0').ifEmpty { "0" }).toLong()
    }

    fun percentToBp(text: String): Int? = scaled(text, 2)?.toInt()
    fun rupeesToPaise(text: String): Long? = scaled(text, 2)
    fun gramsToMg(text: String): Int? = scaled(text, 3)?.toInt()
}
