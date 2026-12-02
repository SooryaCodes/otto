package com.zevoralabs.otto.ui.help

import android.speech.tts.TextToSpeech
import android.util.Log
import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zevoralabs.otto.R
import com.zevoralabs.otto.ui.components.RoundButtonSize
import com.zevoralabs.otto.ui.components.TextAction
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoType
import java.util.Locale

/** The phone's speech locale for the app language: Indian English, Malayalam, Hindi, Bengali, Tamil. */
fun speechLocale(language: String): Locale = when (language) {
    "ml" -> Locale.forLanguageTag("ml-IN")
    "hi" -> Locale.forLanguageTag("hi-IN")
    "bn" -> Locale.forLanguageTag("bn-IN")
    "ta" -> Locale.forLanguageTag("ta-IN")
    else -> Locale.forLanguageTag("en-IN")
}

/** What happened when we tried to speak: spoken, or why not (the text shows in every case). */
private enum class Voice { STARTING, SPEAKING, NO_VOICE }

/**
 * The phone's own text to speech engine for one screen. Made when the screen opens, released when it
 * closes. [ready] is null while the engine starts, then true or false.
 */
private class Speaker(context: android.content.Context) {
    var ready by mutableStateOf<Boolean?>(null)
        private set
    private var pending: Pair<String, Locale>? = null
    var onResult: (Boolean) -> Unit = {}

    private val tts: TextToSpeech = TextToSpeech(context.applicationContext) { status ->
        ready = status == TextToSpeech.SUCCESS
        if (ready != true) Log.w(TAG, "Text to speech engine did not start ($status)")
        pending?.let { (text, locale) -> pending = null; onResult(speakNow(text, locale)) }
    }

    /** True when it started speaking; false when there is no voice for this language on the phone. */
    fun speak(text: String, locale: Locale): Boolean? {
        return when (ready) {
            null -> { pending = text to locale; null }
            false -> false
            true -> speakNow(text, locale)
        }
    }

    private fun speakNow(text: String, locale: Locale): Boolean {
        if (ready != true) return false
        val result = runCatching { tts.setLanguage(locale) }.getOrDefault(TextToSpeech.LANG_NOT_SUPPORTED)
        if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
            Log.i(TAG, "No voice for ${locale.toLanguageTag()} on this phone ($result)")
            return false
        }
        return tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "otto-help") == TextToSpeech.SUCCESS
    }

    fun stop() {
        pending = null
        runCatching { tts.stop() }
    }

    fun release() {
        runCatching { tts.stop(); tts.shutdown() }
    }

    private companion object {
        const val TAG = "OttoHelp"
    }
}

/**
 * The one "?" on every main screen: a round surface-2 button. A tap speaks a short explanation of the
 * screen in the app's language and shows the same words, so it still helps when the phone has no voice
 * for that language (then it says so).
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HelpButton(@StringRes text: Int, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val language = LocalConfiguration.current.locales[0]?.language ?: "en"
    val speaker = remember { Speaker(context) }
    DisposableEffect(speaker) { onDispose { speaker.release() } }

    val words = stringResource(text)
    val label = stringResource(R.string.help_label)
    var open by remember { mutableStateOf(false) }
    var voice by remember { mutableStateOf(Voice.STARTING) }

    Box(
        modifier
            .size(RoundButtonSize)
            .clip(CircleShape)
            .background(OttoColors.Surface2)
            .clickable(role = Role.Button) {
                open = true
                speaker.onResult = { ok -> voice = if (ok) Voice.SPEAKING else Voice.NO_VOICE }
                voice = when (speaker.speak(words, speechLocale(language))) {
                    null -> Voice.STARTING
                    true -> Voice.SPEAKING
                    false -> Voice.NO_VOICE
                }
            }
            .semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) {
        Text("?", style = OttoType.Label, color = OttoColors.Ink)
    }

    if (open) {
        ModalBottomSheet(
            onDismissRequest = { speaker.stop(); open = false },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = OttoColors.Surface,
        ) {
            Column(Modifier.fillMaxWidth().padding(horizontal = 24.dp).padding(bottom = 16.dp).navigationBarsPadding()) {
                Text(words, style = OttoType.Body.copy(fontSize = OttoType.Body.fontSize * 1.15f, lineHeight = OttoType.Body.lineHeight * 1.15f))
                if (voice == Voice.NO_VOICE) {
                    Spacer(Modifier.height(12.dp))
                    Text(stringResource(R.string.help_no_voice), style = OttoType.Note)
                }
                Spacer(Modifier.height(8.dp))
                Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.CenterEnd) {
                    TextAction(stringResource(R.string.action_done), { speaker.stop(); open = false })
                }
            }
        }
    }
}
