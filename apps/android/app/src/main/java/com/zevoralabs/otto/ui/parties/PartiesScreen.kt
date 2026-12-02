package com.zevoralabs.otto.ui.parties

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
import androidx.compose.runtime.saveable.rememberSaveable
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
import com.zevoralabs.otto.data.model.Party
import com.zevoralabs.otto.data.model.PartyType
import com.zevoralabs.otto.ui.components.ArtPiece
import com.zevoralabs.otto.ui.components.Avatar
import com.zevoralabs.otto.ui.components.Chips
import com.zevoralabs.otto.ui.components.EmptyState
import com.zevoralabs.otto.ui.components.ListRow
import com.zevoralabs.otto.ui.components.LoadState
import com.zevoralabs.otto.ui.components.LoadingBox
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.ScreenPadding
import com.zevoralabs.otto.ui.components.ScreenTitle
import com.zevoralabs.otto.ui.components.TextAction
import com.zevoralabs.otto.ui.components.UpdatedNote
import com.zevoralabs.otto.ui.components.Weight
import com.zevoralabs.otto.ui.components.languageLabel
import com.zevoralabs.otto.ui.components.load
import com.zevoralabs.otto.ui.help.HelpButton
import com.zevoralabs.otto.ui.nav.LocalContainer
import com.zevoralabs.otto.ui.theme.OttoType
import kotlinx.coroutines.launch

class PartiesViewModel(private val repo: OttoRepository) : ViewModel() {
    var state by mutableStateOf<LoadState<List<Party>>>(LoadState.Loading)
        private set
    var refreshing by mutableStateOf(false)
        private set

    init {
        refresh()
    }

    /** [pulled]: the person pulled to refresh, so the indicator shows. */
    fun refresh(pulled: Boolean = false) {
        viewModelScope.launch {
            refreshing = pulled
            state = load { repo.parties() }
            refreshing = false
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PartiesScreen(onAdd: () -> Unit, onPerson: (String) -> Unit = {}) {
    val container = LocalContainer.current
    val vm: PartiesViewModel = viewModel { PartiesViewModel(container.repository) }
    var type by rememberSaveable { mutableStateOf(PartyType.KARIGAR) }
    LaunchedEffect(Unit) { if (vm.state !is LoadState.Loading) vm.refresh() }

    PullToRefreshBox(vm.refreshing, { vm.refresh(true) }, Modifier.fillMaxSize()) {
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 32.dp)) {
            item {
                ScreenTitle(
                    stringResource(R.string.parties_title),
                    action = {
                        TextAction(stringResource(R.string.party_add), onAdd)
                        HelpButton(R.string.help_people)
                    },
                )
            }
            item {
                Chips(
                    options = listOf(
                        PartyType.KARIGAR to stringResource(R.string.party_type_karigar),
                        PartyType.SHOP to stringResource(R.string.party_type_shop),
                        PartyType.SPECIALIST to stringResource(R.string.party_type_specialist),
                    ),
                    selected = type,
                    onSelect = { type = it },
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
                            val shown = s.value.filter { it.type == type }
                            OttoCard(padding = false) {
                                Column(Modifier.padding(8.dp)) {
                                    if (shown.isEmpty()) EmptyState(stringResource(R.string.parties_empty), actionLabel = stringResource(R.string.party_add), onAction = onAdd, art = ArtPiece.Stools)
                                    shown.forEach { party ->
                                        val language = languageLabel(party.language)
                                        ListRow(
                                            title = party.name,
                                            note = if (party.under18) stringResource(R.string.party_under18_lang, language) else language,
                                            leading = { Avatar(party.name) },
                                            trailing = {
                                                if (party.under18) {
                                                    // An under-18 person's guardian decides first, so their status sits under what they hold.
                                                    Column(horizontalAlignment = Alignment.End) {
                                                        Weight(party.balance?.heldFine, style = OttoType.BodyStrong)
                                                        Spacer(Modifier.height(4.dp))
                                                        GuardianStatusDot(party.guardian?.status)
                                                    }
                                                } else {
                                                    Weight(party.balance?.heldFine, style = OttoType.BodyStrong)
                                                }
                                            },
                                            onClick = { onPerson(party.id) },
                                        )
                                    }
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
