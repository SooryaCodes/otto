package com.zevoralabs.otto.ui.disputes

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.OttoRepository
import com.zevoralabs.otto.data.api.ApiException
import com.zevoralabs.otto.data.model.DisputeDetail
import com.zevoralabs.otto.data.model.DisputeKind
import com.zevoralabs.otto.data.model.DisputePrimary
import com.zevoralabs.otto.data.model.DisputeSaid
import com.zevoralabs.otto.data.model.DisputeStage
import com.zevoralabs.otto.data.model.DisputeStep
import com.zevoralabs.otto.ui.components.ArtPiece
import com.zevoralabs.otto.ui.components.ArtWidth
import com.zevoralabs.otto.ui.components.Avatar
import com.zevoralabs.otto.ui.components.CardHeading
import com.zevoralabs.otto.ui.components.Chips
import com.zevoralabs.otto.ui.components.Disclosure
import com.zevoralabs.otto.ui.components.EmptyState
import com.zevoralabs.otto.ui.components.FieldLabel
import com.zevoralabs.otto.ui.components.FigureWeight
import com.zevoralabs.otto.ui.components.ListRow
import com.zevoralabs.otto.ui.components.LoadState
import com.zevoralabs.otto.ui.components.LoadingBox
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.OttoField
import com.zevoralabs.otto.ui.components.PrimaryButton
import com.zevoralabs.otto.ui.components.ScreenPadding
import com.zevoralabs.otto.ui.components.ScreenTitle
import com.zevoralabs.otto.ui.components.TextAction
import com.zevoralabs.otto.ui.components.TextActionInset
import com.zevoralabs.otto.ui.components.UiText
import com.zevoralabs.otto.ui.components.UpdatedNote
import com.zevoralabs.otto.ui.components.WeighingStatus
import com.zevoralabs.otto.ui.components.WeighingThumb
import com.zevoralabs.otto.ui.components.Weight
import com.zevoralabs.otto.ui.components.load
import com.zevoralabs.otto.ui.components.lotTitle
import com.zevoralabs.otto.ui.components.weighingTitle
import com.zevoralabs.otto.ui.format.Dates
import com.zevoralabs.otto.ui.format.TouchText
import com.zevoralabs.otto.ui.format.Units
import com.zevoralabs.otto.ui.nav.LocalContainer
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoType
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.launch

enum class DisputeSheet { ADVANCE, ASSAY, CLOSE }

/** What a person types into the dispute forms, written the way the API takes it. */
object DisputeInput {
    /** "12.48" -> "12.480". Null unless a plain weight above zero with at most three decimals. */
    fun weight(input: String): String? {
        val mg = Units.scaled(input, 3) ?: return null
        if (mg <= 0 || mg >= 100_000_000) return null
        return "${mg / 1000}.${(mg % 1000).toString().padStart(3, '0')}"
    }

    /** "91.4" -> "91.40". Null unless above 0 and at most 100. */
    fun touch(input: String): String? = TouchText.normalize(input)
}

/** The API's dispute errors in the owner's language; anything else as the API wrote it. */
fun disputeErrorText(e: Throwable): UiText = when ((e as? ApiException)?.code) {
    "CLOSED" -> UiText.Res(R.string.dispute_error_closed)
    "BAD_STAGE" -> UiText.Res(R.string.dispute_error_stage)
    "ASSAY_CENTRE" -> UiText.Res(R.string.dispute_need_centre)
    "NOT_AT_ASSAY" -> UiText.Res(R.string.dispute_error_not_at_assay)
    "AGREED_WEIGHT_NEEDED" -> UiText.Res(R.string.dispute_error_agreed_weight)
    "STONES_EXCEED_GROSS" -> UiText.Res(R.string.dispute_error_stones)
    "BAD_TOUCH" -> UiText.Res(R.string.dispute_bad_touch)
    else -> UiText.of(e)
}

class DisputeViewModel(private val repo: OttoRepository, private val id: String) : ViewModel() {
    var state by mutableStateOf<LoadState<DisputeDetail>>(LoadState.Loading)
        private set
    var sheet by mutableStateOf<DisputeSheet?>(null)
        private set
    var busy by mutableStateOf(false)
        private set
    var error by mutableStateOf<UiText?>(null)
        private set
    val messages = MutableSharedFlow<UiText>(extraBufferCapacity = 4)

    init {
        refresh()
    }

    fun refresh() {
        viewModelScope.launch { state = load { repo.dispute(id) } }
    }

    fun open(s: DisputeSheet) {
        error = null
        sheet = s
    }

    fun dismiss() {
        if (busy) return
        sheet = null
        error = null
    }

    fun advance(stage: String, stageName: String, note: String, centre: String?) =
        act(UiText.Res(R.string.dispute_moved, listOf(stageName))) { repo.advanceDispute(id, stage, note, centre) }

    fun assay(touch: String, note: String?) = act(UiText.Res(R.string.dispute_assay_saved)) { repo.recordAssay(id, touch, note) }

    fun close(outcome: String, weight: String?, touch: String?, partyName: String) =
        act(if (weight != null || touch != null) UiText.Res(R.string.dispute_closed_sent, listOf(partyName)) else UiText.Res(R.string.dispute_closed_done)) {
            repo.closeDispute(id, outcome, weight, touch)
        }

    /** A form whose fields are wrong says so in place and stays open. */
    fun invalid(message: UiText) {
        error = message
    }

    private fun act(done: UiText, block: suspend () -> Unit) {
        if (busy) return
        viewModelScope.launch {
            busy = true
            error = null
            try {
                block()
                sheet = null
                messages.emit(done)
                state = load { repo.dispute(id) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = disputeErrorText(e)
            } finally {
                busy = false
            }
        }
    }
}

/**
 * One dispute: the weighing as read, what both agreed once it closed, what each side said and when, the
 * steps of its ladder with the current one marked, and the one action the API says comes next.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DisputeScreen(disputeId: String, onBack: () -> Unit, onLot: (String) -> Unit) {
    val container = LocalContainer.current
    val vm: DisputeViewModel = viewModel(key = "dispute-$disputeId") { DisputeViewModel(container.repository, disputeId) }
    val snackbar = remember { SnackbarHostState() }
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

    Box(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().background(OttoColors.Ground)) {
            when (val s = vm.state) {
                LoadState.Loading -> {
                    ScreenTitle("", onBack = onBack)
                    LoadingBox()
                }
                is LoadState.Failed -> {
                    ScreenTitle(stringResource(R.string.dispute_title), onBack = onBack)
                    EmptyState(s.message.asString(), actionLabel = stringResource(R.string.action_retry), onAction = vm::refresh, art = ArtPiece.Bead, artWidth = ArtWidth.Moment)
                }
                is LoadState.Ready -> {
                    val d = s.value
                    LazyColumn(
                        Modifier.weight(1f),
                        contentPadding = PaddingValues(bottom = 24.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp),
                    ) {
                        item {
                            ScreenTitle(
                                stringResource(R.string.dispute_title),
                                note = listOf(d.party.name, lotTitle(d.lot.ref, d.lot.item), kindWord(d.kind)).joinToString(" · "),
                                onBack = onBack,
                            )
                        }
                        item { ReadingCard(d, Modifier.padding(horizontal = ScreenPadding)) }
                        if (d.stage == DisputeStage.CLOSED) item { AgreedCard(d, Modifier.padding(horizontal = ScreenPadding)) }
                        item { SaidCard(d, Modifier.padding(horizontal = ScreenPadding)) }
                        item { StepsCard(d, Modifier.padding(horizontal = ScreenPadding)) }
                        item {
                            TextAction(
                                stringResource(R.string.dispute_open_lot),
                                { onLot(d.lot.id) },
                                Modifier.padding(horizontal = ScreenPadding).offset(x = -TextActionInset),
                            )
                        }
                        item { UpdatedNote(s) }
                    }
                    Actions(d, vm)
                }
            }
        }
        SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter))
    }

    (vm.state as? LoadState.Ready)?.value?.let { d ->
        when (vm.sheet) {
            DisputeSheet.ADVANCE -> AdvanceDialog(d, vm)
            DisputeSheet.ASSAY -> AssayDialog(d, vm)
            DisputeSheet.CLOSE -> CloseDialog(d, vm)
            null -> Unit
        }
    }
}

@Composable
private fun kindWord(kind: String) = stringResource(if (kind == DisputeKind.TOUCH) R.string.dispute_kind_touch else R.string.dispute_kind_weight)

/** The weighing as it was read: photo, the weight as the screen's figure, the touch, and the usual gap. */
@Composable
private fun ReadingCard(d: DisputeDetail, modifier: Modifier) {
    val w = d.weighing
    OttoCard(modifier) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            WeighingThumb(w.photoUrl, size = 88.dp)
            Spacer(Modifier.width(16.dp))
            Column(Modifier.weight(1f)) {
                Text(weighingTitle(w.direction, w.kind, d.party.name) + " · " + stringResource(R.string.dispute_as_read), style = OttoType.Note)
                FigureWeight(w.weight)
            }
        }
        w.touch?.let { touch ->
            Spacer(Modifier.height(8.dp))
            Text(
                listOfNotNull(stringResource(R.string.touch_value, touch), d.lot.touch?.takeIf { d.kind == DisputeKind.TOUCH }?.let { stringResource(R.string.dispute_given_at, it) }).joinToString(" · "),
                style = if (d.kind == DisputeKind.TOUCH) OttoType.Heading else OttoType.Body,
            )
        }
        d.usualGap?.let { gap ->
            Spacer(Modifier.height(6.dp))
            Text(
                stringResource(if (d.kind == DisputeKind.TOUCH) R.string.dispute_usual_gap_touch else R.string.dispute_usual_gap_weight, gap),
                style = OttoType.Note,
            )
        }
        Spacer(Modifier.height(10.dp))
        WeighingStatus(w.status)
        if (w.phoneReading != null || w.cloudReading != null) {
            Disclosure(stringResource(R.string.details)) {
                Text(stringResource(R.string.dispute_readings, w.phoneReading ?: "-", w.cloudReading ?: "-"), style = OttoType.Note)
                w.findings.forEach { f -> Text(f.message, style = OttoType.Note.copy(color = if (f.severity == "block") OttoColors.Bad else OttoColors.Watch)) }
            }
        }
    }
}

/** After the close: what both agreed, a new weighing that counts only after his OK. */
@Composable
private fun AgreedCard(d: DisputeDetail, modifier: Modifier) {
    val c = d.correction
    OttoCard(modifier) {
        CardHeading(stringResource(R.string.dispute_agreed))
        Spacer(Modifier.height(8.dp))
        if (c == null) {
            d.outcome?.let { Text(it, style = OttoType.Body) }
            Text(stringResource(R.string.dispute_closed_no_agreed), style = OttoType.Note, modifier = Modifier.padding(top = 4.dp))
            return@OttoCard
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Weight(c.weight, Modifier.weight(1f), style = OttoType.Title)
            Spacer(Modifier.width(12.dp))
            AgreedStatus(c.status)
        }
        c.touch?.takeIf { d.kind == DisputeKind.TOUCH }?.let { Text(stringResource(R.string.touch_value, it), style = OttoType.Body) }
        d.outcome?.let { Text(stringResource(R.string.dispute_said_note, it), style = OttoType.Body, modifier = Modifier.padding(top = 8.dp)) }
        Text(stringResource(R.string.dispute_agreed_hint), style = OttoType.Note, modifier = Modifier.padding(top = 6.dp))
        c.said.filter { it.side == "receiver" }.forEach { s -> SaidRow(s, d) }
    }
}

/** What each side said about the reading, and when. */
@Composable
private fun SaidCard(d: DisputeDetail, modifier: Modifier) {
    OttoCard(modifier) {
        CardHeading(stringResource(R.string.dispute_said))
        Spacer(Modifier.height(4.dp))
        d.weighing.said.forEach { s -> SaidRow(s, d) }
    }
}

@Composable
private fun SaidRow(s: DisputeSaid, d: DisputeDetail) {
    val who = s.name ?: if (s.side == "giver") stringResource(R.string.dispute_workshop) else d.party.name
    ListRow(
        title = stringResource(if (s.decision == "ok") R.string.dispute_said_ok else R.string.dispute_said_problem, who),
        note = listOfNotNull(
            s.note?.takeIf { it.isNotBlank() }?.let { stringResource(R.string.dispute_said_note, it) },
            viaWord(s.via),
            s.at?.let { Dates.dayTime(it) },
        ).joinToString(" · "),
        leading = { Avatar(who) },
    )
}

@Composable
private fun viaWord(via: String?): String? = when (via) {
    "whatsapp" -> stringResource(R.string.complaint_via_whatsapp)
    "link" -> stringResource(R.string.complaint_via_link)
    "voice" -> stringResource(R.string.complaint_via_voice)
    "bench" -> stringResource(R.string.dispute_via_bench)
    "app" -> stringResource(R.string.dispute_via_app)
    "demo" -> stringResource(R.string.simulated)
    else -> null
}

/**
 * The ladder as a simple vertical sequence: steps passed in green, the current one in gold, the rest
 * waiting in grey. Each passed step carries its note, who and when.
 */
@Composable
private fun StepsCard(d: DisputeDetail, modifier: Modifier) {
    val ladder = d.ladder.ifEmpty { listOf(DisputeStage.SCALE_GAP, DisputeStage.THIRD_SCALE, DisputeStage.NEUTRAL_PERSON) } + DisputeStage.CLOSED
    val at = if (d.stage == DisputeStage.CLOSED) ladder.lastIndex else ladder.indexOf(d.stage).coerceAtLeast(0)
    OttoCard(modifier) {
        CardHeading(stringResource(R.string.dispute_steps))
        Spacer(Modifier.height(8.dp))
        ladder.forEachIndexed { i, stage ->
            val current = i == at && stage != DisputeStage.CLOSED
            val passed = i < at || (stage == DisputeStage.CLOSED && d.stage == DisputeStage.CLOSED)
            val notes = d.steps.filter { it.stage == stage }
            val skipped = passed && notes.isEmpty() && stage != DisputeStage.SCALE_GAP
            Row(Modifier.fillMaxWidth().padding(vertical = 8.dp)) {
                Box(
                    Modifier
                        .padding(top = 6.dp)
                        .size(12.dp)
                        .clip(CircleShape)
                        .background(
                            when {
                                current -> OttoColors.Gold
                                passed && !skipped -> OttoColors.Good
                                else -> OttoColors.Surface3
                            },
                        ),
                )
                Spacer(Modifier.width(14.dp))
                Column(Modifier.weight(1f)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            stageWord(stage, d.kind, d.assay?.centre.takeIf { stage == DisputeStage.ASSAY }),
                            style = if (current) OttoType.BodyStrong else OttoType.Body,
                            color = if (passed || current) OttoColors.Ink else OttoColors.Ink3,
                            modifier = Modifier.weight(1f, fill = false),
                        )
                        if (current) {
                            Spacer(Modifier.width(8.dp))
                            Text(stringResource(R.string.dispute_now), style = OttoType.Note.copy(color = OttoColors.GoldDeep))
                        }
                    }
                    if (skipped) Text(stringResource(R.string.dispute_skipped), style = OttoType.Note)
                    notes.forEach { StepNote(it) }
                }
            }
        }
    }
}

@Composable
private fun StepNote(step: DisputeStep) {
    val lines = listOfNotNull(
        step.touch?.takeIf { step.kind == "assayed" }?.let { stringResource(R.string.dispute_step_assay_touch, it) },
        step.weight?.let { stringResource(R.string.dispute_step_agreed_weight, it) },
        step.touch?.takeIf { step.kind == "closed" }?.let { stringResource(R.string.dispute_step_agreed_touch, it) },
        step.note?.takeIf { it.isNotBlank() }?.let { stringResource(R.string.dispute_said_note, it) },
    )
    lines.forEach { Text(it, style = OttoType.Body, modifier = Modifier.padding(top = 2.dp)) }
    val by = listOfNotNull(step.by, step.at?.let { Dates.dayTime(it) }).joinToString(" · ")
    if (by.isNotEmpty()) Text(by, style = OttoType.Note)
}

/** The one primary action the API names, pinned at the foot, and the others as text buttons under it. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Actions(d: DisputeDetail, vm: DisputeViewModel) {
    val a = d.actions
    if (a.primary == null) return
    val moveTo = a.next ?: a.advance.firstOrNull()
    val moveLabel = moveTo?.let { stringResource(R.string.dispute_move_to, stageWord(it, d.kind)) }
    val assayLabel = stringResource(R.string.dispute_write_assay)
    val closeLabel = stringResource(R.string.dispute_close)
    Column(
        Modifier.padding(horizontal = ScreenPadding, vertical = 12.dp).navigationBarsPadding(),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        when (a.primary) {
            DisputePrimary.ADVANCE -> PrimaryButton(moveLabel ?: closeLabel, onClick = { vm.open(if (moveTo != null) DisputeSheet.ADVANCE else DisputeSheet.CLOSE) })
            DisputePrimary.ASSAY -> PrimaryButton(assayLabel, onClick = { vm.open(DisputeSheet.ASSAY) })
            else -> PrimaryButton(closeLabel, onClick = { vm.open(DisputeSheet.CLOSE) })
        }
        FlowRow(horizontalArrangement = Arrangement.Center, modifier = Modifier.fillMaxWidth()) {
            if (a.primary != DisputePrimary.ASSAY && a.recordAssay) TextAction(assayLabel, { vm.open(DisputeSheet.ASSAY) })
            if (a.primary != DisputePrimary.ADVANCE && moveLabel != null) TextAction(moveLabel, { vm.open(DisputeSheet.ADVANCE) })
            if (a.primary != DisputePrimary.CLOSE && a.close) TextAction(closeLabel, { vm.open(DisputeSheet.CLOSE) })
        }
    }
}

/** Move on: the step (the usual next one chosen), what happened, and the centre when it goes for assay. */
@Composable
private fun AdvanceDialog(d: DisputeDetail, vm: DisputeViewModel) {
    val options = d.actions.advance
    var stage by rememberSaveable { mutableStateOf(d.actions.next ?: options.firstOrNull() ?: DisputeStage.NEUTRAL_PERSON) }
    var note by rememberSaveable { mutableStateOf("") }
    var centre by rememberSaveable { mutableStateOf(d.assay?.centre ?: "") }
    val stageName = stageWord(stage, d.kind)
    val needNote = UiText.Res(R.string.dispute_need_note)
    val needCentre = UiText.Res(R.string.dispute_need_centre)
    FormDialog(
        title = stringResource(R.string.dispute_advance_title, stageName),
        confirm = stringResource(R.string.dispute_advance_confirm),
        vm = vm,
        onConfirm = {
            when {
                note.isBlank() -> vm.invalid(needNote)
                stage == DisputeStage.ASSAY && centre.trim().length < 2 -> vm.invalid(needCentre)
                else -> vm.advance(stage, stageName, note, centre.takeIf { stage == DisputeStage.ASSAY })
            }
        },
    ) {
        Text(stringResource(R.string.dispute_advance_body), style = OttoType.Body)
        if (options.size > 1) {
            FieldLabel(stringResource(R.string.dispute_advance_step))
            Chips(options.map { it to stageWord(it, d.kind) }, stage, { stage = it }, enabled = !vm.busy)
        }
        Spacer(Modifier.height(8.dp))
        OttoField(note, { note = it }, stringResource(R.string.dispute_advance_note), singleLine = false, enabled = !vm.busy)
        if (stage == DisputeStage.ASSAY) {
            Spacer(Modifier.height(8.dp))
            OttoField(centre, { centre = it }, stringResource(R.string.dispute_advance_centre), enabled = !vm.busy)
        }
    }
}

/** The assay touch, as the certificate prints it. */
@Composable
private fun AssayDialog(d: DisputeDetail, vm: DisputeViewModel) {
    var touch by rememberSaveable { mutableStateOf(d.assay?.touch ?: "") }
    var note by rememberSaveable { mutableStateOf("") }
    val bad = UiText.Res(R.string.dispute_bad_touch)
    FormDialog(
        title = stringResource(R.string.dispute_assay_title),
        confirm = stringResource(R.string.dispute_assay_confirm),
        vm = vm,
        onConfirm = {
            val value = DisputeInput.touch(touch)
            if (value == null) vm.invalid(bad) else vm.assay(value, note.ifBlank { null })
        },
    ) {
        d.assay?.centre?.let { Text(stringResource(R.string.dispute_assay_body, it), style = OttoType.Body) }
        Spacer(Modifier.height(8.dp))
        OttoField(touch, { touch = it }, stringResource(R.string.dispute_assay_touch), keyboardType = KeyboardType.Decimal, placeholder = "91.45", enabled = !vm.busy)
        Spacer(Modifier.height(8.dp))
        OttoField(note, { note = it }, stringResource(R.string.dispute_assay_note), enabled = !vm.busy)
    }
}

/** Close: what was decided, and what both now accept. The reading never changes; the agreed one goes to him. */
@Composable
private fun CloseDialog(d: DisputeDetail, vm: DisputeViewModel) {
    val touchKind = d.kind == DisputeKind.TOUCH
    var outcome by rememberSaveable { mutableStateOf("") }
    var weight by rememberSaveable { mutableStateOf("") }
    var touch by rememberSaveable { mutableStateOf(if (touchKind) d.assay?.touch ?: "" else "") }
    val needOutcome = UiText.Res(R.string.dispute_need_outcome)
    val badWeight = UiText.Res(R.string.dispute_bad_weight)
    val badTouch = UiText.Res(R.string.dispute_bad_touch)
    FormDialog(
        title = stringResource(R.string.dispute_close_title),
        confirm = stringResource(R.string.dispute_close_confirm),
        vm = vm,
        onConfirm = {
            val w = weight.takeIf { it.isNotBlank() }?.let { DisputeInput.weight(it) ?: return@FormDialog vm.invalid(badWeight) }
            val t = touch.takeIf { it.isNotBlank() }?.let { DisputeInput.touch(it) ?: return@FormDialog vm.invalid(badTouch) }
            if (outcome.trim().length < 3) vm.invalid(needOutcome) else vm.close(outcome, w, t, d.party.name)
        },
    ) {
        Text(stringResource(R.string.dispute_close_body, d.party.name), style = OttoType.Body)
        Spacer(Modifier.height(8.dp))
        OttoField(outcome, { outcome = it }, stringResource(R.string.dispute_close_outcome), singleLine = false, enabled = !vm.busy)
        Spacer(Modifier.height(8.dp))
        if (touchKind) {
            OttoField(touch, { touch = it }, stringResource(R.string.dispute_close_touch), keyboardType = KeyboardType.Decimal, placeholder = "91.45", enabled = !vm.busy)
        } else {
            OttoField(weight, { weight = it }, stringResource(R.string.dispute_close_weight), keyboardType = KeyboardType.Decimal, placeholder = d.weighing.weight, enabled = !vm.busy)
        }
    }
}

/** A confirmation with its fields: the title says what will happen, the error shows in place, Cancel always works. */
@Composable
private fun FormDialog(title: String, confirm: String, vm: DisputeViewModel, onConfirm: () -> Unit, content: @Composable () -> Unit) {
    AlertDialog(
        onDismissRequest = vm::dismiss,
        containerColor = OttoColors.Surface,
        title = { Text(title, style = OttoType.Title) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                content()
                vm.error?.let { Text(it.asString(), style = OttoType.Note.copy(color = OttoColors.Bad), modifier = Modifier.padding(top = 8.dp)) }
            }
        },
        confirmButton = { TextAction(confirm, onConfirm, enabled = !vm.busy) },
        dismissButton = { TextAction(stringResource(R.string.action_cancel), vm::dismiss, enabled = !vm.busy) },
    )
}
