package com.zevoralabs.otto.ui.signin

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zevoralabs.otto.BuildConfig
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.OttoRepository
import com.zevoralabs.otto.data.settings.SettingsStore
import com.zevoralabs.otto.ui.components.TextAction
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.OttoField
import com.zevoralabs.otto.ui.components.PrimaryButton
import com.zevoralabs.otto.ui.components.UiText
import com.zevoralabs.otto.ui.nav.LocalContainer
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoType
import kotlinx.coroutines.launch

class SignInViewModel(private val repo: OttoRepository) : ViewModel() {
    var phone by mutableStateOf("+91")
    var password by mutableStateOf("")
    var busy by mutableStateOf(false)
        private set
    var error by mutableStateOf<UiText?>(null)
        private set

    fun signIn(onDone: () -> Unit) = run(onDone) { repo.signIn(phone, password) }

    fun signInDemo(onDone: () -> Unit) = run(onDone) { repo.signInDemo() }

    private fun run(onDone: () -> Unit, block: suspend () -> Unit) {
        if (busy) return
        viewModelScope.launch {
            busy = true
            error = null
            try {
                block()
                onDone()
            } catch (e: Exception) {
                error = UiText.of(e)
            } finally {
                busy = false
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun SignInScreen(onSignedIn: () -> Unit) {
    val container = LocalContainer.current
    val vm: SignInViewModel = viewModel { SignInViewModel(container.repository) }
    val settings by container.settings.settings.collectAsStateWithLifecycle()
    var showServer by remember { mutableStateOf(false) }

    Box(
        Modifier
            .fillMaxSize()
            .background(OttoColors.Ground)
            .statusBarsPadding()
            .imePadding(),
        contentAlignment = Alignment.Center,
    ) {
        Column(
            Modifier
                .widthIn(max = 480.dp)
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            // Long-press the mark for the server setting (local testing).
            Box(
                Modifier
                    .size(80.dp)
                    .clip(CircleShape)
                    .background(OttoColors.Surface)
                    .combinedClickable(onClick = {}, onLongClick = { showServer = true }),
                contentAlignment = Alignment.Center,
            ) {
                Icon(painterResource(R.drawable.ic_scale), contentDescription = stringResource(R.string.app_name), tint = OttoColors.Ink, modifier = Modifier.size(40.dp))
            }
            Spacer(Modifier.height(20.dp))
            Text(stringResource(R.string.app_name), style = OttoType.Figure)
            Spacer(Modifier.height(4.dp))
            Text(stringResource(R.string.signin_subtitle), style = OttoType.Body.copy(color = OttoColors.Ink2), textAlign = TextAlign.Center)
            Spacer(Modifier.height(32.dp))
            OttoCard {
                OttoField(vm.phone, { vm.phone = it }, stringResource(R.string.signin_phone), keyboardType = KeyboardType.Phone)
                Spacer(Modifier.height(12.dp))
                OttoField(vm.password, { vm.password = it }, stringResource(R.string.signin_password), keyboardType = KeyboardType.Password, password = true)
                vm.error?.let {
                    Spacer(Modifier.height(10.dp))
                    Text(stringResource(R.string.signin_error, it.asString()), style = OttoType.Note.copy(color = OttoColors.Bad))
                }
                Spacer(Modifier.height(20.dp))
                PrimaryButton(stringResource(R.string.signin_button), onClick = { vm.signIn(onSignedIn) }, loading = vm.busy)
            }
            Spacer(Modifier.height(16.dp))
            Text(
                if (settings.useFake) stringResource(R.string.signin_fake_note) else stringResource(R.string.signin_server_hint),
                style = OttoType.Small,
                textAlign = TextAlign.Center,
            )
            if (BuildConfig.DEBUG) {
                TextAction(stringResource(R.string.signin_demo), { vm.signInDemo(onSignedIn) })
            }
        }
    }

    if (showServer) ServerDialog(container.settings, container.repository, settings.baseUrl, settings.useFake) { showServer = false }
}

@Composable
fun ServerDialog(store: SettingsStore, repo: OttoRepository, currentUrl: String, useFake: Boolean, onDismiss: () -> Unit) {
    val scope = rememberCoroutineScope()
    var url by remember { mutableStateOf(currentUrl) }
    var fake by remember { mutableStateOf(useFake) }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = OttoColors.Surface,
        title = { Text(stringResource(R.string.server_dialog_title), style = OttoType.Title) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OttoField(url, { url = it }, stringResource(R.string.settings_server), keyboardType = KeyboardType.Uri)
                if (BuildConfig.DEBUG) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(stringResource(R.string.settings_fake_api), Modifier.weight(1f))
                        Switch(fake, { fake = it }, colors = SwitchDefaults.colors(checkedTrackColor = OttoColors.Ink))
                    }
                    if (fake != useFake) {
                        Text(stringResource(R.string.server_dialog_clears), style = OttoType.Note)
                    }
                }
            }
        },
        confirmButton = {
            TextAction(stringResource(R.string.action_save), {
                scope.launch {
                    store.setBaseUrl(url)
                    // Same path as Settings: clears this phone's data from the other source.
                    repo.switchDataSource(fake)
                    onDismiss()
                }
            })
        },
        dismissButton = { TextAction(stringResource(R.string.action_cancel), onDismiss) },
    )
}
