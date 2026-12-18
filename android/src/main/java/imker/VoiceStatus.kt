package imker.android

import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch

private val waveBarColor = Color(0xFFAD362B)
private val waveHeightSpec = tween<Float>(100, easing = Motion.out)
private val waveAlphaSpec = tween<Float>(100, easing = Motion.cssOut)

@Composable
fun Logbook.VoiceStatus(voice: Voice, modifier: Modifier) {
    Row(
        modifier.padding(end = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        if (voice.phase == Voice.Phase.Recording) {
            if (!LocalReduced.current) {
                val heights = remember(voice) { Array(9) { Animatable(0f) } }
                val alphas = remember(voice) { Array(9) { Animatable(0f) } }
                LaunchedEffect(voice) {
                    val history = FloatArray(5)
                    while (true) {
                        kotlinx.coroutines.delay(60)
                        val frame = waveFrame(history, voice.level)
                        for (i in frame.indices) {
                            val target = frame[i]
                            launch { heights[i].animateTo(target, waveHeightSpec) }
                            launch { alphas[i].animateTo(target, waveAlphaSpec) }
                        }
                    }
                }
                Canvas(Modifier.width(56.dp).height(28.dp)) {
                    val barW = 3.dp.toPx()
                    val step = (size.width - barW) / 8f
                    val radius = CornerRadius(barW / 2f, barW / 2f)
                    for (i in 0..8) {
                        val h = size.height * (.1f + .9f * heights[i].value)
                        val top = (size.height - h) / 2f
                        val a = .45f + .55f * alphas[i].value
                        drawRoundRect(
                            waveBarColor.copy(alpha = a),
                            topLeft = Offset(i * step, top),
                            size = Size(barW, h),
                            cornerRadius = radius,
                        )
                    }
                }
            }
            val status =
                when {
                    voice.fallback ->
                        t("Text folgt nach dem Stopp", "Текст появится после остановки")
                    !voice.connected -> t("Spracherkennung startet …", "Подключение…")
                    else -> ""
                }
            Text(
                "%02d:%02d".format(voice.seconds / 60, voice.seconds % 60) + " " + status,
                style = type(if (status.isBlank()) 15 else 13).copy(fontFeatureSettings = "tnum"),
                color = colors.muted,
            )
        } else {
            if (!LocalReduced.current) {
                val animation = rememberInfiniteTransition()
                val angle =
                    animation.animateFloat(
                        0f,
                        360f,
                        infiniteRepeatable(tween(850, easing = LinearEasing)),
                    )
                val edge = colors.line
                val accent = colors.accent
                Canvas(Modifier.size(20.dp)) {
                    val stroke = androidx.compose.ui.graphics.drawscope.Stroke(2.dp.toPx())
                    drawCircle(edge, style = stroke)
                    drawArc(accent, angle.value, 90f, false, style = stroke)
                }
            }
            Text(
                if (voice.phase == Voice.Phase.Starting) t("Verbinde …", "Подключение…")
                else t("Sprache wird erkannt …", "Распознаю речь…"),
                style = small,
                color = colors.muted,
            )
        }
    }
}

@Composable
fun Logbook.RecordButton(voice: Voice?, enabled: Boolean, label: String, click: () -> Unit) {
    val recording = voice?.phase == Voice.Phase.Recording
    val fill =
        when {
            voice == null -> honey
            recording -> Color(0xFFAD362B)
            else -> colors.paper
        }
    IconButton(click, Modifier.size(56.dp).background(fill, CircleShape), enabled = enabled) {
        when {
            voice == null -> Glyph(R.drawable.ic_mic, label, 26, brown)
            recording -> {
                val stop = t("Aufnahme beenden", "Завершить запись")
                Box(
                    Modifier.size(18.dp)
                        .background(Color.White, RoundedCornerShape(5.dp))
                        .semantics { contentDescription = stop }
                )
            }
            else -> Glyph(R.drawable.ic_close, t("Abbrechen", "Отмена"), 24, colors.muted)
        }
    }
}

@Composable
fun AlertText(message: String) {
    Row(
        Modifier.fillMaxWidth()
            .background(colors.rust.copy(.1f), RoundedCornerShape(12.dp))
            .padding(12.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Glyph(R.drawable.ic_alert, size = 18, color = colors.rust)
        Text(message, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, style = small)
    }
}
