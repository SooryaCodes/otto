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
import com.zevoralabs.otto.data.model.ItemType
import com.zevoralabs.otto.data.model.Kind
import com.zevoralabs.otto.data.model.Lot
import com.zevoralabs.otto.data.papers.EwayItem
import com.zevoralabs.otto.data.papers.EwayRequest
import com.zevoralabs.otto.data.papers.EwayResult
import com.zevoralabs.otto.ui.format.ReadingWeight
import com.zevoralabs.otto.ui.format.Carats
import com.zevoralabs.otto.ui.format.TouchText
import com.zevoralabs.otto.ui.components.LoadState
import com.zevoralabs.otto.ui.components.lotLabelPlain
import com.zevoralabs.otto.ui.components.load
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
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
    /** Photographing the touch testing slip. */
    data object SlipCamera : WeighStage
    data object Sending : WeighStage
    /** Kerala's e-way limit is reached: the owner decides before anything is saved. */
    data class EwayWarning(val result: EwayResult) : WeighStage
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

    /** Touch typed from the testing slip ("91.70"). Optional: without it the lot's touch counts. */
    var touchText by mutableStateOf("")
    /** The slip photo saved on the phone, sent with the weighing. */
    var slipPath by mutableStateOf<String?>(null)
        private set
    var stoneCountText by mutableStateOf("")
    var stoneCaratsText by mutableStateOf("")

    /** Stones go with gold given out on stone-set work, or with a returned piece. Not with scrap. */
    val asksStones: Boolean
        get() = ItemType.hasStones(selectedLot?.itemType) && (step == WeighStep.GIVE || step == WeighStep.TAKE_BACK_PIECE)

    val touchInvalid: Boolean get() = !TouchText.isBlankOrValid(touchText)
    val caratsInvalid: Boolean get() = asksStones && !Carats.isBlankOrValid(stoneCaratsText)
    val countInvalid: Boolean get() = asksStones && stoneCountText.isNotBlank() && stoneCountText.trim().toIntOrNull()?.takeIf { it >= 0 } == null
    /** A slip needs the touch printed on it. */
    val slipWithoutTouch: Boolean get() = slipPath != null && touchText.isBlank()
    val canWeigh: Boolean get() = selectedLot != null && !touchInvalid && !caratsInvalid && !countInvalid && !slipWithoutTouch

    init {
        viewModelScope.launch { lots = load { repo.lots("open") } }
    }

    fun openCamera() {
        if (canWeigh) stage = WeighStage.Camera
    }

    fun openSlipCamera() {
        stage = WeighStage.SlipCamera
    }

    /** Keeps the slip photo as taken; it is hashed by the API when the weighing is sent. */
    fun onSlipCaptured(frame: Captured) {
        viewModelScope.launch {
            val file = File(container.photosDir, "slip-${UUID.randomUUID()}.jpg")
            withContext(Dispatchers.IO) { file.writeBytes(frame.jpeg) }
            slipPath = file.absolutePath
            Log.i(TAG, "Slip photo ${frame.jpeg.size} bytes")
            stage = WeighStage.Choose
        }
    }

    /** Touch, slip and stones belong to one weighing; the next step starts clean. */
    private fun clearExtras() {
        touchText = ""
        slipPath = null
        stoneCountText = ""
        stoneCaratsText = ""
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
        clearExtras()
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
                touch = TouchText.normalize(touchText),
                slipPath = slipPath,
                stoneCount = if (asksStones) stoneCountText.trim().toIntOrNull() else null,
                stoneCarats = if (asksStones) Carats.normalize(stoneCaratsText) else null,
            )
            // Gold given out or delivered: check Kerala's e-way limit before saving (Otto warns, the owner decides).
            val warning = if (step == WeighStep.GIVE || step == WeighStep.DELIVER) ewayWarning(lot.id, phoneReading) else null
            if (warning != null) {
                pending = item to usedDemo
                stage = WeighStage.EwayWarning(warning)
                return@launch
            }
            submit(item, usedDemo)
        }
    }

    private var pending: Pair<QueuedWeighing, Boolean>? = null

    /**
     * The API's e-way check for this weight. Null when no warning is needed, or when it cannot be
     * checked right now (offline, no rate): the weighing is then saved as before and the Papers page
     * can check the trip later.
     */
    private suspend fun ewayWarning(lotId: String, reading: String): EwayResult? {
        val weight = ReadingWeight.forCheck(reading) ?: return null
        val purpose = if (step == WeighStep.DELIVER) EwayRequest.DELIVERY else EwayRequest.ISSUE
        return try {
            withTimeout(EWAY_TIMEOUT_MS) {
                withContext(Dispatchers.IO) { container.papersApi().checkEway(EwayRequest(purpose, listOf(EwayItem(lotId, weight)))) }
            }.takeIf { it.warn }
        } catch (e: Exception) {
            Log.i(TAG, "E-way check skipped: ${e.javaClass.simpleName}")
            null
        }
    }

    /** The owner saw the e-way warning and saves the weighing anyway. */
    fun saveAnyway() {
        val (item, usedDemo) = pending ?: return
        pending = null
        stage = WeighStage.Sending
        viewModelScope.launch { submit(item, usedDemo) }
    }

    /** The owner stops after the e-way warning: nothing is saved and the photo is dropped. */
    fun cancelAfterWarning() {
        val (item, _) = pending ?: return
        pending = null
        viewModelScope.launch(Dispatchers.IO) { File(item.photoPath).delete() }
        stage = WeighStage.Choose
    }

    private suspend fun submit(item: QueuedWeighing, usedDemo: Boolean) {
        val result = withContext(Dispatchers.IO) { repo.submitWeighing(item) }
        Log.i(TAG, "Submit result: ${result.javaClass.simpleName}")
        stage = WeighStage.Result(item.clientId, usedDemo, (result as? SubmitResult.Refused)?.reason)
    }

    override fun onCleared() {
        reader.close()
    }

    private companion object {
        const val TAG = "OttoWeigh"
        const val EWAY_TIMEOUT_MS = 6_000L
    }
}
