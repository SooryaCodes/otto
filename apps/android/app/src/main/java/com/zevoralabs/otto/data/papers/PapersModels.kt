package com.zevoralabs.otto.data.papers

import kotlinx.serialization.Serializable

/** Body of POST /papers/eway/check: what is moving, from which lot, at what weight ("62.000"). */
@Serializable
data class EwayRequest(
    val purpose: String,
    val items: List<EwayItem>,
) {
    companion object {
        const val ISSUE = "issue"
        const val HALLMARKING = "hallmarking"
        const val DELIVERY = "delivery"
    }
}

/** One of the owner's own rates: paise per gram, and the purity it was saved for (999, 916, 925...). */
@Serializable
data class PaperRate(
    val paisePerGram: Long,
    val purityPpt: Int,
    /** The API's label for that purity ("24K 999"). Older servers leave it out. */
    val label: String? = null,
    val text: String = "",
)

@Serializable
data class PaperRates(val gold: PaperRate? = null, val silver: PaperRate? = null, val date: String? = null, val isToday: Boolean = false)

/** GET /workshop/papers: the owner's rate for the day and the PIN code. */
@Serializable
data class PaperSettings(val pinCode: String? = null, val rates: PaperRates = PaperRates())

@Serializable
data class EwayItem(val lotId: String, val weight: String)

@Serializable
data class PartAField(val code: String, val label: String, val value: String, val toFill: Boolean = false)

@Serializable
data class PartA(val fields: List<PartAField> = emptyList(), val notes: List<String> = emptyList())

/**
 * The API's answer: [level] is below, near, required, no_rate or not_kerala; [warn] says stop and ask
 * before saving. Sums are worked out by the API (@otto/domain); the app only shows them.
 */
@Serializable
data class EwayResult(
    val purpose: String,
    val level: String,
    val warn: Boolean,
    val message: String,
    val weight: String,
    val totalPaise: Long,
    val totalText: String,
    val thresholdPaise: Long,
    val partA: PartA = PartA(),
    val simulated: Boolean = false,
) {
    companion object {
        const val REQUIRED = "required"
        const val NEAR = "near"
        const val NO_RATE = "no_rate"
    }
}

/** One hallmarked piece, from the hallmarking centre's receipt. */
@Serializable
data class Huid(
    val id: String,
    val huid: String,
    val lotId: String,
    val metal: String = "gold",
    val purity: String = "",
    val article: String,
    val weight: String? = null,
    val centre: String? = null,
    val receiptUrl: String? = null,
    val status: String = "in_stock",
)

@Serializable
data class NewHuid(val huid: String, val article: String? = null, val weight: String? = null)

/** The `data` part of POST /lots/:id/huids. The receipt photo goes in the `photo` part. */
@Serializable
data class NewHuids(val centre: String? = null, val items: List<NewHuid>)
