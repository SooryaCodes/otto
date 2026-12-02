package com.zevoralabs.otto.ui.lots

import android.Manifest
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zevoralabs.otto.R
import com.zevoralabs.otto.camera.ReceiptJpeg
import com.zevoralabs.otto.data.OttoRepository
import com.zevoralabs.otto.data.model.HallmarkCentres
import com.zevoralabs.otto.data.model.HallmarkPlan
import com.zevoralabs.otto.data.model.HallmarkSource
import com.zevoralabs.otto.data.model.HallmarkTrip
import com.zevoralabs.otto.ui.components.CardHeading
import com.zevoralabs.otto.ui.components.Chips
import com.zevoralabs.otto.ui.components.EmptyState
import com.zevoralabs.otto.ui.components.IconDisc
import com.zevoralabs.otto.ui.components.LoadState
import com.zevoralabs.otto.ui.components.LoadingBox
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.OttoField
import com.zevoralabs.otto.ui.components.SecondaryButton
import com.zevoralabs.otto.ui.components.StatusDot
import com.zevoralabs.otto.ui.components.TextAction
import com.zevoralabs.otto.ui.components.TextActionInset
import com.zevoralabs.otto.ui.components.UiText
import com.zevoralabs.otto.ui.components.WeighingThumb
import com.zevoralabs.otto.ui.components.load
import com.zevoralabs.otto.ui.format.Dates
import com.zevoralabs.otto.ui.format.Turnaround
import com.zevoralabs.otto.ui.nav.LocalContainer
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoType
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class HallmarkingViewModel(private val repo: OttoRepository, private val lotId: String) : ViewModel() {
    var trips by mutableStateOf<LoadState<List<HallmarkTrip>>>(LoadState.Loading)
        private set
    var centres by mutableStateOf<HallmarkCentres?>(null)
        private set
    var busy by mutableStateOf(false)
        private set
    var error by mutableStateOf<UiText?>(null)
        private set

    /** The centre's receipt, ready to send with the next save. */
    var receipt by mutableStateOf<ByteArray?>(null)
        private set

    init {
        refresh()
    }

    fun refresh() {
        viewModelScope.launch { trips = load { repo.hallmarkTrips(lotId) } }
        viewModelScope.launch { centres = runCatching { repo.hallmarkCentres().value }.getOrNull() }
    }

    fun setReceipt(bitmap: Bitmap?) {
        if (bitmap == null) return
        viewModelScope.launch { receipt = withContext(Dispatchers.Default) { ReceiptJpeg.fromBitmap(bitmap) } }
    }

    fun setReceipt(context: android.content.Context, uri: Uri?) {
        if (uri == null) return
        viewModelScope.launch {
            val jpeg = withContext(Dispatchers.IO) { ReceiptJpeg.fromUri(context.contentResolver, uri) }
            if (jpeg == null) error = UiText.Res(R.string.hallmark_photo_unreadable) else receipt = jpeg
        }
    }

    fun clearReceipt() {
        receipt = null
    }

    private fun act(block: suspend () -> Unit) {
        viewModelScope.launch {
            busy = true
            error = null
            try {
                block()
                receipt = null
                refresh()
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Exception) {
                error = UiText.of(e)
            } finally {
                busy = false
            }
        }
    }

    fun send(centre: String, pieces: Int?, onDone: () -> Unit) = act {
        repo.sendToHallmarking(lotId, centre, pieces, receipt)
        onDone()
    }

    fun back(tripId: String, onDone: () -> Unit) = act {
        repo.hallmarkBack(tripId, receipt)
        onDone()
    }
}

/** "1 d 3 h" for a trip's turnaround, or "5 h" when it was back the same day. */
@Composable
fun turnaroundText(minutes: Long): String {
    val p = Turnaround.parts(minutes)
    return if (p.days > 0) stringResource(R.string.trip_turnaround_dh, p.days.toString(), p.hours.toString())
    else stringResource(R.string.trip_turnaround_h, p.hours.toString())
}

/** The plan's hallmarking days and where they come from: measured at a centre, or the fixed allowance. */
@Composable
fun hallmarkPlanText(h: HallmarkPlan): String =
    if (h.source == HallmarkSource.MEASURED && h.centre != null) {
        stringResource(R.string.plan_hallmark_measured, h.days.toString(), h.centre, h.trips.toString())
    } else {
        stringResource(R.string.plan_hallmark_default, h.days.toString())
    }

/** This lot's hallmarking trips: what went where, when it came back, and the centre's receipt. */
@Composable
fun HallmarkingCard(lotId: String, modifier: Modifier = Modifier) {
    val container = LocalContainer.current
    val vm: HallmarkingViewModel = viewModel(key = "hallmark-$lotId") { HallmarkingViewModel(container.repository, lotId) }
    var sending by rememberSaveable { mutableStateOf(false) }
    var backing by rememberSaveable { mutableStateOf<String?>(null) }
    var centre by rememberSaveable { mutableStateOf("") }
    var pieces by rememberSaveable { mutableStateOf("") }

    OttoCard(modifier) {
        CardHeading(
            stringResource(R.string.hallmark_title),
            actionLabel = if (!sending && backing == null) stringResource(R.string.hallmark_send) else null,
            onAction = { sending = true; vm.clearReceipt() },
        )
        when (val s = vm.trips) {
            LoadState.Loading -> LoadingBox()
            is LoadState.Failed -> Text(s.message.asString(), style = OttoType.Note)
            is LoadState.Ready -> {
                if (s.value.isEmpty() && !sending) EmptyState(stringResource(R.string.hallmark_empty))
                s.value.forEach { t ->
                    TripRow(t)
                    if (t.receivedAt == null && !sending) {
                        if (backing == t.id) {
                            ReceiptPicker(vm)
                            SecondaryButton(
                                stringResource(R.string.hallmark_mark_back),
                                onClick = { vm.back(t.id) { backing = null } },
                                enabled = !vm.busy,
                                modifier = Modifier.fillMaxWidth(),
                            )
                            TextAction(stringResource(R.string.action_cancel), { backing = null; vm.clearReceipt() }, Modifier.align(Alignment.CenterHorizontally))
                        } else if (backing == null) {
                            TextAction(stringResource(R.string.hallmark_back), { backing = t.id; vm.clearReceipt() }, Modifier.offset(x = -TextActionInset))
                        }
                    }
                }
            }
        }

        if (sending) {
            Spacer(Modifier.height(8.dp))
            OttoField(centre, { centre = it }, stringResource(R.string.hallmark_centre))
            val known = vm.centres?.centres.orEmpty().map { it.centre }.take(4)
            if (known.isNotEmpty()) {
                Spacer(Modifier.height(8.dp))
                Chips(known.map { it to it }, selected = centre.trim(), onSelect = { centre = it })
            }
            Spacer(Modifier.height(8.dp))
            OttoField(pieces, { v -> pieces = v.filter(Char::isDigit).take(5) }, stringResource(R.string.hallmark_pieces), keyboardType = KeyboardType.Number)
            ReceiptPicker(vm)
            SecondaryButton(
                stringResource(R.string.action_save),
                onClick = {
                    vm.send(centre, pieces.toIntOrNull()?.takeIf { it > 0 }) { sending = false; centre = ""; pieces = "" }
                },
                enabled = !vm.busy && centre.trim().length >= 2,
                modifier = Modifier.fillMaxWidth(),
            )
            TextAction(stringResource(R.string.action_cancel), { sending = false; vm.clearReceipt() }, Modifier.align(Alignment.CenterHorizontally))
        }
        vm.error?.let { Text(it.asString(), style = OttoType.Note.copy(color = OttoColors.Bad), modifier = Modifier.padding(top = 8.dp)) }
    }
}

@Composable
private fun TripRow(t: HallmarkTrip) {
    Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        if (t.receiptPhotoUrl != null) WeighingThumb(t.receiptPhotoUrl) else IconDisc(R.drawable.ic_ledger)
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(t.centre, style = OttoType.BodyStrong)
            val sent = stringResource(R.string.hallmark_sent_on, Dates.dayTime(t.sentAt))
            val pieces = t.pieces?.let { " · " + stringResource(R.string.hallmark_pieces_n, it.toString()) } ?: ""
            Text(sent + pieces, style = OttoType.Note)
            Spacer(Modifier.height(4.dp))
            val minutes = t.turnaroundMinutes
            if (t.receivedAt == null) StatusDot(OttoColors.Watch, stringResource(R.string.hallmark_at_centre))
            else StatusDot(OttoColors.Good, if (minutes != null) stringResource(R.string.hallmark_back_after, turnaroundText(minutes)) else stringResource(R.string.hallmark_is_back))
        }
    }
}

/** Take a photo of the centre's receipt, or choose one. The camera permission is asked only when needed. */
@Composable
private fun ReceiptPicker(vm: HallmarkingViewModel) {
    val context = LocalContext.current
    val take = rememberLauncherForActivityResult(ActivityResultContracts.TakePicturePreview()) { vm.setReceipt(it) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted -> if (granted) take.launch(null) }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { vm.setReceipt(context, it) }

    Column(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        if (vm.receipt != null) {
            StatusDot(OttoColors.Good, stringResource(R.string.hallmark_receipt_added))
        } else {
            Text(stringResource(R.string.hallmark_receipt_why), style = OttoType.Note)
        }
        Row(Modifier.offset(x = -TextActionInset), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            TextAction(stringResource(R.string.hallmark_receipt_take), {
                val granted = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
                if (granted) take.launch(null) else ask.launch(Manifest.permission.CAMERA)
            })
            TextAction(stringResource(R.string.hallmark_receipt_choose), {
                pick.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
            })
        }
    }
}
