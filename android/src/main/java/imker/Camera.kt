package imker.android

import androidx.camera.core.*
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.LocalLifecycleOwner
import java.io.File

@Composable
internal fun Logbook.CameraSheet(close: () -> Unit) {
    val context = LocalContext.current
    val lifecycle = LocalLifecycleOwner.current
    val label = t("Foto aufnehmen", "Сделать фото")
    val view =
        remember(context) {
            PreviewView(context).apply {
                implementationMode = PreviewView.ImplementationMode.COMPATIBLE
                scaleType = PreviewView.ScaleType.FIT_CENTER
            }
        }
    val capture =
        remember(view) {
            ImageCapture.Builder()
                .setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY)
                .build()
        }
    var ready by remember { mutableStateOf(false) }
    var taking by remember { mutableStateOf(false) }
    var active by remember { mutableStateOf(false) }
    fun fail() {
        if (active) {
            close()
            error =
                t(
                    "Keine Kamera verfügbar. Wähle ein Foto aus der Galerie.",
                    "Камера недоступна. Выберите фото из галереи.",
                )
        }
    }
    DisposableEffect(view, lifecycle) {
        active = true
        val preview = Preview.Builder().build()
        val future = ProcessCameraProvider.getInstance(context)
        var provider: ProcessCameraProvider? = null
        val observer =
            androidx.lifecycle.Observer<PreviewView.StreamState> {
                ready = it == PreviewView.StreamState.STREAMING
            }
        view.previewStreamState.observe(lifecycle, observer)
        future.addListener(
            {
                if (active)
                    try {
                        val p = future.get()
                        provider = p
                        preview.surfaceProvider = view.surfaceProvider
                        val camera =
                            if (p.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA))
                                CameraSelector.DEFAULT_BACK_CAMERA
                            else CameraSelector.DEFAULT_FRONT_CAMERA
                        p.bindToLifecycle(lifecycle, camera, preview, capture)
                    } catch (e: Exception) {
                        fail()
                    }
            },
            context.mainExecutor,
        )
        onDispose {
            active = false
            view.previewStreamState.removeObserver(observer)
            provider?.unbind(preview, capture)
        }
    }
    Sheet(close) {
        Column(
            Modifier.verticalScroll(rememberScrollState()).padding(22.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            SheetTitle(label, close)
            AndroidView(
                { view },
                Modifier.fillMaxWidth()
                    .heightIn(
                        max =
                            with(LocalDensity.current) {
                                LocalWindowInfo.current.containerSize.height.toDp() * .55f
                            }
                    )
                    .aspectRatio(.75f)
                    .clip(RoundedCornerShape(14.dp)),
            )
            Action(label, Modifier.fillMaxWidth(), ready && !taking) {
                taking = true
                val file = File(context.cacheDir, "capture-" + uid() + ".jpg")
                capture.targetRotation = view.display.rotation
                capture.takePicture(
                    ImageCapture.OutputFileOptions.Builder(file).build(),
                    context.mainExecutor,
                    object : ImageCapture.OnImageSavedCallback {
                        override fun onImageSaved(result: ImageCapture.OutputFileResults) {
                            if (active) {
                                addPhotos(listOf(android.net.Uri.fromFile(file)), file)
                                close()
                            } else file.delete()
                        }

                        override fun onError(exception: ImageCaptureException) {
                            file.delete()
                            fail()
                        }
                    },
                )
            }
        }
    }
}
