package com.zevoralabs.otto.ui.lots

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.OttoRepository
import com.zevoralabs.otto.data.model.Lot
import com.zevoralabs.otto.data.model.Risk
import com.zevoralabs.otto.ui.components.ArtPiece
import com.zevoralabs.otto.ui.help.HelpButton
import com.zevoralabs.otto.ui.components.Avatar
import com.zevoralabs.otto.ui.components.Chips
import com.zevoralabs.otto.ui.components.EmptyState
import com.zevoralabs.otto.ui.components.ListRow
import com.zevoralabs.otto.ui.components.LoadState
import com.zevoralabs.otto.ui.components.LoadingBox
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.RiskStatus
import com.zevoralabs.otto.ui.components.ScreenPadding
import com.zevoralabs.otto.ui.components.ScreenTitle
import com.zevoralabs.otto.ui.components.TextAction
import com.zevoralabs.otto.ui.components.UpdatedNote
import com.zevoralabs.otto.ui.components.Weight
import com.zevoralabs.otto.ui.components.load
import com.zevoralabs.otto.ui.components.lotTitle
import com.zevoralabs.otto.ui.nav.LocalContainer
import com.zevoralabs.otto.ui.theme.OttoType
import kotlinx.coroutines.launch

enum class LotFilter { OPEN, AT_RISK, CLOSED }

class LotsViewModel(private val repo: OttoRepository) : ViewModel() {
    var filter by mutableStateOf(LotFilter.OPEN)
        private set
    var state by mutableStateOf<LoadState<List<Lot>>>(LoadState.Loading)
        private set
    var refreshing by mutableStateOf(false)
        private set

    init {
        refresh()
    }

    fun select(f: LotFilter) {
        filter = f
        refresh()
    }

    /** [pulled]: the person pulled to refresh, so the indicator shows. */
    fun refresh(pulled: Boolean = false) {
        viewModelScope.launch {
            refreshing = pulled
            val status = if (filter == LotFilter.CLOSED) "closed" else "open"
            val loaded = load { repo.lots(status) }
            // "At risk" is a view of open lots by the risk the API sent.
            state = if (filter == LotFilter.AT_RISK && loaded is LoadState.Ready) {
                loaded.copy(value = loaded.value.filter { it.risk != Risk.ON_TRACK })
            } else {
                loaded
            }
            refreshing = false
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LotsScreen(onLot: (String) -> Unit, onNewLot: () -> Unit) {
    val container = LocalContainer.current
    val vm: LotsViewModel = viewModel { LotsViewModel(container.repository) }
    LaunchedEffect(Unit) { if (vm.state !is LoadState.Loading) vm.refresh() }

    PullToRefreshBox(vm.refreshing, { vm.refresh(true) }, Modifier.fillMaxSize()) {
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 32.dp)) {
            item {
                ScreenTitle(
                    stringResource(R.string.lots_title),
                    action = {
                        TextAction(stringResource(R.string.lot_new), onNewLot)
                        HelpButton(R.string.help_lots)
                    },
                )
            }
            item {
                Chips(
                    options = listOf(
                        LotFilter.OPEN to stringResource(R.string.lots_open),
                        LotFilter.AT_RISK to stringResource(R.string.lots_at_risk),
                        LotFilter.CLOSED to stringResource(R.string.lots_closed),
                    ),
                    selected = vm.filter,
                    onSelect = vm::select,
                    modifier = Modifier.padding(horizontal = ScreenPadding),
                )
                Spacer(Modifier.height(16.dp))
            }
            item {
                Column(Modifier.padding(horizontal = ScreenPadding)) {
                    when (val s = vm.state) {
                        LoadState.Loading -> LoadingBox()
                        is LoadState.Failed -> OttoCard { EmptyState(s.message.asString(), actionLabel = stringResource(R.string.action_retry), onAction = { vm.refresh() }, art = ArtPiece.Bead) }
                        is LoadState.Ready -> {
                            OttoCard(padding = false, modifier = Modifier) {
                                Column(Modifier.padding(8.dp)) {
                                    if (s.value.isEmpty()) EmptyState(stringResource(R.string.lots_empty), actionLabel = stringResource(R.string.lot_new), onAction = onNewLot, art = ArtPiece.Pouches)
                                    s.value.forEach { lot -> LotRow(lot) { onLot(lot.id) } }
                                }
                            }
                            UpdatedNote(s)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun LotRow(lot: Lot, onClick: () -> Unit) {
    ListRow(
        title = lotTitle(lot.ref, lot.item),
        note = lot.karigar.name,
        leading = { Avatar(lot.karigar.name) },
        trailing = {
            Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Weight(lot.issued, style = OttoType.BodyStrong)
                RiskStatus(lot.risk, lot.dueDate, closed = lot.status == "closed")
            }
        },
        onClick = onClick,
    )
}

