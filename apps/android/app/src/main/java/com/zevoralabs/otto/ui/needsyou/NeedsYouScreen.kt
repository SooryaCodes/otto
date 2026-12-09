package com.zevoralabs.otto.ui.needsyou

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.OttoRepository
import com.zevoralabs.otto.data.model.ActionSource
import com.zevoralabs.otto.data.model.AgentAction
import com.zevoralabs.otto.ui.help.HelpButton
import com.zevoralabs.otto.ui.disputes.OpenDisputesCard
import com.zevoralabs.otto.data.model.MoneyEntry
import com.zevoralabs.otto.ui.parties.MoneyStatusDot
import com.zevoralabs.otto.ui.parties.moneyKindLabel
import com.zevoralabs.otto.ui.parties.paymentModeLabel
import com.zevoralabs.otto.data.model.MoneyKind
import com.zevoralabs.otto.ui.components.ArtPiece
import com.zevoralabs.otto.ui.components.CardHeading
import com.zevoralabs.otto.ui.components.Disclosure
import com.zevoralabs.otto.ui.components.EmptyState
import com.zevoralabs.otto.ui.components.IconDisc
import com.zevoralabs.otto.ui.components.ListRow
import com.zevoralabs.otto.ui.components.LoadState
import com.zevoralabs.otto.ui.components.LoadingBox
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.OttoField
import com.zevoralabs.otto.ui.components.PrimaryButton
import com.zevoralabs.otto.ui.components.ScreenPadding
import com.zevoralabs.otto.ui.components.ScreenTitle
import com.zevoralabs.otto.ui.components.SecondaryButton
import com.zevoralabs.otto.ui.components.SimulatedTag
import com.zevoralabs.otto.ui.components.TextAction
import com.zevoralabs.otto.ui.components.UiText
import com.zevoralabs.otto.ui.components.UpdatedNote
import com.zevoralabs.otto.ui.components.kindLabel
import com.zevoralabs.otto.ui.components.load
import com.zevoralabs.otto.ui.format.Dates
import com.zevoralabs.otto.ui.nav.LocalContainer
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoShapes
import com.zevoralabs.otto.ui.theme.OttoType
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive

class NeedsYouViewModel(private val repo: OttoRepository) : ViewModel() {
    var state by mutableStateOf<LoadState<List<AgentAction>>>(LoadState.Loading)
        private set
    /** Money given that the karigar has not said OK to yet. It does not count until he does. */
    var moneyWaiting by mutableStateOf<List<MoneyEntry>>(emptyList())
        private set
    /** Items that left the list on their own: what they were about was decided elsewhere. */
    var resolved by mutableStateOf<List<AgentAction>>(emptyList())
        private set
    var refreshing by mutableStateOf(false)
        private set
    var openId by mutableStateOf<String?>(null)
    var busyId by mutableStateOf<String?>(null)
        private set
    val messages = MutableSharedFlow<UiText>(extraBufferCapacity = 4)

    init {
        refresh()
    }

    /** [pulled]: the person pulled to refresh, so the indicator shows. */
    fun refresh(pulled: Boolean = false) {
        viewModelScope.launch {
            refreshing = pulled
            state = load { repo.pendingActions() }
            moneyWaiting = runCatching { repo.moneyWaiting().value }.getOrDefault(moneyWaiting)
            resolved = runCatching { repo.resolvedActions().value }.getOrDefault(resolved)
            refreshing = false
        }
    }

    fun approve(action: AgentAction, editedText: String?) = act(action, R.string.otto_approved) { repo.approve(action.id, editedText) }

    fun reject(action: AgentAction, reason: String?) = act(action, R.string.otto_rejected) { repo.reject(action.id, reason) }

    private fun act(action: AgentAction, done: Int, block: suspend () -> Unit) {
        if (busyId != null) return
        viewModelScope.launch {
            busyId = action.id
            try {
                block()
                // Take it off the list; the API holds its new state.
                (state as? LoadState.Ready)?.let { s -> state = s.copy(value = s.value.filterNot { it.id == action.id }) }
                if (openId == action.id) openId = null
                messages.emit(UiText.Res(done, listOf(Dates.inText(action.title))))
            } catch (e: Exception) {
                messages.emit(UiText.of(e))
            } finally {
                busyId = null
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NeedsYouScreen(onPerson: (String) -> Unit = {}, onDispute: (String) -> Unit = {}, onDisputes: () -> Unit = {}) {
    val container = LocalContainer.current
    val vm: NeedsYouViewModel = viewModel { NeedsYouViewModel(container.repository) }
    val complaints: ComplaintsViewModel = viewModel { ComplaintsViewModel(container.repository) }
    val snackbar = remember { SnackbarHostState() }
    var editing by remember { mutableStateOf<AgentAction?>(null) }
    var rejecting by remember { mutableStateOf<AgentAction?>(null) }
    // Bumped by a pull, so the open disputes load again with the drafts.
    var disputesKey by remember { mutableStateOf(0) }
    val context = LocalContext.current

    LaunchedEffect(Unit) {
        vm.messages.collect { msg ->
            snackbar.showSnackbar(
                when (msg) {
                    is UiText.Raw -> msg.text
                    is UiText.Res -> context.getString(msg.id, *msg.args.toTypedArray())
                },
            )
        }
    }
    LaunchedEffect(Unit) {
        complaints.messages.collect { msg ->
            snackbar.showSnackbar(
                when (msg) {
                    is UiText.Raw -> msg.text
                    is UiText.Res -> context.getString(msg.id, *msg.args.toTypedArray())
                },
            )
        }
    }

    Box(Modifier.fillMaxSize()) {
        PullToRefreshBox(vm.refreshing || complaints.refreshing, { vm.refresh(true); complaints.refresh(true); disputesKey++ }, Modifier.fillMaxSize()) {
            LazyColumn(
                Modifier.fillMaxSize(),
                contentPadding = PaddingValues(bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                val count = (vm.state as? LoadState.Ready)?.value?.size
                item {
                    ScreenTitle(
                        stringResource(R.string.otto_title),
                        note = count?.takeIf { it > 0 }?.let { stringResource(R.string.otto_subtitle, it.toString()) },
                        action = { HelpButton(R.string.help_needs_you) },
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
                        val next = s.value.firstOrNull { it.id == vm.openId } ?: s.value.firstOrNull()
                        if (next == null) {
                            item { OttoCard(Modifier.padding(horizontal = ScreenPadding)) { EmptyState(stringResource(R.string.otto_empty), art = ArtPiece.Chai) } }
                        } else {
                            item(key = "next-" + next.id) {
                                DraftCard(
                                    next,
                                    busy = vm.busyId == next.id,
                                    onApprove = { vm.approve(next, null) },
                                    onEdit = { editing = next },
                                    onReject = { rejecting = next },
                                    modifier = Modifier.padding(horizontal = ScreenPadding),
                                )
                            }
                        }
                        val rest = s.value.filter { it.id != next?.id }
                        if (rest.isNotEmpty()) {
                            item {
                                OttoCard(Modifier.padding(horizontal = ScreenPadding)) {
                                    CardHeading(stringResource(R.string.otto_also_waiting))
                                    Spacer(Modifier.height(4.dp))
                                    rest.forEach { action ->
                                        ListRow(
                                            title = Dates.inText(action.title),
                                            note = kindLabel(action.kind) + " · " + Dates.dayTime(action.createdAt),
                                            leading = { IconDisc(R.drawable.ic_ledger) },
                                            trailing = { Icon(painterResource(R.drawable.ic_chevron), null, tint = OttoColors.Ink3) },
                                            onClick = { vm.openId = action.id },
                                        )
                                    }
                                }
                            }
                        }
                        // Payments against a settlement he has not confirmed: still owed until he does.
                        val (payments, given) = vm.moneyWaiting.partition { it.kind == MoneyKind.PAYMENT }
                        if (payments.isNotEmpty()) {
                            item { PaymentsWaitingCard(payments, onPerson, Modifier.padding(horizontal = ScreenPadding)) }
                        }
                        if (given.isNotEmpty()) {
                            item { MoneyWaitingCard(given, onPerson, Modifier.padding(horizontal = ScreenPadding)) }
                        }
                        if (vm.resolved.isNotEmpty()) {
                            item { ResolvedCard(vm.resolved, Modifier.padding(horizontal = ScreenPadding)) }
                        }
                    }
                }
                // Open disputes wait on the owner, whatever the drafts did: each opens on its own screen.
                item(key = "disputes") { OpenDisputesCard(onDispute, onDisputes, Modifier.padding(horizontal = ScreenPadding), refreshKey = disputesKey) }
                // Complaints have their own 90-day clock, so they show whatever the drafts did.
                item(key = "complaints") { ComplaintsCard(complaints, Modifier.padding(horizontal = ScreenPadding)) }
                (vm.state as? LoadState.Ready)?.let { s -> item { UpdatedNote(s) } }
            }
        }
        SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter))
    }

    editing?.let { action ->
        TextDialog(
            title = stringResource(R.string.otto_edit_title),
            initial = action.body,
            label = stringResource(R.string.otto_edit_label),
            confirm = stringResource(R.string.otto_approve),
            onDismiss = { editing = null },
            onConfirm = { text ->
                editing = null
                vm.approve(action, text.takeIf { it != action.body })
            },
        )
    }
    AnswerSheet(complaints)
    rejecting?.let { action ->
        TextDialog(
            title = stringResource(R.string.otto_reject_title),
            initial = "",
            label = stringResource(R.string.otto_reject_reason),
            confirm = stringResource(R.string.otto_reject),
            onDismiss = { rejecting = null },
            onConfirm = { text ->
                rejecting = null
                vm.reject(action, text.ifBlank { null })
            },
        )
    }
}

/** The next draft: its title and its effect, then Approve; the reason behind "Why?". */
@Composable
private fun DraftCard(
    action: AgentAction,
    busy: Boolean,
    onApprove: () -> Unit,
    onEdit: () -> Unit,
    onReject: () -> Unit,
    modifier: Modifier,
) {
    val reason = action.reason ?: action.data?.get("why")?.jsonPrimitive?.contentOrNull
    val simulated = action.source == ActionSource.SIMULATED ||
        action.data?.get("simulated")?.jsonPrimitive?.booleanOrNull == true
    OttoCard(modifier) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(kindLabel(action.kind), style = OttoType.Note, modifier = Modifier.weight(1f))
            if (simulated) SimulatedTag()
        }
        Spacer(Modifier.height(6.dp))
        Text(Dates.inText(action.title), style = OttoType.Title.copy(fontSize = 24.sp, lineHeight = OttoType.Title.lineHeight * 0.85f))
        Spacer(Modifier.height(14.dp))
        // The draft as it will go out.
        Text(
            action.body,
            style = OttoType.Body,
            modifier = Modifier
                .fillMaxWidth()
                .clip(OttoShapes.Row)
                .background(OttoColors.Surface2)
                .padding(16.dp),
        )
        Disclosure(stringResource(R.string.why)) {
            reason?.let { Text(it, style = OttoType.Body) }
            Spacer(Modifier.height(6.dp))
            Text(sourceLine(action), style = OttoType.Note)
        }
        Spacer(Modifier.height(8.dp))
        PrimaryButton(stringResource(R.string.otto_approve), onClick = onApprove, loading = busy)
        Spacer(Modifier.height(10.dp))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            SecondaryButton(stringResource(R.string.otto_edit), onEdit, Modifier.weight(1f), enabled = !busy)
            SecondaryButton(stringResource(R.string.otto_reject), onReject, Modifier.weight(1f), enabled = !busy)
        }
    }
}

@Composable
private fun sourceLine(action: AgentAction): String {
    val model = action.model
    val confidence = action.confidence?.contentOrNull
    return when {
        model != null && confidence != null -> stringResource(R.string.otto_model, model, confidence)
        model != null -> stringResource(R.string.otto_model_only, model)
        action.source == ActionSource.RULE -> stringResource(R.string.otto_source_rule)
        action.source == ActionSource.SIMULATED -> stringResource(R.string.otto_source_simulated)
        else -> stringResource(R.string.otto_source_ai)
    }
}

@Composable
private fun TextDialog(title: String, initial: String, label: String, confirm: String, onDismiss: () -> Unit, onConfirm: (String) -> Unit) {
    var text by remember { mutableStateOf(initial) }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = OttoColors.Surface,
        title = { Text(title, style = OttoType.Title) },
        text = { OttoField(text, { text = it }, label, singleLine = false) },
        confirmButton = { TextAction(confirm, { onConfirm(text) }) },
        dismissButton = { TextAction(stringResource(R.string.action_cancel), onDismiss) },
    )
}

/** Advances and part payments he has not said OK to: shown so nobody pays or settles against memory. */
@Composable
private fun MoneyWaitingCard(entries: List<MoneyEntry>, onPerson: (String) -> Unit, modifier: Modifier) {
    OttoCard(modifier) {
        CardHeading(stringResource(R.string.money_waiting_title))
        Text(stringResource(R.string.money_waiting_hint), style = OttoType.Note)
        Spacer(Modifier.height(4.dp))
        entries.forEach { e ->
            ListRow(
                title = e.amountText,
                note = listOfNotNull(e.party?.name, moneyKindLabel(e.kind), Dates.day(e.date)).joinToString(" · "),
                trailing = { MoneyStatusDot(e.status) },
                onClick = { onPerson(e.partyId) },
            )
        }
    }
}

/** Payments against a settlement he has not said OK to: they count as paid, and stop being owed, only after his OK. */
@Composable
private fun PaymentsWaitingCard(entries: List<MoneyEntry>, onPerson: (String) -> Unit, modifier: Modifier) {
    OttoCard(modifier) {
        CardHeading(stringResource(R.string.money_payments_waiting_title))
        Text(stringResource(R.string.money_payments_waiting_hint), style = OttoType.Note)
        Spacer(Modifier.height(4.dp))
        entries.forEach { e ->
            ListRow(
                title = e.amountText,
                note = listOfNotNull(e.party?.name, e.mode?.let { paymentModeLabel(it) }, Dates.day(e.date), e.reference).joinToString(" · "),
                trailing = { MoneyStatusDot(e.status) },
                onClick = { onPerson(e.partyId) },
            )
        }
    }
}

/** Items that left Needs you on their own, each with why. Shown folded, newest first; nothing to do here. */
@Composable
private fun ResolvedCard(items: List<AgentAction>, modifier: Modifier) {
    OttoCard(modifier) {
        Disclosure(stringResource(R.string.otto_resolved_title) + " (" + items.size + ")") {
            Text(stringResource(R.string.otto_resolved_hint), style = OttoType.Note)
            items.take(20).forEach { a ->
                ListRow(
                    title = Dates.inText(a.title),
                    note = listOfNotNull(a.resolvedWhy, a.decidedAt?.let { Dates.dayTime(it) }).joinToString(" · "),
                )
            }
        }
    }
}
