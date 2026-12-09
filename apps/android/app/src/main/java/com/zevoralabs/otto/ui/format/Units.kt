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

    /** A scale capacity typed in grams ("6000", "6000.5") -> milligrams, as a Long so 100 kg fits. */
    fun capacityToMg(text: String): Long? = scaled(text, 3)

    /** 35000 paise -> "₹350.00", 12345678 -> "₹1,23,456.78" (Indian grouping). Display only, for a rate kept in paise. */
    fun rupeesText(paise: Long): String {
        val sign = if (paise < 0) "-" else ""
        val abs = kotlin.math.abs(paise)
        val whole = (abs / 100).toString()
        val grouped = if (whole.length <= 3) whole else whole.dropLast(3).reversed().chunked(2).joinToString(",").reversed() + "," + whole.takeLast(3)
        return "$sign₹$grouped.${(abs % 100).toString().padStart(2, '0')}"
    }

    /** 225 basis points -> "2.25". */
    fun bpToPercent(bp: Int): String = "${bp / 100}.${(bp % 100).toString().padStart(2, '0')}"

    /** 1500 paise -> "15"; 1550 -> "15.5". For a rupee field's placeholder; no rounding. */
    fun paiseToRupeesInput(paise: Long): String {
        val frac = (paise % 100).toString().padStart(2, '0').trimEnd('0')
        return if (frac.isEmpty()) (paise / 100).toString() else "${paise / 100}.$frac"
    }

    /** 6000000 mg -> "6000"; 6000500 -> "6000.5". For showing a capacity in a gram field; no rounding. */
    fun mgToGramsText(mg: Long): String {
        val whole = mg / 1000
        val frac = (mg % 1000).toString().padStart(3, '0').trimEnd('0')
        return if (frac.isEmpty()) whole.toString() else "$whole.$frac"
    }
}
