package com.zevoralabs.otto.ui.components

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.net.Uri
import android.util.Log
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zevoralabs.otto.R
import com.zevoralabs.otto.ui.format.PhotoUrls
import com.zevoralabs.otto.ui.nav.LocalContainer
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoShapes
import com.zevoralabs.otto.ui.theme.OttoType
import kotlinx.coroutines.delay

/**
 * One voice note, played with the platform's MediaPlayer (no extra library). It prepares on the
 * first tap, so opening a sheet downloads nothing, and it is released when it leaves the screen.
 */
class VoicePlayer(private val context: Context, private val source: String) {
    enum class State { IDLE, PREPARING, PLAYING, PAUSED, FAILED }

    var state by mutableStateOf(State.IDLE)
        private set
    var positionMs by mutableIntStateOf(0)
        private set
    var durationMs by mutableIntStateOf(0)
        private set

    private var player: MediaPlayer? = null

    val playing: Boolean get() = state == State.PLAYING

    /** Play, pause, or start again after the end or a failure. */
    fun toggle() {
        when (state) {
            State.PLAYING -> player?.let { it.pause(); positionMs = it.currentPosition; state = State.PAUSED }
            State.PAUSED -> player?.let { it.start(); state = State.PLAYING } ?: prepare()
            State.IDLE, State.FAILED -> prepare()
            State.PREPARING -> Unit
        }
    }

    /** Called while playing, to move the bar. */
    fun tick() {
        player?.takeIf { state == State.PLAYING }?.let { positionMs = it.currentPosition }
    }

    private fun prepare() {
        release()
        state = State.PREPARING
        val mp = MediaPlayer()
        player = mp
        try {
            mp.setAudioAttributes(
                AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build(),
            )
            mp.setDataSource(context, Uri.parse(source))
            mp.setOnPreparedListener {
                durationMs = it.duration.coerceAtLeast(0)
                it.start()
                state = State.PLAYING
            }
            mp.setOnCompletionListener {
                // Back to the start, ready to play again.
                positionMs = 0
                it.seekTo(0)
                state = State.PAUSED
            }
            mp.setOnErrorListener { _, what, extra ->
                Log.w(TAG, "Voice note failed: what=$what extra=$extra")
                release()
                state = State.FAILED
                true
            }
            mp.prepareAsync()
        } catch (e: Exception) {
            Log.w(TAG, "Voice note could not be opened", e)
            release()
            state = State.FAILED
        }
    }

    fun release() {
        player?.release()
        player = null
    }

    private companion object {
        const val TAG = "OttoVoice"
    }
}

/** "0:07", digits as they are in every language. */
private fun clock(ms: Int): String {
    val seconds = (ms / 1000).coerceAtLeast(0)
    return "${seconds / 60}:${(seconds % 60).toString().padStart(2, '0')}"
}

/**
 * A round play and pause button, a gold bar for how far it has played, and the time. The URL may be
 * relative or on the server's localhost; it is pointed at the configured server like a photo.
 */
@Composable
fun VoiceNotePlayer(url: String, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val settings by LocalContainer.current.settings.settings.collectAsStateWithLifecycle()
    val source = remember(url, settings.baseUrl) { PhotoUrls.resolve(url, settings.baseUrl) ?: url }
    val player = remember(source) { VoicePlayer(context.applicationContext, source) }
    DisposableEffect(player) { onDispose { player.release() } }
    LaunchedEffect(player, player.playing) {
        while (player.playing) {
            player.tick()
            delay(200)
        }
    }

    Row(modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        RoundIconButton(
            if (player.playing) R.drawable.ic_pause else R.drawable.ic_play,
            stringResource(if (player.playing) R.string.voice_pause else R.string.voice_play),
            { player.toggle() },
        )
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            val fraction = if (player.durationMs > 0) (player.positionMs.toFloat() / player.durationMs).coerceIn(0f, 1f) else 0f
            Box(
                Modifier
                    .fillMaxWidth()
                    .height(4.dp)
                    .clip(OttoShapes.Round)
                    .background(OttoColors.Surface3),
            ) {
                Box(Modifier.fillMaxWidth(fraction).fillMaxHeight().background(OttoColors.Gold))
            }
            Spacer(Modifier.height(6.dp))
            if (player.state == VoicePlayer.State.FAILED) {
                Text(stringResource(R.string.voice_failed), style = OttoType.Note.copy(color = OttoColors.Bad))
            } else {
                val total = if (player.durationMs > 0) " / " + clock(player.durationMs) else ""
                Text(clock(player.positionMs) + total, style = OttoType.Note)
            }
        }
    }
}
