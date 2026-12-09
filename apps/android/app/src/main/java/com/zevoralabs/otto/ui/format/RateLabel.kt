package com.zevoralabs.otto.ui.format

/**
 * How a rate's purity reads, from the purity it was saved for: gold 999 is "24K 999", 916 is
 * "22K 916", silver 925 is "925". Never a fixed 22K (the E2E audit found the web always said 22K).
 * The same marks as purityMark in @otto/domain.
 */
object RateLabel {
    private val karat = mapOf(999 to "24K", 958 to "23K", 916 to "22K", 833 to "20K", 750 to "18K", 585 to "14K")

    fun purity(metal: String, purityPpt: Int): String =
        if (metal == "silver") "$purityPpt" else karat[purityPpt]?.let { "$it $purityPpt" } ?: "$purityPpt"
}
