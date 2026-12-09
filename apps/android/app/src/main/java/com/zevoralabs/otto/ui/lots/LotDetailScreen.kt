package com.zevoralabs.otto.ui.lots

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.api.ApiException
import com.zevoralabs.otto.data.OttoRepository
import com.zevoralabs.otto.data.model.ChainedEvent
import com.zevoralabs.otto.data.model.Lot
import com.zevoralabs.otto.data.model.LotEvents
import com.zevoralabs.otto.data.model.Plan
import com.zevoralabs.otto.ui.components.CardHeading
import com.zevoralabs.otto.ui.components.Disclosure
import com.zevoralabs.otto.ui.components.EmptyState
import com.zevoralabs.otto.ui.components.ArtWidth
import com.zevoralabs.otto.ui.components.ArtPiece
import com.zevoralabs.otto.ui.components.IconDisc
import com.zevoralabs.otto.ui.components.LoadState
import com.zevoralabs.otto.ui.components.LoadingBox
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.PrimaryButton
import com.zevoralabs.otto.ui.components.RiskStatus
import com.zevoralabs.otto.ui.components.ScreenPadding
import com.zevoralabs.otto.ui.components.ScreenTitle
import com.zevoralabs.otto.ui.components.StatusDot
import com.zevoralabs.otto.ui.components.TextAction
import com.zevoralabs.otto.ui.components.UiText
import com.zevoralabs.otto.ui.components.UpdatedNote
import com.zevoralabs.otto.ui.components.Weight
import com.zevoralabs.otto.ui.components.WeighingRow
import com.zevoralabs.otto.ui.components.WeighingStatus
import com.zevoralabs.otto.ui.components.load
import com.zevoralabs.otto.ui.components.lotName
import com.zevoralabs.otto.ui.components.metalLabel
import com.zevoralabs.otto.ui.components.purityLabel
import com.zevoralabs.otto.ui.components.weighingTitle
import com.zevoralabs.otto.ui.format.Dates
import com.zevoralabs.otto.ui.format.WeightText
import com.zevoralabs.otto.ui.nav.LocalContainer
import com.zevoralabs.otto.ui.papers.LotHuidsCard
import com.zevoralabs.otto.ui.disputes.LotDisputesCard
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoType
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

class LotDetailViewModel(private val repo: OttoRepository, private val lotId: String) : ViewModel() {
    var lot by mutableStateOf<LoadState<Lot>>(LoadState.Loading)
        private set
    var events by mutableStateOf<LoadState<LotEvents>>(LoadState.Loading)
        private set
    var closing by mutableStateOf(false)
        private set
    var error by mutableStateOf<UiText?>(null)
        private set

    init {
        refresh()
    }

    fun refresh() {
        viewModelScope.launch { lot = load { repo.lot(lotId) } }
        viewModelScope.launch { events = load { repo.lotEvents(lotId) } }
    }

    fun close() {
        viewModelScope.launch {
            closing = true
            error = null
            try {
                repo.closeLot(lotId)
                refresh()
            } catch (e: Exception) {
                // A lot cannot close over a weighing still waiting for his OK or an open dispute.
                error = if (e is ApiException && e.code == "WEIGHINGS_WAITING") UiText.Res(R.string.lot_close_waiting) else UiText.of(e)
            } finally {
                closing = false
            }
        }
    }
}

@Composable
fun LotDetailScreen(lotId: String, onBack: () -> Unit, onWeigh: () -> Unit, onAddHuid: () -> Unit = {}, onDispute: (String) -> Unit = {}) {
    val container = LocalContainer.current
    val vm: LotDetailViewModel = viewModel(key = "lot-$lotId") { LotDetailViewModel(container.repository, lotId) }
    var askClose by remember { mutableStateOf(false) }

    // Back from Weigh or the HUID form: show the new step, not the lot as it was before.
    LaunchedEffect(Unit) { if (vm.lot !is LoadState.Loading) vm.refresh() }

    Column(Modifier.fillMaxSize().background(OttoColors.Ground)) {
        when (val s = vm.lot) {
            LoadState.Loading -> {
                ScreenTitle("", onBack = onBack)
                LoadingBox()
            }
            is LoadState.Failed -> {
                ScreenTitle("", onBack = onBack)
                EmptyState(s.message.asString(), actionLabel = stringResource(R.string.action_retry), onAction = vm::refresh, art = ArtPiece.Bead, artWidth = ArtWidth.Moment)
            }
            is LoadState.Ready -> {
                val lot = s.value
                LazyColumn(
                    Modifier.weight(1f),
                    contentPadding = PaddingValues(bottom = 24.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    item {
                        ScreenTitle(
                            lotName(lot.ref),
                            note = listOfNotNull(
                                lot.item,
                                lot.karigar.name,
                                metalLabel(lot.metal) + " " + purityLabel(lot.purityPpt),
                                lot.touch?.let { stringResource(R.string.touch_value, it) },
                                itemTypeLabel(lot.itemType),
                            ).joinToString(" · "),
                            onBack = onBack,
                        )
                    }
                    item { WeightsCard(lot, Modifier.padding(horizontal = ScreenPadding)) }
                    item { StepsCard(lot, Modifier.padding(horizontal = ScreenPadding)) }
                    // Its disputes, open and closed, each opening on its own screen. Hidden when there are none.
                    item { LotDisputesCard(lot.id, onDispute, Modifier.padding(horizontal = ScreenPadding)) }
                    item { HallmarkingCard(lot.id, Modifier.padding(horizontal = ScreenPadding)) }
                    item { LotHuidsCard(lot.id, onAdd = onAddHuid, Modifier.padding(horizontal = ScreenPadding)) }
                    item { ChainCard(vm.events, Modifier.padding(horizontal = ScreenPadding)) }
                    lot.plan?.let { plan -> item { PlanCard(plan, Modifier.padding(horizontal = ScreenPadding)) } }
                    vm.error?.let { e -> item { Text(e.asString(), style = OttoType.Note.copy(color = OttoColors.Bad), modifier = Modifier.padding(horizontal = ScreenPadding)) } }
                    item { UpdatedNote(s) }
                }
                if (lot.status == "open") {
                    Column(
                        Modifier.padding(horizontal = ScreenPadding, vertical = 12.dp).navigationBarsPadding(),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        PrimaryButton(stringResource(R.string.lot_weigh), onClick = onWeigh, icon = R.drawable.ic_camera)
                        TextAction(stringResource(R.string.lot_close), { askClose = true }, enabled = !vm.closing)
                    }
                }
            }
        }
    }

    if (askClose) {
        AlertDialog(
            onDismissRequest = { askClose = false },
            containerColor = OttoColors.Surface,
            title = { Text(stringResource(R.string.lot_close_title), style = OttoType.Title) },
            text = { Text(stringResource(R.string.lot_close_body), style = OttoType.Body) },
            confirmButton = { TextAction(stringResource(R.string.lot_close), { askClose = false; vm.close() }) },
            dismissButton = { TextAction(stringResource(R.string.action_cancel), { askClose = false }) },
        )
    }
}

/** The lot's question: where is the gold and is it on time? Given and back, then the status. */
@Composable
private fun WeightsCard(lot: Lot, modifier: Modifier) {
    val big = OttoType.Figure.copy(fontSize = 36.sp, lineHeight = 44.sp)
    OttoCard(modifier) {
        Row(Modifier.fillMaxWidth()) {
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.lot_given), style = OttoType.Note)
                Weight(lot.issued, style = big)
            }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.lot_back), style = OttoType.Note)
                Weight(lot.returned, style = big)
            }
        }
        Spacer(Modifier.height(12.dp))
        RiskStatus(lot.risk, lot.dueDate, closed = lot.status == "closed")
        // His away days push this lot past its due date. Only "away" and the dates; never why.
        lot.away?.takeIf { lot.status == "open" }?.let { a ->
            Text(
                stringResource(R.string.lot_away_line, Dates.day(a.from), Dates.day(a.to), Dates.day(a.projected), a.lateByDays.toString()),
                style = OttoType.Note.copy(color = OttoColors.Bad),
                modifier = Modifier.padding(top = 4.dp),
            )
        }
        lot.dueDate?.takeIf { lot.status == "open" && lot.risk != com.zevoralabs.otto.data.model.Risk.WATCH }?.let {
            Text(stringResource(R.string.lot_due_on, Dates.day(it)), style = OttoType.Note, modifier = Modifier.padding(top = 4.dp))
        }
        val soFar = lot.returnedSoFar
        val loss = lot.loss
        if (loss != null) {
            Spacer(Modifier.height(16.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(stringResource(R.string.lot_loss), style = OttoType.Note, modifier = Modifier.weight(1f))
                Weight(loss.loss, style = OttoType.Heading)
            }
            val (color, word) = when (loss.verdict) {
                "over_terms" -> OttoColors.Bad to stringResource(R.string.loss_over_terms)
                "near_limit" -> OttoColors.Watch to stringResource(R.string.loss_near_limit)
                "gain" -> OttoColors.Watch to stringResource(R.string.loss_gain)
                else -> OttoColors.Good to stringResource(R.string.loss_within_terms)
            }
            StatusDot(color, word, Modifier.padding(top = 4.dp))
            if (loss.piece != null && loss.scrap != null) {
                Disclosure(stringResource(R.string.details)) {
                    Text(stringResource(R.string.lot_piece_scrap, WeightText.format(loss.piece, ""), WeightText.format(loss.scrap, "")), style = OttoType.Note)
                }
            }
        } else if (soFar != null) {
            Spacer(Modifier.height(12.dp))
            Text(stringResource(R.string.lot_so_far, WeightText.format(soFar.piece, ""), WeightText.format(soFar.scrap, "")), style = OttoType.Note)
        }
        LotTouchAndStones(lot)
    }
}

/** The steps as a simple vertical sequence with photos. */
@Composable
private fun StepsCard(lot: Lot, modifier: Modifier) {
    OttoCard(modifier) {
        CardHeading(stringResource(R.string.lot_steps))
        if (lot.weighings.isEmpty()) EmptyState(stringResource(R.string.lot_no_weighings))
        // A simple sequence, oldest first.
        lot.weighings.sortedBy { it.createdAt ?: "" }.forEach { w ->
            val extra = listOfNotNull(
                w.touch?.takeIf { it.measured }?.let { stringResource(R.string.touch_value, it.value) },
                w.net?.takeIf { w.stones != null && w.direction == "return" }?.let { stringResource(R.string.net_value, WeightText.format(it, "")) },
            )
            WeighingRow(
                weight = w.weight,
                note = (listOf(weighingTitle(w.direction, w.kind, lot.karigar.name)) + extra + Dates.dayTime(w.createdAt)).joinToString(" · "),
                photoUrl = w.photoUrl,
            ) { WeighingStatus(w.status) }
        }
    }
}

/** The chain check as one line; the events behind "Details". */
@Composable
private fun ChainCard(state: LoadState<LotEvents>, modifier: Modifier) {
    OttoCard(modifier) {
        when (state) {
            LoadState.Loading -> LoadingBox()
            is LoadState.Failed -> Text(state.message.asString(), style = OttoType.Note)
            is LoadState.Ready -> {
                val verify = state.value.verify
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconDisc(
                        if (verify.ok) R.drawable.ic_check else R.drawable.ic_alert,
                        tint = if (verify.ok) OttoColors.Good else OttoColors.Bad,
                    )
                    Spacer(Modifier.width(14.dp))
                    Text(
                        if (verify.ok) chainLine(verify.length, state.value.events.size)
                        else stringResource(R.string.history_broken, (verify.brokenAtSeq ?: 0).toString()),
                        style = OttoType.BodyStrong,
                        modifier = Modifier.weight(1f),
                    )
                }
                Disclosure(stringResource(R.string.details)) {
                    state.value.events.forEach { EventLine(it) }
                }
            }
        }
    }
}

/**
 * The API verifies the whole workshop chain ([total] entries); Details lists only this lot's
 * [forLot]. The line says both, so neither number is mistaken for the other.
 */
@Composable
private fun chainLine(total: Int?, forLot: Int): String =
    if (total == null) stringResource(R.string.history_checks_out_plain)
    else pluralStringResource(R.plurals.history_checks_out, total, total.toString(), forLot.toString())

@Composable
private fun EventLine(event: ChainedEvent) {
    val payload = event.payload as? JsonObject
    val type = event.type ?: payload?.get("type")?.jsonPrimitive?.contentOrNull ?: ""
    val data = runCatching { payload?.get("data")?.jsonObject }.getOrNull()
    val weight = (data?.get("weight") ?: payload?.get("weight"))?.jsonPrimitive?.contentOrNull
    val at = event.createdAt ?: payload?.get("at")?.jsonPrimitive?.contentOrNull
    Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text("${event.seq} · " + eventLabel(type), style = OttoType.Body)
            Text(Dates.dayTime(at) + " · " + event.hash.take(12), style = OttoType.Small)
        }
        if (weight != null) Weight(weight, style = OttoType.Body)
    }
}

/** The chain's event type in the reader's language; one not listed here shows as written. */
@Composable
private fun eventLabel(type: String): String = when (type) {
    "lot.opened" -> stringResource(R.string.event_lot_opened)
    "lot.closed" -> stringResource(R.string.event_lot_closed)
    "lot.replanned" -> stringResource(R.string.event_lot_replanned)
    "weighing.captured" -> stringResource(R.string.event_weighing_captured)
    "weighing.locked" -> stringResource(R.string.event_weighing_locked)
    "weighing.disputed" -> stringResource(R.string.event_weighing_disputed)
    "hallmark.sent" -> stringResource(R.string.event_hallmark_sent)
    "hallmark.received" -> stringResource(R.string.event_hallmark_received)
    "huid.added" -> stringResource(R.string.event_huid_added)
    "document.created" -> stringResource(R.string.event_document_created)
    "agent.drafted" -> stringResource(R.string.event_agent_drafted)
    "agent.approved" -> stringResource(R.string.event_agent_approved)
    else -> type.replace('.', ' ').replace('_', ' ')
}

@Composable
private fun PlanCard(plan: Plan, modifier: Modifier) {
    OttoCard(modifier) {
        CardHeading(stringResource(R.string.lot_tab_plan))
        Spacer(Modifier.height(4.dp))
        listOf(
            R.string.plan_due to plan.dueFromKarigar,
            R.string.plan_hallmark to plan.hallmarkFrom,
            R.string.plan_fitting to plan.fitting,
            R.string.plan_occasion to plan.occasion,
        ).forEach { (label, date) ->
            if (date != null) {
                Row(Modifier.fillMaxWidth().padding(vertical = 8.dp)) {
                    Text(stringResource(label), style = OttoType.Body, modifier = Modifier.weight(1f))
                    Text(Dates.day(date), style = OttoType.BodyStrong)
                }
            }
        }
        plan.hallmark?.let { Text(hallmarkPlanText(it), style = OttoType.Note, modifier = Modifier.padding(top = 4.dp)) }
    }
}
