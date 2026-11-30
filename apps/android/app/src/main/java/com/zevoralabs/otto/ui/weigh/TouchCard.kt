package com.zevoralabs.otto.ui.weigh

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.model.Weighing
import com.zevoralabs.otto.ui.components.CardHeading
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.OttoField
import com.zevoralabs.otto.ui.components.SecondaryButton
import com.zevoralabs.otto.ui.components.StatusDot
import com.zevoralabs.otto.ui.components.Weight
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoType

/**
 * Before the scale photo: the touch from the testing slip and a photo of the slip, both optional,
 * and for stone-set, kundan or enamel work the stones (count and carats).
 */
@Composable
fun TouchCard(vm: WeighViewModel) {
    val lot = vm.selectedLot ?: return
    OttoCard {
        CardHeading(stringResource(R.string.touch_heading))
        lot.touch?.let { Text(stringResource(R.string.touch_lot_note, it), style = OttoType.Note) }
        Spacer(Modifier.height(10.dp))
        OttoField(
            value = vm.touchText,
            onValueChange = { vm.touchText = it },
            label = stringResource(R.string.touch_field),
            keyboardType = KeyboardType.Decimal,
            placeholder = lot.touch ?: "91.70",
            error = when {
                vm.touchInvalid -> stringResource(R.string.touch_invalid)
                vm.slipWithoutTouch -> stringResource(R.string.touch_slip_needs_touch)
                else -> null
            },
        )
        Spacer(Modifier.height(10.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            SecondaryButton(
                if (vm.slipPath == null) stringResource(R.string.touch_slip_add) else stringResource(R.string.touch_slip_retake),
                vm::openSlipCamera,
                Modifier.weight(1f),
                icon = R.drawable.ic_camera,
            )
            if (vm.slipPath != null) {
                Spacer(Modifier.width(12.dp))
                StatusDot(OttoColors.Good, stringResource(R.string.touch_slip_added))
            }
        }
        if (vm.asksStones) {
            Spacer(Modifier.height(16.dp))
            CardHeading(stringResource(R.string.stones_heading))
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                OttoField(
                    value = vm.stoneCountText,
                    onValueChange = { vm.stoneCountText = it },
                    label = stringResource(R.string.stones_count),
                    keyboardType = KeyboardType.Number,
                    modifier = Modifier.weight(1f),
                    error = if (vm.countInvalid) stringResource(R.string.stones_count_invalid) else null,
                )
                OttoField(
                    value = vm.stoneCaratsText,
                    onValueChange = { vm.stoneCaratsText = it },
                    label = stringResource(R.string.stones_carats),
                    keyboardType = KeyboardType.Decimal,
                    placeholder = "7.50",
                    modifier = Modifier.weight(1f),
                    error = if (vm.caratsInvalid) stringResource(R.string.stones_carats_invalid) else null,
                )
            }
            Spacer(Modifier.height(4.dp))
            Text(
                stringResource(if (vm.step == WeighStep.GIVE) R.string.stones_note_give else R.string.stones_note_back),
                style = OttoType.Note,
            )
        }
    }
}

/** After a weighing: its touch (and whether it was tested), the stones, and the net gold the API worked out. */
@Composable
fun TouchAndStones(w: Weighing) {
    val touch = w.touch?.takeIf { it.measured }
    val stones = w.stones
    if (touch == null && stones == null) return
    OttoCard {
        touch?.let {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(stringResource(R.string.touch_label), style = OttoType.Note, modifier = Modifier.weight(1f))
                Text(it.value, style = OttoType.Heading)
            }
        }
        stones?.let { s ->
            Spacer(Modifier.height(8.dp))
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(stringResource(R.string.stones_heading), style = OttoType.Note, modifier = Modifier.weight(1f))
                Text(
                    (s.count?.let { stringResource(R.string.stones_count_value, it) + ", " } ?: "") + stringResource(R.string.carats_value, s.carats),
                    style = OttoType.BodyStrong,
                )
            }
            val net = w.net
            if (net != null && w.direction == "return" && w.kind == "piece") {
                Spacer(Modifier.height(8.dp))
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(stringResource(R.string.net_gold), style = OttoType.Note, modifier = Modifier.weight(1f))
                    Weight(net, style = OttoType.Heading)
                }
            }
        }
    }
}
