package com.zevoralabs.otto.ui.components

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.model.Direction
import com.zevoralabs.otto.data.model.Kind
import com.zevoralabs.otto.data.model.Lot

/** "Lot 14 · gold chain"; a ref that is already a code ("L2") is shown as is: "L2 · Stone-set bangles". */
@Composable
fun lotTitle(ref: String, item: String): String =
    if (ref.all { it.isDigit() }) stringResource(R.string.lot_ref_item, ref, item) else "$ref · $item"

/** "Lot 14", or the ref itself when it is already a code. */
@Composable
fun lotName(ref: String): String = if (ref.all { it.isDigit() }) stringResource(R.string.lot_title, ref) else ref

fun lotLabelPlain(lot: Lot): String = "${lot.ref} · ${lot.item}"

/** "Given to Ravi", "Back from Ravi", "Scrap back from Ravi" ... */
@Composable
fun weighingTitle(direction: String, kind: String, party: String?): String {
    val who = party ?: ""
    return when (direction) {
        Direction.ISSUE -> stringResource(R.string.dir_issue_to, who)
        Direction.RETURN -> if (kind == Kind.SCRAP) stringResource(R.string.dir_return_scrap_from, who) else stringResource(R.string.dir_return_from, who)
        Direction.DELIVER -> stringResource(R.string.dir_deliver)
        Direction.METAL_IN -> stringResource(R.string.dir_metal_in)
        else -> direction
    }.trim()
}

@Composable
fun purityLabel(ppt: Int): String = when (ppt) {
    916 -> stringResource(R.string.purity_22k)
    750 -> stringResource(R.string.purity_18k)
    999 -> stringResource(R.string.purity_24k)
    925 -> stringResource(R.string.purity_sterling)
    else -> ppt.toString()
}

@Composable
fun metalLabel(metal: String): String = when (metal) {
    "silver" -> stringResource(R.string.metal_silver)
    else -> stringResource(R.string.metal_gold)
}

@Composable
fun languageLabel(code: String): String = when (code) {
    "ml" -> stringResource(R.string.lang_ml)
    "hi" -> stringResource(R.string.lang_hi)
    "bn" -> stringResource(R.string.lang_bn)
    "ta" -> stringResource(R.string.lang_ta)
    else -> stringResource(R.string.lang_en)
}

@Composable
fun kindLabel(kind: String): String = when (kind) {
    "reminder" -> stringResource(R.string.kind_reminder)
    "replan" -> stringResource(R.string.kind_replan)
    "settlement" -> stringResource(R.string.kind_settlement)
    "challan" -> stringResource(R.string.kind_challan)
    "labour_bill" -> stringResource(R.string.kind_labour_bill)
    "sale_bill" -> stringResource(R.string.kind_sale_bill)
    "payment_match" -> stringResource(R.string.kind_payment_match)
    "alert" -> stringResource(R.string.kind_alert)
    else -> kind
}
