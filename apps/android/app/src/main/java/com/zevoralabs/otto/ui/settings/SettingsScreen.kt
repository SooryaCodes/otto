package com.zevoralabs.otto.ui.settings

import androidx.compose.ui.Alignment
import androidx.compose.foundation.layout.Row
import androidx.compose.runtime.LaunchedEffect
import com.zevoralabs.otto.ui.format.RateLabel
import com.zevoralabs.otto.data.papers.PaperRates
import androidx.appcompat.app.AppCompatDelegate
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.core.os.LocaleListCompat
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zevoralabs.otto.BuildConfig
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.OttoRepository
import com.zevoralabs.otto.data.api.OfflineException
import com.zevoralabs.otto.data.model.Workshop
import com.zevoralabs.otto.data.queue.DrainResult
import com.zevoralabs.otto.data.settings.AppSettings
import com.zevoralabs.otto.data.settings.FakeScenario
import com.zevoralabs.otto.data.settings.ScaleProfile
import com.zevoralabs.otto.ui.components.CardHeading
import com.zevoralabs.otto.ui.components.Chips
import com.zevoralabs.otto.ui.components.FieldLabel
import com.zevoralabs.otto.ui.components.LoadState
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.OttoField
import com.zevoralabs.otto.ui.components.PrimaryButton
import com.zevoralabs.otto.ui.components.ScreenPadding
import com.zevoralabs.otto.ui.components.ScreenTitle
import com.zevoralabs.otto.ui.components.SecondaryButton
import com.zevoralabs.otto.ui.components.StatusDot
import com.zevoralabs.otto.ui.components.TextAction
import com.zevoralabs.otto.ui.components.UiText
import com.zevoralabs.otto.ui.components.languageLabel
import com.zevoralabs.otto.ui.components.load
import com.zevoralabs.otto.ui.format.Dates
import com.zevoralabs.otto.ui.format.Units
import com.zevoralabs.otto.ui.nav.LocalContainer
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoType
import kotlinx.coroutines.launch

/**
 * The workshop's name and scale live on the API (GET and PATCH /workshop). The form starts from
 * the copy kept on the phone, then takes the API's values; Save sends both in one PATCH.
 */
class WorkshopViewModel(private val repo: OttoRepository, kept: AppSettings) : ViewModel() {
    var name by mutableStateOf(kept.workshopName)
    var decimals by mutableStateOf(kept.scale.decimals)
    var capacity by mutableStateOf(Units.mgToGramsText(kept.scale.capacityMg))

    var loaded by mutableStateOf<LoadState<Workshop>>(LoadState.Loading)
        private set
    var saving by mutableStateOf(false)
        private set
    var note by mutableStateOf<UiText?>(null)
        private set
    var noteIsError by mutableStateOf(false)
        private set
    var nameError by mutableStateOf(false)
        private set
    var capacityError by mutableStateOf(false)
        private set

    private var server: Workshop? = null

    /** True when the form differs from what the API last said. */
    val changed: Boolean
        get() = server?.let { w ->
            name.trim() != w.name || decimals != w.scale.decimals || Units.capacityToMg(capacity) != w.scale.capacityMg
        } ?: false

    init {
        refresh()
    }

    fun refresh() {
        viewModelScope.launch {
            val result = load { repo.workshop() }
            loaded = result
            if (result is LoadState.Ready) {
                server = result.value
                name = result.value.name
                decimals = result.value.scale.decimals
                capacity = Units.mgToGramsText(result.value.scale.capacityMg)
            }
        }
    }

    fun save() {
        if (saving) return
        val trimmed = name.trim()
        val mg = Units.capacityToMg(capacity)
        // Same limits as the API, so a typing slip is caught here, not as a server error.
        nameError = trimmed.length !in 2..80
        capacityError = mg == null || mg !in 1_000L..100_000_000L
        if (nameError || capacityError || mg == null) return
        viewModelScope.launch {
            saving = true
            note = null
            try {
                val saved = repo.saveWorkshop(trimmed, ScaleProfile(decimals, mg))
                server = saved
                name = saved.name
                note = UiText.Res(R.string.settings_saved)
                noteIsError = false
            } catch (e: OfflineException) {
                note = UiText.Res(R.string.settings_save_offline)
                noteIsError = true
            } catch (e: Exception) {
                note = UiText.of(e)
                noteIsError = true
            } finally {
                saving = false
            }
        }
    }
}

@Composable
fun SettingsScreen(onBack: () -> Unit) {
    val container = LocalContainer.current
    val store = container.settings
    val settings by store.settings.collectAsStateWithLifecycle()
    val waiting by container.repository.waitingCount.collectAsStateWithLifecycle(0)
    val scope = rememberCoroutineScope()
    val workshopVm: WorkshopViewModel = viewModel { WorkshopViewModel(container.repository, store.current) }

    var url by remember { mutableStateOf(settings.baseUrl) }
    var demo by remember { mutableStateOf(settings.demoReading) }
    var sendNote by remember { mutableStateOf<String?>(null) }
    var askSwitch by remember { mutableStateOf(false) }
    val currentLanguage = AppCompatDelegate.getApplicationLocales().toLanguageTags().substringBefore('-').ifBlank { "en" }

    Column(Modifier.fillMaxSize().background(OttoColors.Ground).imePadding()) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
            ScreenTitle(
                stringResource(R.string.settings_title),
                note = settings.userName.takeIf { it.isNotBlank() }?.let { stringResource(R.string.settings_signed_in_as, it) },
                onBack = onBack,
            )
            Column(Modifier.padding(horizontal = ScreenPadding), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                WorkshopCard(workshopVm, canEdit = settings.isOwner)
                RatesCard()
                OttoCard {
                    CardHeading(stringResource(R.string.settings_language))
                    Spacer(Modifier.height(10.dp))
                    Chips(
                        options = listOf("en", "ml", "hi", "bn", "ta").map { it to languageLabel(it) },
                        selected = currentLanguage,
                        onSelect = { AppCompatDelegate.setApplicationLocales(LocaleListCompat.forLanguageTags(it)) },
                    )
                }
                OttoCard {
                    CardHeading(stringResource(R.string.settings_queue_title))
                    Spacer(Modifier.height(6.dp))
                    Text(stringResource(R.string.settings_queue, waiting.toString()), style = OttoType.Body)
                    Spacer(Modifier.height(10.dp))
                    SecondaryButton(stringResource(R.string.settings_send_now), onClick = {
                        scope.launch {
                            val r = container.repository.sendWaitingNow()
                            sendNote = (r as? DrainResult.RetryLater)?.reason
                        }
                    }, modifier = Modifier.fillMaxWidth(), enabled = waiting > 0)
                    sendNote?.let { Text(stringResource(R.string.settings_send_later, it), style = OttoType.Small, modifier = Modifier.padding(top = 6.dp)) }
                }
                OttoCard {
                    CardHeading(stringResource(R.string.settings_server))
                    if (BuildConfig.ALLOW_SAMPLE) {
                        Spacer(Modifier.height(6.dp))
                        StatusDot(
                            if (settings.useFake) OttoColors.Ink3 else OttoColors.Good,
                            stringResource(if (settings.useFake) R.string.settings_source_fake else R.string.settings_source_real),
                        )
                    }
                    Spacer(Modifier.height(10.dp))
                    OttoField(url, {
                        url = it
                        scope.launch { store.setBaseUrl(it) }
                    }, stringResource(R.string.settings_server), keyboardType = KeyboardType.Uri)
                    // The emulator note is for developers only; owners never see it.
                    if (BuildConfig.DEBUG) Text(stringResource(R.string.settings_server_note), style = OttoType.Small, modifier = Modifier.padding(top = 6.dp))
                    if (BuildConfig.ALLOW_SAMPLE) {
                        Spacer(Modifier.height(12.dp))
                        SecondaryButton(
                            stringResource(if (settings.useFake) R.string.settings_switch_to_real else R.string.settings_switch_to_fake),
                            onClick = { askSwitch = true },
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
                if (BuildConfig.DEBUG && settings.useFake) {
                    OttoCard {
                        CardHeading(stringResource(R.string.settings_developer))
                        FieldLabel(stringResource(R.string.settings_fake_result))
                        Chips(
                            options = listOf(
                                FakeScenario.PASS to stringResource(R.string.fake_pass),
                                FakeScenario.BLOCK to stringResource(R.string.fake_block),
                                FakeScenario.WARN to stringResource(R.string.fake_warn),
                            ),
                            selected = settings.fakeScenario,
                            onSelect = { scope.launch { store.setFakeScenario(it) } },
                        )
                        Spacer(Modifier.height(10.dp))
                        OttoField(demo, {
                            demo = it
                            scope.launch { store.setDemoReading(it) }
                        }, stringResource(R.string.settings_demo_reading), keyboardType = KeyboardType.Decimal)
                    }
                }
                Text(stringResource(R.string.settings_version, BuildConfig.VERSION_NAME), style = OttoType.Small, modifier = Modifier.padding(bottom = 8.dp))
            }
        }
        Column(Modifier.padding(horizontal = ScreenPadding, vertical = 12.dp).navigationBarsPadding()) {
            SecondaryButton(stringResource(R.string.settings_sign_out), onClick = { scope.launch { container.repository.signOut() } }, modifier = Modifier.fillMaxWidth())
        }
    }

    if (askSwitch) {
        SwitchSourceDialog(
            toFake = !settings.useFake,
            waiting = waiting,
            onConfirm = {
                askSwitch = false
                // Clears this phone's data from the old source and signs out; navigation returns to Sign in.
                scope.launch { container.repository.switchDataSource(!settings.useFake) }
            },
            onDismiss = { askSwitch = false },
        )
    }
}

/** Name and scale, read from and saved to the API. Only the owner can change them. */
@Composable
private fun WorkshopCard(vm: WorkshopViewModel, canEdit: Boolean) {
    val loaded = vm.loaded
    OttoCard {
        CardHeading(stringResource(R.string.settings_workshop_title))
        Spacer(Modifier.height(10.dp))
        OttoField(
            vm.name,
            { vm.name = it },
            stringResource(R.string.settings_workshop),
            enabled = canEdit,
            error = if (vm.nameError) stringResource(R.string.settings_name_invalid) else null,
        )
        FieldLabel(stringResource(R.string.settings_scale_decimals))
        Chips(
            options = listOf(3 to "0.001 g", 2 to "0.01 g"),
            selected = vm.decimals,
            onSelect = { vm.decimals = it },
            enabled = canEdit,
        )
        Spacer(Modifier.height(10.dp))
        OttoField(
            vm.capacity,
            { vm.capacity = it },
            stringResource(R.string.settings_scale_capacity),
            keyboardType = KeyboardType.Decimal,
            enabled = canEdit,
            error = if (vm.capacityError) stringResource(R.string.field_invalid, "6000") else null,
        )
        Text(stringResource(R.string.settings_scale_note), style = OttoType.Small, modifier = Modifier.padding(top = 6.dp))
        when (loaded) {
            is LoadState.Ready -> if (loaded.fromCache) {
                Text(stringResource(R.string.offline_saved_at, Dates.updated(loaded.updatedAtMillis)), style = OttoType.Small, modifier = Modifier.padding(top = 4.dp))
            }
            is LoadState.Failed -> {
                Text(loaded.message.asString(), style = OttoType.Small.copy(color = OttoColors.Bad), modifier = Modifier.padding(top = 4.dp))
                TextAction(stringResource(R.string.action_retry), { vm.refresh() })
            }
            LoadState.Loading -> Unit
        }
        if (!canEdit) {
            Text(stringResource(R.string.settings_owner_only), style = OttoType.Small, modifier = Modifier.padding(top = 4.dp))
        } else {
            Spacer(Modifier.height(14.dp))
            PrimaryButton(
                stringResource(R.string.action_save),
                onClick = { vm.save() },
                enabled = vm.changed,
                loading = vm.saving,
            )
        }
        vm.note?.let {
            Text(
                it.asString(),
                style = OttoType.Small.copy(color = if (vm.noteIsError) OttoColors.Bad else OttoColors.Ink2),
                modifier = Modifier.padding(top = 8.dp),
            )
        }
    }
}

/** A short confirmation: switching clears this phone's data from the other source and signs out. */
@Composable
fun SwitchSourceDialog(toFake: Boolean, waiting: Int, onConfirm: () -> Unit, onDismiss: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = OttoColors.Surface,
        title = {
            Text(stringResource(if (toFake) R.string.source_to_fake_title else R.string.source_to_real_title), style = OttoType.Title)
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(stringResource(if (toFake) R.string.source_to_fake_body else R.string.source_to_real_body), style = OttoType.Body)
                if (waiting > 0) {
                    Text(stringResource(R.string.source_waiting_lost, waiting.toString()), style = OttoType.Note.copy(color = OttoColors.Bad))
                }
            }
        },
        confirmButton = { TextAction(stringResource(R.string.source_switch), onConfirm) },
        dismissButton = { TextAction(stringResource(R.string.action_cancel), onDismiss) },
    )
}

/**
 * Today's rate, as the owner set it on the web (Papers): each rate labelled from the purity it was
 * saved for, so a rate saved for 999 reads 24K, never a fixed 22K. Read only here.
 */
@Composable
private fun RatesCard() {
    val container = LocalContainer.current
    var rates by remember { mutableStateOf<PaperRates?>(null) }
    var failed by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        try {
            rates = container.papersApi().settings().rates
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            android.util.Log.w("OttoSettings", "Rates not loaded", e)
            failed = true
        }
    }
    OttoCard {
        CardHeading(stringResource(R.string.rate_title))
        Spacer(Modifier.height(8.dp))
        val r = rates
        if (r == null) {
            Text(if (failed) stringResource(R.string.rate_none) else "", style = OttoType.Note)
        } else {
            RateRow(stringResource(R.string.rate_gold, RateLabel.purity("gold", r.gold?.purityPpt ?: 916)), r.gold?.text)
            RateRow(stringResource(R.string.rate_silver, RateLabel.purity("silver", r.silver?.purityPpt ?: 999)), r.silver?.text)
        }
        Text(stringResource(R.string.rate_note), style = OttoType.Small, modifier = Modifier.padding(top = 6.dp))
    }
}

@Composable
private fun RateRow(label: String, value: String?) {
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = OttoType.Body.copy(color = OttoColors.Ink2), modifier = Modifier.weight(1f))
        Text(value ?: stringResource(R.string.rate_none), style = OttoType.BodyStrong, maxLines = 1)
    }
}
