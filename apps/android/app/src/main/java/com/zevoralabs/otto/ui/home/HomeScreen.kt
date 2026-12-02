package com.zevoralabs.otto.ui.home

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.OttoRepository
import com.zevoralabs.otto.data.RecentItem
import com.zevoralabs.otto.data.RecentWeighings
import com.zevoralabs.otto.data.model.AgentAction
import com.zevoralabs.otto.data.model.Board
import com.zevoralabs.otto.data.model.BoardKarigar
import com.zevoralabs.otto.data.model.Lot
import com.zevoralabs.otto.data.model.Risk
import com.zevoralabs.otto.data.model.Weighing
import com.zevoralabs.otto.ui.components.ArtPiece
import com.zevoralabs.otto.ui.help.HelpButton
import com.zevoralabs.otto.ui.components.Avatar
import com.zevoralabs.otto.ui.components.CardHeading
import com.zevoralabs.otto.ui.components.EmptyState
import com.zevoralabs.otto.ui.components.IconDisc
import com.zevoralabs.otto.ui.components.ListRow
import com.zevoralabs.otto.ui.components.LoadState
import com.zevoralabs.otto.ui.components.LoadingBox
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.PrimaryButton
import com.zevoralabs.otto.ui.components.RiskStatus
import com.zevoralabs.otto.ui.components.RoundIconButton
import com.zevoralabs.otto.ui.components.ScreenPadding
import com.zevoralabs.otto.ui.components.SectionGap
import com.zevoralabs.otto.ui.components.StatusDot
import com.zevoralabs.otto.ui.components.UpdatedNote
import com.zevoralabs.otto.ui.components.Weight
import com.zevoralabs.otto.ui.components.WeighingStatus
import com.zevoralabs.otto.ui.components.WeighingRow
import com.zevoralabs.otto.ui.components.FigureWeight
import com.zevoralabs.otto.ui.components.kindLabel
import com.zevoralabs.otto.ui.components.load
import com.zevoralabs.otto.ui.components.lotTitle
import com.zevoralabs.otto.ui.components.weighingTitle
import com.zevoralabs.otto.ui.format.Dates
import com.zevoralabs.otto.ui.nav.LocalContainer
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoType
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch

data class HomeData(val board: Board, val atRisk: List<Lot>, val drafts: List<AgentAction>)

class HomeViewModel(private val repo: OttoRepository) : ViewModel() {
    var state by mutableStateOf<LoadState<HomeData>>(LoadState.Loading)
        private set
    var refreshing by mutableStateOf(false)
        private set

    /** The API's recent weighings (every phone), last good copy. */
    private val serverRecent = MutableStateFlow<List<Weighing>>(emptyList())

    /** The API's list, with weighings still waiting on this phone on top. */
    val recent: Flow<List<RecentItem>> =
        combine(serverRecent, repo.localWeighings) { server, local -> RecentWeighings.merge(server, local) }
    val waiting = repo.waitingCount
    val needsYou: StateFlow<Int> = repo.needsYouCount

    init {
        refresh()
        // When the queue sends something (or takes a new one), the API's list has changed.
        viewModelScope.launch { repo.waitingCount.distinctUntilChanged().drop(1).collect { loadRecent() } }
    }

    private suspend fun loadRecent() {
        runCatching { repo.recentWeighings() }
            .onSuccess { serverRecent.value = it.value }
            .onFailure { android.util.Log.i("OttoHome", "Recent weighings not loaded: ${it.message}") }
    }

    /** [pulled]: the person pulled to refresh, so the indicator shows. */
    fun refresh(pulled: Boolean = false) {
        viewModelScope.launch {
            refreshing = pulled
            val actions = async { runCatching { repo.pendingActions().value }.getOrDefault(emptyList()) }
            // The workshop's name on Today comes from the API (kept in settings for offline).
            val workshop = async { runCatching { repo.workshop() } }
            val recent = async { loadRecent() }
            val board = load { repo.board() }
            workshop.await()
            recent.await()
            state = when (board) {
                is LoadState.Ready -> {
                    val lots = board.value.lots.ifEmpty { runCatching { repo.lots("open").value }.getOrDefault(emptyList()) }
                    LoadState.Ready(
                        HomeData(
                            board = board.value,
                            // Late first, then watch: display order only, the risk itself is the API's.
                            atRisk = lots.filter { it.risk != Risk.ON_TRACK }.sortedBy { if (it.risk == Risk.LATE) 0 else 1 },
                            drafts = actions.await(),
                        ),
                        board.updatedAtMillis,
                        board.fromCache,
                    )
                }
                is LoadState.Failed -> board
                LoadState.Loading -> LoadState.Loading
            }
            refreshing = false
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(onWeigh: () -> Unit, onLot: (String) -> Unit, onNeedsYou: () -> Unit, onSettings: () -> Unit, onPerson: (String) -> Unit = {}) {
    val container = LocalContainer.current
    val vm: HomeViewModel = viewModel { HomeViewModel(container.repository) }
    val settings by container.settings.settings.collectAsStateWithLifecycle()
    val online by container.connectivity.online.collectAsStateWithLifecycle()
    val waiting by vm.waiting.collectAsStateWithLifecycle(0)
    val recent by vm.recent.collectAsStateWithLifecycle(emptyList())
    val needsYouLive by vm.needsYou.collectAsStateWithLifecycle()

    // Back from Weigh or Needs you: show fresh numbers.
    LaunchedEffect(Unit) { if (vm.state !is LoadState.Loading) vm.refresh() }

    PullToRefreshBox(isRefreshing = vm.refreshing, onRefresh = { vm.refresh(true) }, modifier = Modifier.fillMaxSize()) {
        LazyColumn(
            Modifier.fillMaxSize(),
            contentPadding = PaddingValues(horizontal = ScreenPadding, vertical = 0.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            item {
                Row(Modifier.fillMaxWidth().statusBarsPadding().padding(top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(
                            settings.workshopName.ifBlank { stringResource(R.string.app_name) },
                            style = OttoType.Title,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Spacer(Modifier.height(4.dp))
                        SyncStatus(online = online, waiting = waiting, sample = settings.useFake)
                    }
                    HelpButton(R.string.help_home)
                    Spacer(Modifier.width(8.dp))
                    RoundIconButton(R.drawable.ic_settings, stringResource(R.string.settings_title), onSettings)
                }
            }

            val data = (vm.state as? LoadState.Ready)?.value
            item { GoldOutCard(data?.board) }
            item { PrimaryButton(stringResource(R.string.home_weigh), onClick = onWeigh, icon = R.drawable.ic_camera) }

            when (val s = vm.state) {
                LoadState.Loading -> item { LoadingBox() }
                is LoadState.Failed -> item { OttoCard { EmptyState(s.message.asString(), actionLabel = stringResource(R.string.action_retry), onAction = { vm.refresh() }, art = ArtPiece.Bead) } }
                is LoadState.Ready -> {
                    item { NeedsYouCard(s.value.drafts, needsYouLive, onNeedsYou) }
                    if (s.value.atRisk.isNotEmpty()) item { AtRiskCard(s.value.atRisk, onLot) }
                    item { RecentCard(recent, onLot) }
                    if (s.value.board.karigars.isNotEmpty()) item { KarigarsCard(s.value.board.karigars, onPerson) }
                    item { UpdatedNote(s) }
                }
            }
            item { Spacer(Modifier.height(SectionGap)) }
        }
    }
}

@Composable
private fun SyncStatus(online: Boolean, waiting: Int, sample: Boolean) {
    // Wraps: in Tamil the two statuses do not fit beside the round buttons, and "Sample data" was cut to "மா தி...".
    FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        when {
            !online && waiting > 0 -> StatusDot(OttoColors.Watch, stringResource(R.string.sync_offline_waiting, waiting.toString()))
            !online -> StatusDot(OttoColors.Ink3, stringResource(R.string.sync_offline))
            waiting > 0 -> StatusDot(OttoColors.Watch, stringResource(R.string.sync_waiting, waiting.toString()))
            else -> StatusDot(OttoColors.Good, stringResource(R.string.sync_all_sent))
        }
        if (sample) StatusDot(OttoColors.Ink3, stringResource(R.string.sample_data))
    }
}

/** The screen's question: how much of our gold is out? A bar split by karigar in gold tones. */
@Composable
private fun GoldOutCard(board: Board?) {
    OttoCard {
        Text(stringResource(R.string.home_gold_out), style = OttoType.Note)
        Spacer(Modifier.height(4.dp))
        if (board == null) Text("…", style = OttoType.Figure, color = OttoColors.Ink3) else FigureWeight(board.totals.heldFine)
        // Silver is its own account: shown apart, never added into the gold figure.
        board?.totals?.heldFineSilver?.let { silver ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(stringResource(R.string.home_silver_out), style = OttoType.Note)
                Spacer(Modifier.width(8.dp))
                Weight(silver, style = OttoType.BodyStrong)
            }
        }
        val parts = board?.karigars.orEmpty().map { it to milligrams(it.heldFine) }.filter { it.second > 0 }
        val total = parts.sumOf { it.second }
        if (total > 0) {
            Spacer(Modifier.height(16.dp))
            // Bar widths only: a picture of the API's figures, nothing is stored or shown from it.
            Row(Modifier.fillMaxWidth().height(10.dp).clip(CircleShape), horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                parts.forEachIndexed { i, (_, mg) ->
                    Box(Modifier.weight(mg.toFloat() / total).height(10.dp).background(goldTone(i, parts.size)))
                }
            }
            Spacer(Modifier.height(10.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                parts.take(3).forEachIndexed { i, (k, _) ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(8.dp).clip(CircleShape).background(goldTone(i, parts.size)))
                        Spacer(Modifier.width(6.dp))
                        Text(k.party.name, style = OttoType.Note.copy(color = OttoColors.Ink), maxLines = 1)
                    }
                }
            }
        }
        if (board != null) {
            Spacer(Modifier.height(12.dp))
            Text(
                stringResource(R.string.home_counts, board.totals.openLots.toString(), board.totals.atRisk.toString()),
                style = OttoType.Note,
            )
        }
    }
}

private fun goldTone(i: Int, n: Int) = lerp(OttoColors.Gold, OttoColors.GoldWash, if (n <= 1) 0f else i * 0.7f / (n - 1))

/** "45.910" -> 45910, for bar widths only. */
private fun milligrams(text: String): Long {
    val clean = text.trim()
    if (!Regex("^\\d+(\\.\\d{1,3})?$").matches(clean)) return 0
    val whole = clean.substringBefore('.').toLong()
    val frac = clean.substringAfter('.', "").padEnd(3, '0').toLong()
    return whole * 1000 + frac
}

@Composable
private fun NeedsYouCard(drafts: List<AgentAction>, count: Int, onOpen: () -> Unit) {
    OttoCard {
        CardHeading(stringResource(R.string.home_needs_you), if (count > 0) stringResource(R.string.see_all) else null, onOpen)
        if (drafts.isEmpty()) {
            EmptyState(stringResource(R.string.home_needs_you_none))
        }
        drafts.take(3).forEach { d ->
            ListRow(
                title = Dates.inText(d.title),
                note = kindLabel(d.kind) + " · " + Dates.dayTime(d.createdAt),
                leading = { IconDisc(R.drawable.ic_ledger) },
                trailing = { androidx.compose.material3.Icon(androidx.compose.ui.res.painterResource(R.drawable.ic_chevron), null, tint = OttoColors.Ink3) },
                onClick = onOpen,
            )
        }
    }
}

@Composable
private fun AtRiskCard(lots: List<Lot>, onLot: (String) -> Unit) {
    OttoCard {
        CardHeading(stringResource(R.string.home_lots_at_risk))
        Spacer(Modifier.height(4.dp))
        lots.forEach { lot ->
            ListRow(
                title = lotTitle(lot.ref, lot.item),
                note = lot.karigar.name,
                leading = { Avatar(lot.karigar.name) },
                trailing = { RiskStatus(lot.risk, lot.dueDate) },
                onClick = { onLot(lot.id) },
            )
        }
    }
}

@Composable
private fun RecentCard(recent: List<RecentItem>, onLot: (String) -> Unit) {
    OttoCard {
        CardHeading(stringResource(R.string.home_recent))
        if (recent.isEmpty()) EmptyState(stringResource(R.string.home_recent_empty), art = ArtPiece.ScaleRest)
        recent.take(5).forEach { w ->
            val time = w.createdAtMillis?.let(Dates::updated) ?: Dates.dayTime(w.createdAt)
            WeighingRow(
                weight = w.weight,
                note = weighingTitle(w.direction, w.kind, w.partyName) + " · " + time,
                photoUrl = w.photoUrl,
                localPath = w.localPhotoPath,
                onClick = if (w.lotId.isNotBlank()) ({ onLot(w.lotId) }) else null,
            ) { WeighingStatus(w.status, w.queueState) }
        }
    }
}

@Composable
private fun KarigarsCard(karigars: List<BoardKarigar>, onPerson: (String) -> Unit) {
    OttoCard {
        CardHeading(stringResource(R.string.party_type_karigar))
        Spacer(Modifier.height(4.dp))
        karigars.forEach { k ->
            ListRow(
                title = k.party.name,
                note = stringResource(R.string.open_lots_count, k.openLots.toString()),
                leading = { Avatar(k.party.name) },
                trailing = { Weight(k.heldFine, style = OttoType.BodyStrong) },
                // A row that looks like a row opens his account, like it does on People.
                onClick = { onPerson(k.party.id) },
            )
        }
    }
}
