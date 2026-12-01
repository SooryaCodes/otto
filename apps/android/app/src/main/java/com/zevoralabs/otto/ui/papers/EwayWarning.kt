package com.zevoralabs.otto.ui.papers

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.papers.EwayResult
import com.zevoralabs.otto.ui.components.CardHeading
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.PrimaryButton
import com.zevoralabs.otto.ui.components.ScreenPadding
import com.zevoralabs.otto.ui.components.SimulatedTag
import com.zevoralabs.otto.ui.components.StatusDot
import com.zevoralabs.otto.ui.components.TextAction
import com.zevoralabs.otto.ui.theme.InstrumentSerif
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoType

/**
 * Before a big issue or delivery is saved: Kerala needs an e-way bill when the gold moved is worth
 * ₹10 lakh or more with tax. The biggest thing is the value; the Part A data follows. The owner
 * decides: save anyway, or stop and nothing is saved.
 */
@Composable
fun EwayWarningStage(result: EwayResult, onSaveAnyway: () -> Unit, onCancel: () -> Unit) {
    Column(Modifier.fillMaxSize().background(OttoColors.Ground)) {
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).statusBarsPadding().padding(horizontal = ScreenPadding, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            StatusDot(OttoColors.Bad, stringResource(R.string.eway_needed))
            Text(result.totalText, style = OttoType.Figure.copy(fontFamily = InstrumentSerif))
            Text(stringResource(R.string.eway_total, result.weight), style = OttoType.Body)
            if (result.simulated) SimulatedTag()
            OttoCard {
                CardHeading(stringResource(R.string.eway_part_a))
                result.partA.fields.forEach { f ->
                    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.Top) {
                        Text("${f.code} ${f.label}", style = OttoType.Note, modifier = Modifier.weight(1f))
                        Text(
                            if (f.toFill) stringResource(R.string.eway_fill_in) else f.value,
                            style = OttoType.Body.copy(color = if (f.toFill) OttoColors.Watch else OttoColors.Ink),
                        )
                    }
                }
                Text(stringResource(R.string.eway_part_a_note), style = OttoType.Note, modifier = Modifier.padding(top = 8.dp))
            }
        }
        Column(
            Modifier.padding(horizontal = ScreenPadding, vertical = 12.dp).navigationBarsPadding(),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            PrimaryButton(stringResource(R.string.eway_save_anyway), onClick = onSaveAnyway)
            TextAction(stringResource(R.string.eway_do_not_save), onCancel)
        }
    }
}
