package com.zevoralabs.otto.ui.disputes

import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.clickable
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.OttoRepository
import com.zevoralabs.otto.data.model.Dispute
import com.zevoralabs.otto.data.model.DisputeKind
import com.zevoralabs.otto.data.model.DisputeStage
import com.zevoralabs.otto.data.model.WeighingStatus
import com.zevoralabs.otto.ui.components.Avatar
import com.zevoralabs.otto.ui.components.CardHeading
import com.zevoralabs.otto.ui.components.LoadState
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.StatusDot
import com.zevoralabs.otto.ui.components.Weight
import com.zevoralabs.otto.ui.components.load
import com.zevoralabs.otto.ui.components.lotTitle
import com.zevoralabs.otto.ui.nav.LocalContainer
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoShapes
import com.zevoralabs.otto.ui.theme.OttoType
import kotlinx.coroutines.launch

/** The step a dispute is at, in plain words. The first step reads differently for a weight and a touch. */
@Composable
fun stageWord(stage: String, kind: String, centre: String? = null): String = when (stage) {
    DisputeStage.SCALE_GAP -> stringResource(if (kind == DisputeKind.TOUCH) R.string.dispute_stage_scale_gap_touch else R.string.dispute_stage_scale_gap_weight)
    DisputeStage.THIRD_SCALE -> stringResource(R.string.dispute_stage_third_scale)
    DisputeStage.ASSAY -> centre?.let { stringResource(R.string.dispute_stage_assay_at, it) } ?: stringResource(R.string.dispute_stage_assay)
    DisputeStage.NEUTRAL_PERSON -> stringResource(R.string.dispute_stage_neutral_person)
    DisputeStage.CLOSED -> stringResource(R.string.dispute_stage_closed)
    else -> stage.replace('_', ' ')
}

/** The agreed weighing's state as a dot and a word: waiting for his OK, locked, or Problem again. */
@Composable
fun AgreedStatus(status: String, modifier: Modifier = Modifier) = when (status) {
    WeighingStatus.LOCKED -> StatusDot(OttoColors.Good, stringResource(R.string.dispute_agreed_locked), modifier)
    WeighingStatus.DISPUTED -> StatusDot(OttoColors.Bad, stringResource(R.string.dispute_agreed_disputed), modifier)
    else -> StatusDot(OttoColors.Watch, stringResource(R.string.dispute_agreed_waiting), modifier)
}

/** Where a dispute stands, for a list: its open step, or once closed, what became of the agreed weight. */
@Composable
fun DisputeState(d: Dispute, modifier: Modifier = Modifier) {
    val agreed = d.correction
    when {
        d.open -> StatusDot(OttoColors.Bad, stageWord(d.stage, d.kind), modifier)
        agreed != null -> AgreedStatus(agreed.status, modifier)
        else -> StatusDot(OttoColors.Ink3, stringResource(R.string.dispute_stage_closed), modifier)
    }
}

/** One dispute in a list: the person, the weight as read with where it stands, and the lot. */
@Composable
fun DisputeRow(d: Dispute, onClick: () -> Unit, showPerson: Boolean = true) {
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 64.dp)
            .clip(OttoShapes.Row)
            .clickable(onClick = onClick)
            .padding(horizontal = 8.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (showPerson) {
            Avatar(d.party.name)
            Spacer(Modifier.width(14.dp))
        }
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (d.kind == DisputeKind.TOUCH && d.weighing.touch != null) {
                    Text(stringResource(R.string.touch_value, d.weighing.touch), style = OttoType.Heading, modifier = Modifier.weight(1f))
                } else {
                    Weight(d.weighing.weight, Modifier.weight(1f))
                }
                Spacer(Modifier.width(12.dp))
                DisputeState(d)
            }
            val lot = lotTitle(d.lot.ref, d.lot.item)
            Text(
                if (showPerson) stringResource(R.string.dispute_row_note, d.party.name, lot) else lot,
                style = OttoType.Note,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

/** Loads one slice of disputes for a card: the open ones for Needs you, or one lot's. */
class DisputeSliceViewModel(private val repo: OttoRepository, private val status: String?, private val lotId: String?) : ViewModel() {
    var state by mutableStateOf<LoadState<List<Dispute>>>(LoadState.Loading)
        private set

    fun refresh() {
        viewModelScope.launch { state = load { repo.disputes(status, lotId) } }
    }
}

/**
 * Needs you: every open dispute, each opening on its own screen. Hidden when nothing is open, and quietly
 * when the list cannot load (the drafts above still show).
 */
@Composable
fun OpenDisputesCard(onDispute: (String) -> Unit, onAll: () -> Unit, modifier: Modifier = Modifier, refreshKey: Int = 0) {
    val container = LocalContainer.current
    val vm: DisputeSliceViewModel = viewModel(key = "disputes-open") { DisputeSliceViewModel(container.repository, "open", null) }
    LaunchedEffect(refreshKey) { vm.refresh() }
    val open = (vm.state as? LoadState.Ready)?.value.orEmpty()
    if (open.isEmpty()) return
    OttoCard(modifier) {
        CardHeading(stringResource(R.string.disputes_needs_you), stringResource(R.string.see_all), onAll)
        Text(stringResource(R.string.disputes_needs_you_hint), style = OttoType.Note)
        Spacer(Modifier.height(4.dp))
        open.forEach { d -> DisputeRow(d, onClick = { onDispute(d.id) }) }
    }
}

/** A lot's disputes, open and closed. Hidden when it has none. */
@Composable
fun LotDisputesCard(lotId: String, onDispute: (String) -> Unit, modifier: Modifier = Modifier) {
    val container = LocalContainer.current
    val vm: DisputeSliceViewModel = viewModel(key = "disputes-lot-$lotId") { DisputeSliceViewModel(container.repository, null, lotId) }
    LaunchedEffect(Unit) { vm.refresh() }
    val mine = (vm.state as? LoadState.Ready)?.value.orEmpty()
    if (mine.isEmpty()) return
    OttoCard(modifier) {
        CardHeading(stringResource(R.string.disputes_on_lot))
        Spacer(Modifier.height(4.dp))
        mine.sortedByDescending { it.open }.forEach { d -> DisputeRow(d, onClick = { onDispute(d.id) }, showPerson = false) }
    }
}
