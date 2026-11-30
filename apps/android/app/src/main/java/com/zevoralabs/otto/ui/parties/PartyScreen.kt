package com.zevoralabs.otto.ui.parties

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.OttoRepository
import com.zevoralabs.otto.data.model.AwayPeriod
import com.zevoralabs.otto.data.model.AwayStatus
import com.zevoralabs.otto.data.model.Party
import com.zevoralabs.otto.data.model.PartyType
import com.zevoralabs.otto.ui.components.CardHeading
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
import com.zevoralabs.otto.ui.components.StatusDot
import com.zevoralabs.otto.ui.components.TextAction
import com.zevoralabs.otto.ui.components.UiText
import com.zevoralabs.otto.ui.components.UpdatedNote
import com.zevoralabs.otto.ui.components.languageLabel
import com.zevoralabs.otto.ui.components.load
import com.zevoralabs.otto.ui.format.Dates
import com.zevoralabs.otto.ui.nav.LocalContainer
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoType
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

class PartyViewModel(private val repo: OttoRepository, private val partyId: String) : ViewModel() {
    var party by mutableStateOf<LoadState<Party>>(LoadState.Loading)
        private set
    var away by mutableStateOf<LoadState<List<AwayPeriod>>>(LoadState.Loading)
        private set
    var busy by mutableStateOf(false)
        private set
    var error by mutableStateOf<UiText?>(null)
        private set
    var notice by mutableStateOf<UiText?>(null)
        private set

    init {
        refresh()
    }

    fun refresh() {
        viewModelScope.launch { party = load { repo.party(partyId) } }
        viewModelScope.launch { away = load { repo.away(partyId) } }
    }

    private fun act(block: suspend () -> Unit) {
        viewModelScope.launch {
            busy = true
            error = null
            notice = null
            try {
                block()
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Exception) {
                error = UiText.of(e)
            } finally {
                busy = false
            }
        }
    }

    fun setVoiceReceipts(on: Boolean) = act {
        val updated = repo.setVoiceReceipts(partyId, on)
        val current = party
        if (current is LoadState.Ready) party = LoadState.Ready(updated, current.updatedAtMillis, current.fromCache)
    }

    /** The owner's entry waits for his tap; the Planner counts it only then. */
    fun propose(from: LocalDate, to: LocalDate, onDone: () -> Unit) = act {
        repo.proposeAway(partyId, from.toString(), to.toString())
        notice = UiText.Res(R.string.away_sent)
        away = load { repo.away(partyId) }
        onDone()
    }

    fun cancel(awayId: String) = act {
        repo.cancelAway(partyId, awayId)
        away = load { repo.away(partyId) }
    }
}

/** A person's page: what he holds, how his receipts come, and the days he is away. */
@Composable
fun PartyScreen(partyId: String, onBack: () -> Unit) {
    val container = LocalContainer.current
    val vm: PartyViewModel = viewModel(key = "party-$partyId") { PartyViewModel(container.repository, partyId) }

    Column(Modifier.fillMaxSize().background(OttoColors.Ground)) {
        when (val s = vm.party) {
            LoadState.Loading -> {
                ScreenTitle("", onBack = onBack)
                LoadingBox()
            }
            is LoadState.Failed -> {
                ScreenTitle("", onBack = onBack)
                EmptyState(s.message.asString(), actionLabel = stringResource(R.string.action_retry), onAction = vm::refresh)
            }
            is LoadState.Ready -> {
                val party = s.value
                val worker = party.type != PartyType.SHOP
                LazyColumn(
                    Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(bottom = 32.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    item { ScreenTitle(party.name, note = languageLabel(party.language), onBack = onBack) }
                    item {
                        OttoCard(Modifier.padding(horizontal = ScreenPadding)) {
                            Text(stringResource(R.string.party_gold_held), style = OttoType.Note)
                            Spacer(Modifier.height(4.dp))
                            FigureWeight(party.balance?.heldFine)
                        }
                    }
                    if (worker) {
                        item { AwayCard(vm, Modifier.padding(horizontal = ScreenPadding)) }
                        item { VoiceCard(party, vm, Modifier.padding(horizontal = ScreenPadding)) }
                    }
                    vm.error?.let { e -> item { Text(e.asString(), style = OttoType.Note.copy(color = OttoColors.Bad), modifier = Modifier.padding(horizontal = ScreenPadding)) } }
                    item { UpdatedNote(s) }
                }
            }
        }
    }
}

@Composable
private fun VoiceCard(party: Party, vm: PartyViewModel, modifier: Modifier) {
    OttoCard(modifier) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.party_voice_title), style = OttoType.BodyStrong)
                Spacer(Modifier.height(2.dp))
                Text(stringResource(R.string.party_voice_note), style = OttoType.Note)
            }
            Spacer(Modifier.width(12.dp))
            Switch(
                checked = party.voiceReceipts,
                onCheckedChange = { vm.setVoiceReceipts(it) },
                enabled = !vm.busy,
                colors = SwitchDefaults.colors(
                    checkedThumbColor = OttoColors.Surface,
                    checkedTrackColor = OttoColors.Gold,
                    checkedBorderColor = Color.Transparent,
                    uncheckedThumbColor = OttoColors.Surface,
                    uncheckedTrackColor = OttoColors.Surface3,
                    uncheckedBorderColor = Color.Transparent,
                ),
            )
        }
    }
}

/** Only "away" and the dates: there is no reason anywhere, so none can be shown. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AwayCard(vm: PartyViewModel, modifier: Modifier) {
    var adding by rememberSaveable { mutableStateOf(false) }
    var from by rememberSaveable { mutableStateOf<String?>(null) }
    var to by rememberSaveable { mutableStateOf<String?>(null) }
    var picking by rememberSaveable { mutableStateOf<String?>(null) }

    OttoCard(modifier) {
        CardHeading(stringResource(R.string.away_title))
        when (val s = vm.away) {
            LoadState.Loading -> LoadingBox()
            is LoadState.Failed -> Text(s.message.asString(), style = OttoType.Note)
            is LoadState.Ready -> {
                if (s.value.isEmpty()) EmptyState(stringResource(R.string.away_empty))
                s.value.forEach { a -> AwayRow(a, enabled = !vm.busy, onCancel = { vm.cancel(a.id) }) }
            }
        }
        vm.notice?.let { Text(it.asString(), style = OttoType.Note.copy(color = OttoColors.Good), modifier = Modifier.padding(top = 8.dp)) }
        Spacer(Modifier.height(12.dp))
        if (!adding) {
            SecondaryButton(stringResource(R.string.away_add), onClick = { adding = true }, modifier = Modifier.fillMaxWidth())
        } else {
            ListRow(
                title = stringResource(R.string.away_first_day),
                note = from?.let { Dates.day(it) } ?: stringResource(R.string.away_pick),
                onClick = { picking = "from" },
            )
            ListRow(
                title = stringResource(R.string.away_last_day),
                note = to?.let { Dates.day(it) } ?: stringResource(R.string.away_pick),
                onClick = { picking = "to" },
            )
            Text(stringResource(R.string.away_private), style = OttoType.Note, modifier = Modifier.padding(vertical = 8.dp))
            val f = from
            val t = to
            PrimaryButton(
                stringResource(R.string.away_save),
                onClick = {
                    if (f != null && t != null) vm.propose(LocalDate.parse(f), LocalDate.parse(t)) { adding = false; from = null; to = null }
                },
                enabled = f != null && t != null && t >= f,
                loading = vm.busy,
            )
            TextAction(stringResource(R.string.action_cancel), { adding = false; from = null; to = null }, Modifier.align(Alignment.CenterHorizontally))
        }
    }

    picking?.let { which ->
        val today = LocalDate.now()
        val earliest = (if (which == "to") from?.let(LocalDate::parse) else null) ?: today
        val initial = (if (which == "from") from else to)?.let(LocalDate::parse) ?: earliest
        val state = rememberDatePickerState(
            initialSelectedDateMillis = initial.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli(),
            selectableDates = object : SelectableDates {
                override fun isSelectableDate(utcTimeMillis: Long): Boolean =
                    !Instant.ofEpochMilli(utcTimeMillis).atZone(ZoneOffset.UTC).toLocalDate().isBefore(earliest)
            },
        )
        DatePickerDialog(
            onDismissRequest = { picking = null },
            confirmButton = {
                TextAction(stringResource(R.string.action_done), {
                    state.selectedDateMillis?.let { ms ->
                        val day = Instant.ofEpochMilli(ms).atZone(ZoneOffset.UTC).toLocalDate().toString()
                        if (which == "from") {
                            from = day
                            to?.let { if (it < day) to = null }
                        } else {
                            to = day
                        }
                    }
                    picking = null
                })
            },
            dismissButton = { TextAction(stringResource(R.string.action_cancel), { picking = null }) },
        ) {
            DatePicker(state)
        }
    }
}

@Composable
private fun AwayRow(a: AwayPeriod, enabled: Boolean, onCancel: () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(stringResource(R.string.away_range, Dates.day(a.from), Dates.day(a.to)), style = OttoType.BodyStrong)
            Spacer(Modifier.height(2.dp))
            Text(
                stringResource(R.string.away_days, a.days.toString()) + " · " +
                    stringResource(if (a.setBy == "owner") R.string.away_set_by_you else R.string.away_set_by_him),
                style = OttoType.Note,
            )
            Spacer(Modifier.height(4.dp))
            if (a.status == AwayStatus.PROPOSED) StatusDot(OttoColors.Watch, stringResource(R.string.away_waiting))
            else StatusDot(OttoColors.Good, stringResource(R.string.away_confirmed))
        }
        // He set his own dates; only he can take them off, from his page.
        if (a.setBy == "owner") TextAction(stringResource(R.string.away_take_off), onCancel, enabled = enabled)
    }
}
