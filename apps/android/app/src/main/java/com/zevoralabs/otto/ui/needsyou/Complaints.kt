package com.zevoralabs.otto.ui.needsyou

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.BottomSheetDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.OttoRepository
import com.zevoralabs.otto.data.model.GrievanceVia
import com.zevoralabs.otto.data.model.OwnerGrievance
import com.zevoralabs.otto.ui.components.Avatar
import com.zevoralabs.otto.ui.components.CardHeading
import com.zevoralabs.otto.ui.components.EmptyState
import com.zevoralabs.otto.ui.components.LoadState
import com.zevoralabs.otto.ui.components.LoadingBox
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.OttoField
import com.zevoralabs.otto.ui.components.PrimaryButton
import com.zevoralabs.otto.ui.components.ScreenPadding
import com.zevoralabs.otto.ui.components.StatusDot
import com.zevoralabs.otto.ui.components.TextAction
import com.zevoralabs.otto.ui.components.UiText
import com.zevoralabs.otto.ui.components.VoiceNotePlayer
import com.zevoralabs.otto.ui.components.load
import com.zevoralabs.otto.ui.format.Dates
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoShapes
import com.zevoralabs.otto.ui.theme.OttoType
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.launch

/** Open complaints (GET /grievances?status=open) and the answer being written. */
class ComplaintsViewModel(private val repo: OttoRepository) : ViewModel() {
    var state by mutableStateOf<LoadState<List<OwnerGrievance>>>(LoadState.Loading)
        private set
    var refreshing by mutableStateOf(false)
        private set

    /** The complaint whose answer sheet is open. */
    var answering by mutableStateOf<OwnerGrievance?>(null)
        private set
    var draft by mutableStateOf("")
    var showErrors by mutableStateOf(false)
        private set
    var sending by mutableStateOf(false)
        private set
    var sendError by mutableStateOf<UiText?>(null)
        private set
    val messages = MutableSharedFlow<UiText>(extraBufferCapacity = 4)

    /** Same bounds as POST /grievances/:id/answer. */
    val draftOk get() = draft.trim().length in 2..1000

    init {
        refresh()
    }

    fun refresh(pulled: Boolean = false) {
        viewModelScope.launch {
            refreshing = pulled
            state = load { repo.openGrievances() }
            refreshing = false
        }
    }

    fun open(grievance: OwnerGrievance) {
        answering = grievance
        draft = ""
        showErrors = false
        sendError = null
    }

    fun close() {
        answering = null
    }

    fun send() {
        val grievance = answering ?: return
        showErrors = true
        if (!draftOk || sending) return
        viewModelScope.launch {
            sending = true
            sendError = null
            try {
                repo.answerGrievance(grievance.id, draft)
                if (answering?.id == grievance.id) answering = null
                messages.emit(UiText.Res(R.string.complaint_answered, listOf(grievance.party?.name.orEmpty())))
                state = load { repo.openGrievances() }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                // In the sheet if it is still open, otherwise as a message.
                if (answering?.id == grievance.id) sendError = UiText.of(e) else messages.emit(UiText.of(e))
            } finally {
                sending = false
            }
        }
    }
}

/** The Complaints part of Needs you: who, their words, how it came, and the answer-by clock. */
@Composable
fun ComplaintsCard(vm: ComplaintsViewModel, modifier: Modifier = Modifier) {
    OttoCard(modifier) {
        CardHeading(stringResource(R.string.complaints_title))
        when (val s = vm.state) {
            LoadState.Loading -> LoadingBox()
            is LoadState.Failed -> EmptyState(s.message.asString(), actionLabel = stringResource(R.string.action_retry), onAction = { vm.refresh() })
            is LoadState.Ready -> {
                if (s.value.isEmpty()) EmptyState(stringResource(R.string.complaints_empty))
                s.value.forEach { grievance -> Complaint(grievance, onAnswer = { vm.open(grievance) }) }
            }
        }
    }
}

@Composable
private fun Complaint(grievance: OwnerGrievance, onAnswer: () -> Unit) {
    val name = grievance.party?.name.orEmpty()
    Column(Modifier.fillMaxWidth().padding(top = 16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Avatar(name)
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(name, style = OttoType.BodyStrong)
                Text(viaLabel(grievance.via) + " · " + Dates.dayTime(grievance.raisedAt), style = OttoType.Note)
            }
            TextAction(stringResource(R.string.complaint_answer), onAnswer)
        }
        Spacer(Modifier.height(10.dp))
        TheirWords(grievance.text)
        Spacer(Modifier.height(10.dp))
        AnswerClock(grievance)
    }
}

/** Their words exactly as they sent them, on a step of tone. */
@Composable
private fun TheirWords(text: String) {
    Text(
        text,
        style = OttoType.Body,
        modifier = Modifier
            .fillMaxWidth()
            .clip(OttoShapes.Row)
            .background(OttoColors.Surface2)
            .padding(16.dp),
    )
}

/** "Answer by 20 Feb · 80 days left"; late in the bad colour, due soon in watch. */
@Composable
private fun AnswerClock(grievance: OwnerGrievance, modifier: Modifier = Modifier) {
    val by = stringResource(R.string.complaint_answer_by, Dates.dayShort(grievance.dueDate))
    if (grievance.overdue) {
        val late = -grievance.daysLeft
        StatusDot(OttoColors.Bad, pluralStringResource(R.plurals.complaint_days_late, late, late.toString()) + " · " + by, modifier)
    } else {
        val left = grievance.daysLeft
        val color = if (left <= DUE_SOON_DAYS) OttoColors.Watch else OttoColors.Good
        StatusDot(color, by + " · " + pluralStringResource(R.plurals.complaint_days_left, left, left.toString()), modifier)
    }
}

/** Two weeks before the 90-day limit the dot turns to watch. */
private const val DUE_SOON_DAYS = 14

@Composable
private fun viaLabel(via: String): String = when (via) {
    GrievanceVia.WHATSAPP -> stringResource(R.string.complaint_via_whatsapp)
    GrievanceVia.VOICE -> stringResource(R.string.complaint_via_voice)
    GrievanceVia.IN_PERSON -> stringResource(R.string.complaint_via_in_person)
    GrievanceVia.LINK -> stringResource(R.string.complaint_via_link)
    else -> via
}

/** A sheet with their words, a text field and Send answer (POST /grievances/:id/answer). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AnswerSheet(vm: ComplaintsViewModel) {
    val grievance = vm.answering ?: return
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    ModalBottomSheet(
        onDismissRequest = { vm.close() },
        sheetState = sheet,
        shape = RoundedCornerShape(topStart = 20.dp, topEnd = 20.dp),
        containerColor = OttoColors.Surface,
        tonalElevation = 0.dp,
        dragHandle = { BottomSheetDefaults.DragHandle(color = OttoColors.Surface3) },
    ) {
        Column(
            Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = ScreenPadding)
                .padding(bottom = 16.dp)
                .navigationBarsPadding(),
        ) {
            Text(stringResource(R.string.complaint_answer_title, grievance.party?.name.orEmpty()), style = OttoType.Title)
            Spacer(Modifier.height(12.dp))
            val audio = grievance.audioUrl
            if (audio.isNullOrBlank()) {
                TheirWords(grievance.text)
            } else {
                // Their voice first; what the speech model heard under it, which may be wrong.
                VoiceNotePlayer(audio)
                if (grievance.text.isNotBlank()) {
                    Spacer(Modifier.height(12.dp))
                    Text(stringResource(R.string.voice_heard), style = OttoType.Note)
                    Spacer(Modifier.height(6.dp))
                    TheirWords(grievance.text)
                }
            }
            Spacer(Modifier.height(16.dp))
            OttoField(
                vm.draft, { vm.draft = it }, stringResource(R.string.complaint_answer_label),
                singleLine = false,
                error = if (vm.showErrors && !vm.draftOk) stringResource(R.string.complaint_answer_short) else null,
            )
            vm.sendError?.let {
                Spacer(Modifier.height(8.dp))
                Text(it.asString(), style = OttoType.Note.copy(color = OttoColors.Bad))
            }
            Spacer(Modifier.height(16.dp))
            PrimaryButton(stringResource(R.string.complaint_answer_send), onClick = { vm.send() }, loading = vm.sending)
        }
    }
}
