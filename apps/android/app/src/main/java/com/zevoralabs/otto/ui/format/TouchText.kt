package com.zevoralabs.otto.ui.format

/**
 * Touch and carats typed at the counter, checked and written the way the API expects.
 * Input parsing and display only: fine gold and net weights come from the API.
 */
object TouchText {
    /** "91.7" -> "91.70", "92" -> "92.00". Null if it is not a touch: more than two decimals, zero, or above 100. */
    fun normalize(input: String): String? {
        val bp = Units.scaled(input, 2) ?: return null
        if (bp <= 0 || bp > 10_000) return null
        return "${bp / 100}.${(bp % 100).toString().padStart(2, '0')}"
    }

    /** True for an empty field (touch is optional) or a valid touch. */
    fun isBlankOrValid(input: String): Boolean = input.isBlank() || normalize(input) != null
}

object Carats {
    /** One carat is exactly 200 mg, so a hundredth of a carat is 2 mg. */
    const val MG_PER_CARAT = 200

    /** "7.50" or "7.5" -> 1500 mg. Null if not a plain number with at most two decimals. */
    fun toMg(input: String): Int? = Units.scaled(input, 2)?.let { (it * 2).toInt() }

    /** "7.5" -> "7.50". Null if invalid. */
    fun normalize(input: String): String? = toMg(input)?.let(::fromMg)

    /** 1500 mg -> "7.50". An odd milligram rounds half away from zero, as the API does. */
    fun fromMg(mg: Int): String {
        val hundredths = (mg + 1) / 2
        return "${hundredths / 100}.${(hundredths % 100).toString().padStart(2, '0')}"
    }

    fun isBlankOrValid(input: String): Boolean = input.isBlank() || toMg(input) != null
}
