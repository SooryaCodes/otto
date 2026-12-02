package com.zevoralabs.otto.ui.weigh

import android.Manifest
import android.content.pm.PackageManager
import android.util.Log
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.ImageProxy
import androidx.camera.mlkit.vision.MlKitAnalyzer
import androidx.camera.view.CameraController
import androidx.camera.view.LifecycleCameraController
import androidx.camera.view.PreviewView
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.zevoralabs.otto.R
import com.zevoralabs.otto.camera.GuideFrame
import com.zevoralabs.otto.camera.ScaleTextReader
import com.zevoralabs.otto.ui.components.DarkChrome
import com.zevoralabs.otto.ui.components.RoundIconButton
import com.zevoralabs.otto.ui.components.PrimaryButton
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoType

/**
 * Camera with a guide frame over the scale display and the live on-device reading under it.
 * The shutter freezes one JPEG; the view model hashes exactly those bytes.
 */
@Composable
fun CameraStage(reader: ScaleTextReader, title: String, onBack: () -> Unit, onCaptured: (Captured) -> Unit) {
    val context = LocalContext.current
    var granted by remember {
        mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED)
    }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted = it }
    LaunchedEffect(Unit) { if (!granted) launcher.launch(Manifest.permission.CAMERA) }
    DarkChrome()

    Box(Modifier.fillMaxSize().background(OttoColors.Ink)) {
        if (granted) {
            CameraPreview(reader, onCaptured)
        } else {
            Column(
                Modifier.fillMaxSize().padding(24.dp),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(stringResource(R.string.camera_permission), color = OttoColors.OnInk, textAlign = TextAlign.Center, style = MaterialTheme.typography.bodyLarge)
                Spacer(Modifier.height(16.dp))
                PrimaryButton(stringResource(R.string.camera_permission_grant), onClick = { launcher.launch(Manifest.permission.CAMERA) })
            }
        }
        RoundIconButton(
            R.drawable.ic_back,
            title,
            onBack,
            Modifier.statusBarsPadding().padding(start = 16.dp, top = 12.dp),
        )
    }
}

@Composable
private fun CameraPreview(reader: ScaleTextReader, onCaptured: (Captured) -> Unit) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val density = LocalDensity.current
    var viewSize by remember { mutableStateOf(IntSize.Zero) }
    var live by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }

    val controller = remember {
        LifecycleCameraController(context).apply {
            setEnabledUseCases(CameraController.IMAGE_CAPTURE or CameraController.IMAGE_ANALYSIS)
            imageCaptureMode = ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY
        }
    }

    DisposableEffect(lifecycleOwner) {
        val executor = ContextCompat.getMainExecutor(context)
        controller.setImageAnalysisAnalyzer(
            executor,
            MlKitAnalyzer(listOf(reader.recognizer), ImageAnalysis.COORDINATE_SYSTEM_VIEW_REFERENCED, executor) { result ->
                val text = result.getValue(reader.recognizer) ?: return@MlKitAnalyzer
                if (viewSize.width == 0) return@MlKitAnalyzer
                val guide = GuideFrame.inView(viewSize.width.toFloat(), viewSize.height.toFloat())
                live = ScaleTextReader.linesInside(text, guide)
            },
        )
        controller.bindToLifecycle(lifecycleOwner)
        onDispose {
            controller.clearImageAnalysisAnalyzer()
            controller.unbind()
        }
    }

    Box(Modifier.fillMaxSize().onSizeChanged { viewSize = it }) {
        AndroidView(
            factory = { ctx ->
                PreviewView(ctx).apply {
                    // TextureView, so screenshots and screen recordings show the preview.
                    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
                    scaleType = PreviewView.ScaleType.FILL_CENTER
                    this.controller = controller
                }
            },
            modifier = Modifier.fillMaxSize(),
        )

        // Dim everything outside the guide frame, then draw gold corner brackets.
        Canvas(Modifier.fillMaxSize().graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }) {
            val r = GuideFrame.inView(size.width, size.height)
            drawRect(Color.Black.copy(alpha = 0.5f))
            drawRoundRect(Color.Transparent, Offset(r.left, r.top), Size(r.width, r.height), CornerRadius(18f, 18f), blendMode = BlendMode.Clear)
            val len = 28.dp.toPx()
            val stroke = Stroke(width = 4.dp.toPx(), cap = StrokeCap.Round)
            val c = Color.White
            fun corner(x: Float, y: Float, dx: Float, dy: Float) {
                drawLine(c, Offset(x, y), Offset(x + dx * len, y), stroke.width, StrokeCap.Round)
                drawLine(c, Offset(x, y), Offset(x, y + dy * len), stroke.width, StrokeCap.Round)
            }
            corner(r.left, r.top, 1f, 1f)
            corner(r.right, r.top, -1f, 1f)
            corner(r.left, r.bottom, 1f, -1f)
            corner(r.right, r.bottom, -1f, -1f)
        }

        // Live reading under the frame.
        if (viewSize.height > 0) {
            val guide = GuideFrame.inView(viewSize.width.toFloat(), viewSize.height.toFloat())
            val top = with(density) { guide.bottom.toDp() } + 16.dp
            Column(
                Modifier.fillMaxWidth().offset(y = top).padding(horizontal = 24.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(stringResource(R.string.camera_hint), color = OttoColors.OnInk, style = OttoType.Body, textAlign = TextAlign.Center)
                Spacer(Modifier.height(10.dp))
                Text(
                    if (live.isBlank()) stringResource(R.string.camera_live_none) else stringResource(R.string.camera_live, live),
                    color = OttoColors.OnInk,
                    style = OttoType.Heading,
                    textAlign = TextAlign.Center,
                    modifier = Modifier
                        .clip(RoundedCornerShape(12.dp))
                        .background(OttoColors.Ink.copy(alpha = 0.7f))
                        .padding(horizontal = 14.dp, vertical = 8.dp),
                )
            }
        }

        // Shutter.
        Box(
            Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(bottom = 32.dp)
                .size(84.dp)
                .clip(CircleShape)
                .border(4.dp, OttoColors.OnInk, CircleShape)
                .padding(8.dp)
                .clip(CircleShape)
                .background(if (busy) OttoColors.Ink3 else Color.White)
                .clickable(enabled = !busy) {
                    busy = true
                    val takenAt = System.currentTimeMillis()
                    controller.takePicture(
                        ContextCompat.getMainExecutor(context),
                        object : ImageCapture.OnImageCapturedCallback() {
                            override fun onCaptureSuccess(image: ImageProxy) {
                                val rotation = image.imageInfo.rotationDegrees
                                val bytes = image.use { proxy ->
                                    val buffer = proxy.planes[0].buffer
                                    buffer.rewind()
                                    ByteArray(buffer.remaining()).also { buffer.get(it) }
                                }
                                Log.d("OttoCamera", "Captured JPEG ${bytes.size} bytes, rotation $rotation")
                                onCaptured(
                                    Captured(bytes, rotation, takenAt, viewSize.width.toFloat(), viewSize.height.toFloat()),
                                )
                            }

                            override fun onError(exception: ImageCaptureException) {
                                Log.e("OttoCamera", "Capture failed", exception)
                                busy = false
                            }
                        },
                    )
                },
        )
        Text(
            stringResource(R.string.camera_capture),
            color = OttoColors.OnInk,
            style = MaterialTheme.typography.labelLarge,
            modifier = Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 8.dp),
        )
    }
}
