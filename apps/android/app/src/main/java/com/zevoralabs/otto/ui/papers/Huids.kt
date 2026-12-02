package com.zevoralabs.otto.ui.papers

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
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
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zevoralabs.otto.AppContainer
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.Loaded
import com.zevoralabs.otto.data.papers.Huid
import com.zevoralabs.otto.data.papers.NewHuid
import com.zevoralabs.otto.data.papers.NewHuids
import com.zevoralabs.otto.ui.components.CardHeading
import com.zevoralabs.otto.ui.components.EmptyState
import com.zevoralabs.otto.ui.components.LoadState
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.OttoField
import com.zevoralabs.otto.ui.components.PrimaryButton
import com.zevoralabs.otto.ui.components.ScreenPadding
import com.zevoralabs.otto.ui.components.ScreenTitle
import com.zevoralabs.otto.ui.components.SecondaryButton
import com.zevoralabs.otto.ui.components.StatusDot
import com.zevoralabs.otto.ui.components.UiText
import com.zevoralabs.otto.ui.components.Weight
import com.zevoralabs.otto.ui.components.load
import com.zevoralabs.otto.ui.format.HuidText
import com.zevoralabs.otto.ui.format.ReadingWeight
import com.zevoralabs.otto.ui.nav.LocalContainer
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoType
import com.zevoralabs.otto.ui.weigh.CameraStage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class LotHuidsViewModel(private val container: AppContainer, private val lotId: String) : ViewModel() {
    var huids by mutableStateOf<LoadState<List<Huid>>>(LoadState.Loading)
        private set

    fun refresh() {
        viewModelScope.launch { huids = load { Loaded(withContext(Dispatchers.IO) { container.papersApi().huids(lotId) }, System.currentTimeMillis(), fromCache = false) } }
    }
}

@Composable
private fun huidStatus(status: String): Pair<androidx.compose.ui.graphics.Color, String> = when (status) {
    "sold" -> OttoColors.Ink3 to stringResource(R.string.huid_status_sold)
    "melted" -> OttoColors.Ink3 to stringResource(R.string.huid_status_melted)
    "returned" -> OttoColors.Watch to stringResource(R.string.huid_status_returned)
    else -> OttoColors.Good to stringResource(R.string.huid_status_in_stock)
}

/** The lot's hallmarked pieces, from the hallmarking centre's receipt, and the way to add one. */
@Composable
fun LotHuidsCard(lotId: String, onAdd: () -> Unit, modifier: Modifier = Modifier) {
    val container = LocalContainer.current
    val vm: LotHuidsViewModel = viewModel(key = "huids-$lotId") { LotHuidsViewModel(container, lotId) }
    // Runs again when the owner comes back from adding a HUID.
    LaunchedEffect(Unit) { vm.refresh() }
    OttoCard(modifier) {
        CardHeading(stringResource(R.string.huid_title))
        when (val s = vm.huids) {
            LoadState.Loading -> Unit
            is LoadState.Failed -> Text(s.message.asString(), style = OttoType.Note)
            is LoadState.Ready -> {
                if (s.value.isEmpty()) EmptyState(stringResource(R.string.huid_none))
                s.value.forEach { h ->
                    Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(h.huid, style = OttoType.Heading)
                            Text(listOf(h.article, h.purity).filter { it.isNotBlank() }.joinToString(" · "), style = OttoType.Note)
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            h.weight?.let { Weight(it, style = OttoType.Body) }
                            val (color, word) = huidStatus(h.status)
                            StatusDot(color, word)
                        }
                    }
                }
            }
        }
        SecondaryButton(stringResource(R.string.huid_add), onClick = onAdd, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
    }
}

/**
 * One HUID from the hallmarking centre's receipt, with a photo of the receipt. The code is checked
 * here for a quick answer; the API checks it again and keeps the photo's SHA-256 with the entry.
 */
@Composable
fun HuidEntryScreen(lotId: String, onDone: () -> Unit) {
    val container = LocalContainer.current
    val scope = rememberCoroutineScope()
    var code by remember { mutableStateOf("") }
    var weight by remember { mutableStateOf("") }
    var article by remember { mutableStateOf("") }
    var centre by remember { mutableStateOf("") }
    var photo by remember { mutableStateOf<ByteArray?>(null) }
    var camera by remember { mutableStateOf(false) }
    var saving by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<UiText?>(null) }

    if (camera) {
        val reader = remember { container.newScaleReader() }
        DisposableEffect(Unit) { onDispose { reader.close() } }
        BackHandler { camera = false }
        CameraStage(reader, stringResource(R.string.huid_photo_title), onBack = { camera = false }) { frame ->
            photo = frame.jpeg
            camera = false
        }
        return
    }

    val codeBad = code.isNotBlank() && !HuidText.isValid(code)
    val weightBad = weight.isNotBlank() && ReadingWeight.milligrams(weight.trim()) == null
    Column(Modifier.fillMaxSize().background(OttoColors.Ground)) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
            ScreenTitle(stringResource(R.string.huid_add), onBack = onDone)
            // On a white card, like every other form: surface-2 fields on the ground nearly vanish.
            OttoCard(Modifier.padding(horizontal = ScreenPadding)) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    OttoField(code, { code = it }, stringResource(R.string.huid_code), placeholder = "AB12CD", error = if (codeBad) stringResource(R.string.huid_code_bad) else null)
                    OttoField(weight, { weight = it }, stringResource(R.string.huid_weight), keyboardType = KeyboardType.Decimal, placeholder = "14.320", error = if (weightBad) stringResource(R.string.huid_weight_bad) else null)
                    OttoField(article, { article = it }, stringResource(R.string.huid_article))
                    OttoField(centre, { centre = it }, stringResource(R.string.huid_centre))
                    SecondaryButton(
                        stringResource(if (photo == null) R.string.huid_photo else R.string.huid_photo_retake),
                        onClick = { camera = true },
                        modifier = Modifier.fillMaxWidth(),
                        icon = R.drawable.ic_camera,
                    )
                    if (photo != null) StatusDot(OttoColors.Good, stringResource(R.string.huid_photo_taken))
                    error?.let { Text(it.asString(), style = OttoType.Note.copy(color = OttoColors.Bad)) }
                }
            }
        }
        Column(Modifier.padding(horizontal = ScreenPadding, vertical = 12.dp).navigationBarsPadding(), horizontalAlignment = Alignment.CenterHorizontally) {
            PrimaryButton(
                stringResource(R.string.huid_save),
                loading = saving,
                enabled = !saving && HuidText.isValid(code) && !weightBad && photo != null,
                onClick = {
                    val jpeg = photo ?: return@PrimaryButton
                    saving = true
                    error = null
                    scope.launch {
                        try {
                            val item = NewHuid(HuidText.normalize(code), article.trim().ifBlank { null }, weight.trim().ifBlank { null })
                            withContext(Dispatchers.IO) { container.papersApi().addHuids(lotId, NewHuids(centre.trim().ifBlank { null }, listOf(item)), jpeg) }
                            onDone()
                        } catch (e: Exception) {
                            error = UiText.of(e)
                        } finally {
                            saving = false
                        }
                    }
                },
            )
        }
    }
}
