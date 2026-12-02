package com.zevoralabs.otto.ui.weigh

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.LocalWeighing
import com.zevoralabs.otto.data.local.QueueState
import com.zevoralabs.otto.data.model.Direction
import com.zevoralabs.otto.data.model.Finding
import com.zevoralabs.otto.data.model.Kind
import com.zevoralabs.otto.data.model.Lot
import com.zevoralabs.otto.data.model.Weighing
import com.zevoralabs.otto.data.model.WeighingStatus
import com.zevoralabs.otto.ui.components.Art
import com.zevoralabs.otto.ui.components.ArtPiece
import com.zevoralabs.otto.ui.help.HelpButton
import com.zevoralabs.otto.ui.components.Avatar
import com.zevoralabs.otto.ui.components.CardHeading
import com.zevoralabs.otto.ui.components.Chips
import com.zevoralabs.otto.ui.components.Disclosure
import com.zevoralabs.otto.ui.components.EmptyState
import com.zevoralabs.otto.ui.components.FigureWeight
import com.zevoralabs.otto.ui.components.ListRow
import com.zevoralabs.otto.ui.components.LoadState
import com.zevoralabs.otto.ui.components.LoadingBox
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.PrimaryButton
import com.zevoralabs.otto.ui.components.ScreenPadding
import com.zevoralabs.otto.ui.components.ScreenTitle
import com.zevoralabs.otto.ui.components.SecondaryButton
import com.zevoralabs.otto.ui.components.SimulatedTag
import com.zevoralabs.otto.ui.components.StatusDot
import com.zevoralabs.otto.ui.components.Weight
import com.zevoralabs.otto.ui.components.WeighingStatus
import com.zevoralabs.otto.ui.components.WeighingThumb
import com.zevoralabs.otto.ui.components.lotTitle
import com.zevoralabs.otto.ui.nav.LocalContainer
import com.zevoralabs.otto.ui.papers.EwayWarningStage
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoShapes
import com.zevoralabs.otto.ui.theme.OttoType
import kotlinx.coroutines.delay

@Composable
fun WeighScreen(initialLotId: String?, onClose: () -> Unit) {
    val container = LocalContainer.current
    val vm: WeighViewModel = viewModel { WeighViewModel(container, initialLotId) }

    when (val stage = vm.stage) {
        WeighStage.Choose -> {
            BackHandler(onBack = onClose)
            ChooseStage(vm, onClose)
        }
        WeighStage.Camera -> {
            BackHandler(onBack = vm::backToChoose)
            CameraStage(vm.reader, stringResource(R.string.weigh_title), vm::backToChoose, vm::onCaptured)
        }
        WeighStage.SlipCamera -> {
            BackHandler(onBack = vm::backToChoose)
            CameraStage(vm.reader, stringResource(R.string.touch_slip_title), vm::backToChoose, vm::onSlipCaptured)
        }
        WeighStage.Sending -> SendingStage()
        is WeighStage.EwayWarning -> {
            BackHandler(onBack = vm::cancelAfterWarning)
            EwayWarningStage(stage.result, onSaveAnyway = vm::saveAnyway, onCancel = vm::cancelAfterWarning)
        }
        is WeighStage.Result -> {
            BackHandler(onBack = onClose)
            ResultStage(vm, stage, onClose)
        }
    }
}

@Composable
private fun ChooseStage(vm: WeighViewModel, onClose: () -> Unit) {
    Column(Modifier.fillMaxSize().background(OttoColors.Ground)) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
            ScreenTitle(stringResource(R.string.weigh_title), onBack = onClose, action = { HelpButton(R.string.help_weigh) })
            Column(Modifier.padding(horizontal = ScreenPadding), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                OttoCard {
                    CardHeading(stringResource(R.string.weigh_choose_step))
                    Spacer(Modifier.height(12.dp))
                    Chips(
                        options = listOf(
                            WeighStep.GIVE to stringResource(R.string.step_give),
                            WeighStep.TAKE_BACK_PIECE to stringResource(R.string.step_take_back),
                            WeighStep.TAKE_BACK_SCRAP to stringResource(R.string.step_take_scrap),
                            WeighStep.DELIVER to stringResource(R.string.step_deliver),
                            WeighStep.METAL_IN to stringResource(R.string.step_metal_in),
                        ),
                        selected = vm.step,
                        onSelect = { vm.step = it },
                    )
                }
                OttoCard {
                    CardHeading(stringResource(R.string.weigh_choose_lot))
                    Spacer(Modifier.height(4.dp))
                    when (val s = vm.lots) {
                        LoadState.Loading -> LoadingBox()
                        is LoadState.Failed -> EmptyState(s.message.asString())
                        is LoadState.Ready -> {
                            if (s.value.isEmpty()) EmptyState(stringResource(R.string.lots_empty))
                            s.value.forEach { lot -> LotChoice(lot, lot.id == vm.lotId) { vm.lotId = lot.id } }
                        }
                    }
                }
                // After the lot, not above it: choosing a lot must not push the list (and the row just tapped) down.
                if (vm.selectedLot != null) TouchCard(vm)
                Spacer(Modifier.height(8.dp))
            }
        }
        Column(Modifier.padding(horizontal = ScreenPadding, vertical = 12.dp).navigationBarsPadding()) {
            PrimaryButton(
                stringResource(R.string.weigh_open_camera),
                onClick = vm::openCamera,
                icon = R.drawable.ic_camera,
                enabled = vm.canWeigh,
            )
        }
    }
}

@Composable
private fun LotChoice(lot: Lot, selected: Boolean, onClick: () -> Unit) {
    ListRow(
        title = lotTitle(lot.ref, lot.item),
        note = lot.karigar.name,
        leading = { Avatar(lot.karigar.name) },
        selected = selected,
        onClick = onClick,
    )
}

@Composable
private fun SendingStage() {
    Column(
        Modifier.fillMaxSize().background(OttoColors.Ground),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        CircularProgressIndicator(color = OttoColors.Ink, strokeWidth = 2.dp)
        Spacer(Modifier.height(16.dp))
        Text(stringResource(R.string.weigh_sending), style = OttoType.Body)
    }
}

@Composable
private fun ResultStage(vm: WeighViewModel, stage: WeighStage.Result, onClose: () -> Unit) {
    val repo = LocalContainer.current.repository
    val local by remember(stage.clientId) { repo.observeWeighing(stage.clientId) }.collectAsState(initial = null)
    val weighing = local?.weighing

    // Live status: while the other side has not answered, ask the API every few seconds.
    LaunchedEffect(weighing?.id, weighing?.status) {
        val w = weighing ?: return@LaunchedEffect
        while (w.status == WeighingStatus.PENDING) {
            delay(4_000)
            runCatching { repo.refreshWeighing(w.id) }
        }
    }

    val lot = vm.selectedLot
    val pieceBack = weighing != null && weighing.status != WeighingStatus.BLOCKED &&
        weighing.direction == Direction.RETURN && weighing.kind == Kind.PIECE
    Column(Modifier.fillMaxSize().background(OttoColors.Ground)) {
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).statusBarsPadding().padding(horizontal = ScreenPadding, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            when {
                local == null -> LoadingBox()
                stage.refusedReason != null || local?.queueState == QueueState.FAILED ->
                    Headline(stringResource(R.string.result_refused_title), stage.refusedReason ?: local?.lastError)
                weighing == null -> {
                    Headline(stringResource(R.string.result_queued_title), stringResource(R.string.result_queued_body))
                    WeighingStatus(null, QueueState.WAITING)
                }
                weighing.status == WeighingStatus.BLOCKED -> BlockedBody(weighing)
                else -> PassedBody(weighing, lot)
            }
            // The handover: the other side said OK, so this weighing is locked for good.
            if (weighing?.status == WeighingStatus.LOCKED) Art(ArtPiece.Handover, Modifier.align(Alignment.CenterHorizontally))
            local?.let { Photo(it, stage.usedDemoReading) }
        }
        Column(
            Modifier.padding(horizontal = ScreenPadding, vertical = 12.dp).navigationBarsPadding(),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            when {
                weighing?.status == WeighingStatus.BLOCKED -> {
                    PrimaryButton(stringResource(R.string.result_retake), onClick = vm::retake, icon = R.drawable.ic_camera)
                    SecondaryButton(stringResource(R.string.result_done), onClose, Modifier.fillMaxWidth())
                }
                pieceBack -> {
                    // Take back is piece first, then scrap; confirming the scrap closes the lot.
                    PrimaryButton(stringResource(R.string.result_next_scrap), onClick = vm::weighScrapNext, icon = R.drawable.ic_camera)
                    SecondaryButton(stringResource(R.string.result_done), onClose, Modifier.fillMaxWidth())
                }
                else -> PrimaryButton(stringResource(R.string.result_done), onClick = onClose)
            }
        }
    }
}

@Composable
private fun Headline(title: String, note: String?) {
    Column {
        Text(title, style = OttoType.Title)
        if (!note.isNullOrBlank()) {
            Spacer(Modifier.height(4.dp))
            Text(note, style = OttoType.Body.copy(color = OttoColors.Ink2))
        }
    }
}

@Composable
private fun PassedBody(w: Weighing, lot: Lot?) {
    val warnings = w.allFindings.filter { it.severity == "warn" }
    OttoCard {
        Text(
            if (warnings.isEmpty()) stringResource(R.string.result_passed_title) else stringResource(R.string.result_warning_title),
            style = OttoType.Note,
        )
        FigureWeight(w.weight)
        Spacer(Modifier.height(8.dp))
        val who = lot?.karigar?.name
        val line = when (w.status) {
            WeighingStatus.LOCKED -> if (who != null) stringResource(R.string.result_locked_by, who) else stringResource(R.string.result_locked)
            WeighingStatus.DISPUTED -> stringResource(R.string.result_disputed)
            else -> if (who != null && (w.direction == Direction.ISSUE || w.direction == Direction.RETURN)) {
                stringResource(R.string.result_passed_to, who)
            } else {
                stringResource(R.string.result_passed)
            }
        }
        Text(line, style = OttoType.Body)
        Spacer(Modifier.height(8.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            WeighingStatus(w.status)
            if (w.simulated) {
                Spacer(Modifier.width(12.dp))
                SimulatedTag()
            }
        }
    }
    if (warnings.isNotEmpty()) FindingCard(warnings, OttoColors.Watch)
    TouchAndStones(w)
    Readings(w)
}

@Composable
private fun BlockedBody(w: Weighing) {
    val blocks = w.allFindings.filter { it.severity == "block" }.ifEmpty { w.allFindings }
    Headline(stringResource(R.string.result_blocked_title), stringResource(R.string.result_blocked_body))
    FindingCard(blocks, OttoColors.Bad)
    Readings(w)
}

/** The reasons in plain words, from the translation files by code; the API's own text behind "Why?". */
@Composable
private fun FindingCard(findings: List<Finding>, color: androidx.compose.ui.graphics.Color) {
    OttoCard {
        findings.forEachIndexed { i, f ->
            if (i > 0) Spacer(Modifier.height(12.dp))
            Row(verticalAlignment = Alignment.Top) {
                androidx.compose.foundation.layout.Box(
                    Modifier.padding(top = 8.dp).size(8.dp).clip(androidx.compose.foundation.shape.CircleShape).background(color),
                )
                Spacer(Modifier.width(12.dp))
                Text(findingText(f), style = OttoType.BodyStrong)
            }
        }
        val messages = findings.mapNotNull { it.message.ifBlank { null } }
        if (messages.isNotEmpty()) {
            Disclosure(stringResource(R.string.why)) {
                messages.forEach { Text(it, style = OttoType.Note) }
            }
        }
    }
}

@Composable
fun findingText(f: Finding): String = when (f.code) {
    "READINGS_DISAGREE" -> stringResource(R.string.finding_readings_disagree)
    "PHONE_READING_UNREADABLE" -> stringResource(R.string.finding_phone_unreadable)
    "CLOUD_READING_UNREADABLE" -> stringResource(R.string.finding_cloud_unreadable)
    "READING_MISSING" -> stringResource(R.string.finding_reading_missing)
    "SINGLE_READING" -> stringResource(R.string.finding_single_reading)
    "ZERO_WEIGHT" -> stringResource(R.string.finding_zero_weight)
    "OVER_CAPACITY" -> stringResource(R.string.finding_over_capacity)
    "PHOTO_REUSED" -> stringResource(R.string.finding_photo_reused)
    "PHOTO_STALE" -> stringResource(R.string.finding_photo_stale)
    "PHOTO_FROM_FUTURE" -> stringResource(R.string.finding_photo_future)
    "LOT_CLOSED" -> stringResource(R.string.finding_lot_closed)
    "WRONG_STEP" -> stringResource(R.string.finding_wrong_step)
    "RETURN_EXCEEDS_ISSUED" -> stringResource(R.string.finding_return_exceeds)
    "OUTSIDE_SCALE_GAP" -> stringResource(R.string.finding_outside_gap)
    "TOUCH_BELOW_ISSUE" -> stringResource(R.string.finding_touch_below)
    "STONES_EXCEED_GROSS" -> stringResource(R.string.finding_stones_exceed_gross)
    "STONES_EXCEED_ISSUED" -> stringResource(R.string.finding_stones_exceed_issued)
    else -> f.message.ifBlank { f.code }
}

/** The two readings side by side, raw, exactly as each side read them. */
@Composable
private fun Readings(w: Weighing) {
    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        ReadingTile(stringResource(R.string.result_phone_reading), w.phoneReading, simulated = false, modifier = Modifier.weight(1f).fillMaxHeight())
        ReadingTile(stringResource(R.string.result_cloud_reading), w.cloudReading, simulated = w.cloud?.simulated == true, modifier = Modifier.weight(1f).fillMaxHeight())
    }
}

@Composable
private fun ReadingTile(label: String, raw: String?, simulated: Boolean, modifier: Modifier) {
    Column(modifier.clip(OttoShapes.Card).background(OttoColors.Surface).padding(18.dp)) {
        Text(label, style = OttoType.Note)
        Spacer(Modifier.height(4.dp))
        val text = raw?.ifBlank { null }?.replace('\n', ' ')
        if (text != null && Regex("^-?\\d+(\\.\\d+)?$").matches(text.trim())) {
            Weight(text, style = OttoType.Heading)
        } else {
            Text(text ?: stringResource(R.string.not_read), style = OttoType.Heading, color = if (text == null) OttoColors.Ink3 else OttoColors.Ink, maxLines = 2)
        }
        if (simulated) {
            Spacer(Modifier.height(6.dp))
            SimulatedTag()
        }
    }
}

@Composable
private fun Photo(local: LocalWeighing, usedDemo: Boolean) {
    OttoCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
            WeighingThumb(local.weighing?.photoUrl, local.photoPath, size = 64.dp)
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(lotTitle(local.lotLabel.substringBefore(" · "), local.lotLabel.substringAfter(" · ")), style = OttoType.BodyStrong)
                local.weighing?.id?.let { Text(stringResource(R.string.result_reference, it), style = OttoType.Small) }
            }
        }
        if (usedDemo) {
            Spacer(Modifier.height(10.dp))
            Text(stringResource(R.string.weigh_demo_reading), style = OttoType.Small)
        }
    }
}
