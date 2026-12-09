package com.zevoralabs.otto.ui.disputes

import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.OttoRepository
import com.zevoralabs.otto.data.model.Dispute
import com.zevoralabs.otto.ui.components.ArtPiece
import com.zevoralabs.otto.ui.components.CardHeading
import com.zevoralabs.otto.ui.components.EmptyState
import com.zevoralabs.otto.ui.components.LoadState
import com.zevoralabs.otto.ui.components.LoadingBox
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.ScreenPadding
import com.zevoralabs.otto.ui.components.ScreenTitle
import com.zevoralabs.otto.ui.components.UpdatedNote
import com.zevoralabs.otto.ui.components.load
import com.zevoralabs.otto.ui.nav.LocalContainer
import kotlinx.coroutines.launch

class DisputesViewModel(private val repo: OttoRepository) : ViewModel() {
    var state by mutableStateOf<LoadState<List<Dispute>>>(LoadState.Loading)
        private set
    var refreshing by mutableStateOf(false)
        private set

    fun refresh(pulled: Boolean = false) {
        viewModelScope.launch {
            refreshing = pulled
            state = load { repo.disputes() }
            refreshing = false
        }
    }
}

/** Every dispute: the open ones first, each at its step, then the closed ones with what became of the agreed weight. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DisputesScreen(onBack: () -> Unit, onDispute: (String) -> Unit) {
    val container = LocalContainer.current
    val vm: DisputesViewModel = viewModel { DisputesViewModel(container.repository) }
    // Back from a dispute: show where it stands now.
    LaunchedEffect(Unit) { vm.refresh() }

    PullToRefreshBox(vm.refreshing, { vm.refresh(true) }, Modifier.fillMaxSize()) {
        LazyColumn(
            Modifier.fillMaxSize(),
            contentPadding = PaddingValues(bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            val all = (vm.state as? LoadState.Ready)?.value
            val open = all.orEmpty().filter { it.open }
            val closed = all.orEmpty().filterNot { it.open }
            item {
                ScreenTitle(
                    stringResource(R.string.disputes_title),
                    note = open.size.takeIf { it > 0 }?.let { stringResource(R.string.disputes_open_count, it.toString()) },
                    onBack = onBack,
                )
            }
            when (val s = vm.state) {
                LoadState.Loading -> item { LoadingBox() }
                is LoadState.Failed -> item {
                    OttoCard(Modifier.padding(horizontal = ScreenPadding)) {
                        EmptyState(s.message.asString(), actionLabel = stringResource(R.string.action_retry), onAction = { vm.refresh() }, art = ArtPiece.Bead)
                    }
                }
                is LoadState.Ready -> {
                    if (s.value.isEmpty()) {
                        item { OttoCard(Modifier.padding(horizontal = ScreenPadding)) { EmptyState(stringResource(R.string.disputes_empty), art = ArtPiece.Chai) } }
                    }
                    if (open.isNotEmpty()) {
                        item {
                            OttoCard(Modifier.padding(horizontal = ScreenPadding)) {
                                CardHeading(stringResource(R.string.disputes_open))
                                Spacer(Modifier.height(4.dp))
                                open.forEach { d -> DisputeRow(d, onClick = { onDispute(d.id) }) }
                            }
                        }
                    }
                    if (closed.isNotEmpty()) {
                        item {
                            OttoCard(Modifier.padding(horizontal = ScreenPadding)) {
                                CardHeading(stringResource(R.string.disputes_closed))
                                Spacer(Modifier.height(4.dp))
                                closed.forEach { d -> DisputeRow(d, onClick = { onDispute(d.id) }) }
                            }
                        }
                    }
                    item { UpdatedNote(s) }
                }
            }
        }
    }
}
