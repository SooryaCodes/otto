package com.zevoralabs.otto.ui.home

import com.zevoralabs.otto.data.model.BoardKarigar

/**
 * The Today bar: who holds the gold that is out, biggest first, so the darkest tone and the three
 * names under the bar are the people holding the most, not the first names in the alphabet.
 * Widths only: a picture of the API's figures. Nothing here is computed for display as a number.
 */
object GoldSplit {
    fun parts(karigars: List<BoardKarigar>): List<Pair<BoardKarigar, Long>> =
        karigars.map { it to milligrams(it.heldFine) }.filter { it.second > 0 }.sortedByDescending { it.second }

    /** "45.910" -> 45910, for bar widths only. */
    fun milligrams(text: String): Long {
        val clean = text.trim()
        if (!Regex("^\\d+(\\.\\d{1,3})?$").matches(clean)) return 0
        val whole = clean.substringBefore('.').toLong()
        val frac = clean.substringAfter('.', "").padEnd(3, '0').toLong()
        return whole * 1000 + frac
    }
}
