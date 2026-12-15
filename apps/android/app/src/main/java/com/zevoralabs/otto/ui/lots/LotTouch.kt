package com.zevoralabs.otto.ui.lots

import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.model.ItemType
import com.zevoralabs.otto.data.model.Lot
import com.zevoralabs.otto.ui.components.Disclosure
import com.zevoralabs.otto.ui.components.StatusDot
import com.zevoralabs.otto.ui.components.Weight
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoType

/** "Stone-set", "Kundan", "Enamel"; null for plain work so the header stays short. */
@Composable
fun itemTypeLabel(type: String?): String? = when (type) {
    ItemType.STONE_SET -> stringResource(R.string.item_type_stone_set)
    ItemType.KUNDAN -> stringResource(R.string.item_type_kundan)
    ItemType.ENAMEL -> stringResource(R.string.item_type_enamel)
    else -> null
}

/**
 * Inside the weights card: gross, stones and net gold for stone-set work, the fine metal given and
 * back (each weighing at its own touch), and the touch check. Every number is the API's.
 */
@Composable
fun LotTouchAndStones(lot: Lot) {
    lot.stones?.let { s ->
        Spacer(Modifier.height(16.dp))
        Line(stringResource(R.string.lot_gross_back), s.gross)
        Line(stringResource(R.string.stones_heading), s.stones)
        Line(stringResource(R.string.net_gold), s.net, strong = true)
    }
    lot.fine?.let { f ->
        Spacer(Modifier.height(16.dp))
        val silver = lot.metal == "silver"
        Line(stringResource(if (silver) R.string.lot_fine_given_silver else R.string.lot_fine_given), f.issued)
        Line(stringResource(R.string.lot_fine_back), f.returned)
        Line(stringResource(fineOutLabel(lot.status)), f.out, strong = true)
    }
    val check = lot.touchCheck
    if (check?.returned != null) {
        Spacer(Modifier.height(12.dp))
        Text(stringResource(R.string.touch_check_line, check.issued, check.returned, check.tolerance), style = OttoType.Note)
        val short = check.verdict == "below_tolerance"
        StatusDot(
            if (short) OttoColors.Bad else OttoColors.Good,
            stringResource(if (short) R.string.touch_short else R.string.touch_within),
            Modifier.padding(top = 4.dp),
        )
        // What to do next is three or four lines: behind "Details", as DESIGN.md asks for explanations.
        if (short) Disclosure(stringResource(R.string.details)) { Text(stringResource(R.string.touch_short_next), style = OttoType.Note) }
    }
}

/** The API's fine.out: still out while the lot is open, lost once it is closed (the web says the same). */
internal fun fineOutLabel(status: String): Int =
    if (status == "closed") R.string.lot_fine_lost else R.string.lot_fine_out

@Composable
private fun Line(label: String, weight: String, strong: Boolean = false) {
    Row(Modifier.fillMaxWidth().padding(vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = OttoType.Note, modifier = Modifier.weight(1f))
        Weight(weight, style = if (strong) OttoType.Heading else OttoType.BodyStrong)
    }
}
