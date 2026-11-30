package com.zevoralabs.otto.ui.weigh

import android.util.Log
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zevoralabs.otto.AppContainer
import com.zevoralabs.otto.camera.PhotoHash
import com.zevoralabs.otto.camera.ScaleTextReader
import com.zevoralabs.otto.data.SubmitResult
import com.zevoralabs.otto.data.local.QueuedWeighing
import com.zevoralabs.otto.data.model.Direction
import com.zevoralabs.otto.data.model.Kind
import com.zevoralabs.otto.data.model.Lot
import com.zevoralabs.otto.ui.components.LoadState
import com.zevoralabs.otto.ui.components.lotLabelPlain
import com.zevoralabs.otto.ui.components.load
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.UUID

/** The steps the owner can choose. Each maps to the API's direction and kind. */
enum class WeighStep(val direction: String, val kind: String) {
    GIVE(Direction.ISSUE, Kind.METAL),
    TAKE_BACK_PIECE(Direction.RETURN, Kind.PIECE),
    TAKE_BACK_SCRAP(Direction.RETURN, Kind.SCRAP),
    DELIVER(Direction.DELIVER, Kind.PIECE),
    METAL_IN(Direction.METAL_IN, Kind.METAL),
}

/** A frame the camera captured: the JPEG bytes exactly as saved, and the preview size for the crop. */
class Captured(
    val jpeg: ByteArray,
    val rotationDegrees: Int,
    val capturedAtMillis: Long,
    val viewWidth: Float,
    val viewHeight: Float,
)

sealed interface WeighStage {
    data object Choose : WeighStage
    data object Camera : WeighStage
    data object Sending : WeighStage
    /** Showing the result of the weighing saved under [clientId]. */
    data class Result(val clientId: String, val usedDemoReading: Boolean, val refusedReason: String?) : WeighStage
}

class WeighViewModel(private val container: AppContainer, initialLotId: String?) : ViewModel() {
    private val repo = container.repository
    val reader: ScaleTextReader = container.newScaleReader()

    var lots by mutableStateOf<LoadState<List<Lot>>>(LoadState.Loading)
        private set
    var lotId by mutableStateOf(initialLotId)
    var step by mutableStateOf(WeighStep.GIVE)
    var stage by mutableStateOf<WeighStage>(if (initialLotId != null) WeighStage.Choose else WeighStage.Choose)
        private set

    val selectedLot: Lot? get() = (lots as? LoadState.Ready)?.value?.firstOrNull { it.id == lotId }

    init {
        viewModelScope.launch { lots = load { repo.lots("open") } }
    }

    fun openCamera() {
        if (lotId != null) stage = WeighStage.Camera
    }

    fun backToChoose() {
        stage = WeighStage.Choose
    }

    fun retake() {
        stage = WeighStage.Camera
    }

    /** After a piece comes back, the scrap is weighed next (spec: return piece, then scrap). */
    fun weighScrapNext() {
        step = WeighStep.TAKE_BACK_SCRAP
        stage = WeighStage.Camera
    }

    fun onCaptured(frame: Captured) {
        val lot = selectedLot ?: return
        stage = WeighStage.Sending
        viewModelScope.launch {
            val settings = container.settings.current
            val clientId = UUID.randomUUID().toString()
            val hash = PhotoHash.sha256Hex(frame.jpeg)
            val capturedAt = OffsetDateTime.ofInstant(Instant.ofEpochMilli(frame.capturedAtMillis), ZoneId.systemDefault())
                .format(DateTimeFormatter.ISO_OFFSET_DATE_TIME)
            val raw = withContext(Dispatchers.Default) {
                reader.readCaptured(frame.jpeg, frame.rotationDegrees, frame.viewWidth, frame.viewHeight)
            }
            // Sample data only: the emulator camera shows no scale, so a labelled demo reading stands in.
            val usedDemo = raw.isBlank() && settings.useFake
            val phoneReading = if (usedDemo) settings.demoReading else raw
            val photo = File(container.photosDir, "$clientId.jpg")
            withContext(Dispatchers.IO) { photo.writeBytes(frame.jpeg) }
            Log.i(TAG, "Captured ${frame.jpeg.size} bytes, hash ${hash.take(12)}, reading '${phoneReading.replace('\n', ' ')}'${if (usedDemo) " (demo)" else ""}")

            val item = QueuedWeighing(
                clientId = clientId,
                lotId = lot.id,
                lotLabel = lotLabelPlain(lot),
                partyName = lot.karigar.name,
                direction = step.direction,
                kind = step.kind,
                phoneReading = phoneReading,
                photoHash = hash,
                capturedAt = capturedAt,
                photoPath = photo.absolutePath,
                createdAtMillis = System.currentTimeMillis(),
            )
            val result = withContext(Dispatchers.IO) { repo.submitWeighing(item) }
            Log.i(TAG, "Submit result: ${result.javaClass.simpleName}")
            stage = WeighStage.Result(clientId, usedDemo, (result as? SubmitResult.Refused)?.reason)
        }
    }

    override fun onCleared() {
        reader.close()
    }

    private companion object {
        const val TAG = "OttoWeigh"
    }
}
