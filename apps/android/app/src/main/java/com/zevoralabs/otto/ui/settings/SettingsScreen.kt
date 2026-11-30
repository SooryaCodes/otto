package com.zevoralabs.otto.ui.settings

import androidx.appcompat.app.AppCompatDelegate
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.core.os.LocaleListCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zevoralabs.otto.BuildConfig
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.queue.DrainResult
import com.zevoralabs.otto.data.settings.FakeScenario
import com.zevoralabs.otto.data.settings.ScaleProfile
import com.zevoralabs.otto.ui.components.OttoField
import com.zevoralabs.otto.ui.components.CardHeading
import com.zevoralabs.otto.ui.components.Chips
import com.zevoralabs.otto.ui.components.FieldLabel
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.ScreenTitle
import com.zevoralabs.otto.ui.components.SecondaryButton
import com.zevoralabs.otto.ui.components.ScreenPadding
import com.zevoralabs.otto.ui.components.languageLabel
import com.zevoralabs.otto.ui.nav.LocalContainer
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoType
import kotlinx.coroutines.launch

@Composable
fun SettingsScreen(onBack: () -> Unit) {
    val container = LocalContainer.current
    val store = container.settings
    val settings by store.settings.collectAsStateWithLifecycle()
    val waiting by container.repository.waitingCount.collectAsStateWithLifecycle(0)
    val scope = rememberCoroutineScope()

    var workshop by remember { mutableStateOf(settings.workshopName) }
    var url by remember { mutableStateOf(settings.baseUrl) }
    var capacity by remember { mutableStateOf(settings.scale.capacityGrams.toString()) }
    var demo by remember { mutableStateOf(settings.demoReading) }
    var sendNote by remember { mutableStateOf<String?>(null) }
    val currentLanguage = AppCompatDelegate.getApplicationLocales().toLanguageTags().substringBefore('-').ifBlank { "en" }

    Column(Modifier.fillMaxSize().background(OttoColors.Ground).imePadding()) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
            ScreenTitle(
                stringResource(R.string.settings_title),
                note = settings.userName.takeIf { it.isNotBlank() }?.let { stringResource(R.string.settings_signed_in_as, it) },
                onBack = onBack,
            )
            Column(Modifier.padding(horizontal = ScreenPadding), verticalArrangement = Arrangement.spacedBy(16.dp)) {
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
                    CardHeading(stringResource(R.string.settings_workshop))
                    Spacer(Modifier.height(10.dp))
                    OttoField(workshop, {
                        workshop = it
                        scope.launch { store.setWorkshopName(it) }
                    }, stringResource(R.string.party_name))
                }
                OttoCard {
                    CardHeading(stringResource(R.string.settings_scale))
                    FieldLabel(stringResource(R.string.settings_scale_decimals))
                    Chips(
                        options = listOf(3 to "0.001 g", 2 to "0.01 g"),
                        selected = settings.scale.decimals,
                        onSelect = { scope.launch { store.setScale(settings.scale.copy(decimals = it)) } },
                    )
                    Spacer(Modifier.height(10.dp))
                    OttoField(capacity, {
                        capacity = it
                        it.trim().toIntOrNull()?.let { g -> scope.launch { store.setScale(ScaleProfile(settings.scale.decimals, g)) } }
                    }, stringResource(R.string.settings_scale_capacity), keyboardType = KeyboardType.Number)
                    Text(stringResource(R.string.settings_scale_note), style = OttoType.Small, modifier = Modifier.padding(top = 6.dp))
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
                    }, modifier = Modifier.fillMaxWidth())
                    sendNote?.let { Text(stringResource(R.string.settings_send_later, it), style = OttoType.Small, modifier = Modifier.padding(top = 6.dp)) }
                }
                OttoCard {
                    CardHeading(stringResource(R.string.settings_server))
                    Spacer(Modifier.height(10.dp))
                    OttoField(url, {
                        url = it
                        scope.launch { store.setBaseUrl(it) }
                    }, stringResource(R.string.settings_server), keyboardType = KeyboardType.Uri)
                    Text(stringResource(R.string.settings_server_note), style = OttoType.Small, modifier = Modifier.padding(top = 6.dp))
                }
                if (BuildConfig.DEBUG) {
                    OttoCard {
                        CardHeading(stringResource(R.string.settings_developer))
                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 6.dp)) {
                            Text(stringResource(R.string.settings_fake_api), Modifier.weight(1f), style = OttoType.Body)
                            Switch(
                                settings.useFake,
                                { scope.launch { store.setUseFake(it) } },
                                colors = SwitchDefaults.colors(
                                    checkedTrackColor = OttoColors.Ink,
                                    checkedThumbColor = OttoColors.Surface,
                                    uncheckedTrackColor = OttoColors.Surface2,
                                    uncheckedBorderColor = OttoColors.Surface2,
                                    uncheckedThumbColor = OttoColors.Ink3,
                                ),
                            )
                        }
                        if (settings.useFake) {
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
                }
                Text(stringResource(R.string.settings_version, BuildConfig.VERSION_NAME), style = OttoType.Small, modifier = Modifier.padding(bottom = 8.dp))
            }
        }
        Column(Modifier.padding(horizontal = ScreenPadding, vertical = 12.dp).navigationBarsPadding()) {
            SecondaryButton(stringResource(R.string.settings_sign_out), onClick = { scope.launch { container.repository.signOut() } }, modifier = Modifier.fillMaxWidth())
        }
    }
}
