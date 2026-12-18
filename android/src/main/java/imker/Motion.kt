package imker.android

import android.animation.ValueAnimator
import android.database.ContentObserver
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.compose.animation.core.*
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import kotlin.math.abs

// Source values: app/globals.css, sheet.tsx and journal-app.tsx.
internal object Motion {
    val out = CubicBezierEasing(.23f, 1f, .32f, 1f)
    val drawer = CubicBezierEasing(.32f, .72f, 0f, 1f)
    val dock = CubicBezierEasing(.36f, .03f, .24f, 1f)
    val cssEase = CubicBezierEasing(.25f, .1f, .25f, 1f)
    val cssOut = CubicBezierEasing(0f, 0f, .58f, 1f)
    val cssInOut = CubicBezierEasing(.42f, 0f, .58f, 1f)
    val lines = CubicBezierEasing(.42f, 0f, .2f, 1f)
    val reveal = CubicBezierEasing(.22f, .61f, .36f, 1f)

    fun travel(from: Int, to: Int, instant: Boolean) =
        when {
            instant || from == to -> 0
            abs(from - to) == 2 -> 245
            else -> 205
        }

    fun fraction(ms: Float, duration: Int, curve: Easing, delay: Int = 0) =
        curve.transform(((ms - delay) / duration).coerceIn(0f, 1f))
}

internal val LocalReduced = staticCompositionLocalOf { false }

@Composable
internal fun reducedMotion(): Boolean {
    val resolver = LocalContext.current.contentResolver
    var reduced by remember { mutableStateOf(!ValueAnimator.areAnimatorsEnabled()) }
    LaunchedEffect(resolver) {
        withFrameNanos {}
        val observer =
            object : ContentObserver(Handler(Looper.getMainLooper())) {
                override fun onChange(selfChange: Boolean) {
                    reduced = !ValueAnimator.areAnimatorsEnabled()
                }
            }
        resolver.registerContentObserver(
            Settings.Global.getUriFor(Settings.Global.ANIMATOR_DURATION_SCALE),
            false,
            observer,
        )
        try {
            kotlinx.coroutines.awaitCancellation()
        } finally {
            resolver.unregisterContentObserver(observer)
        }
    }
    return reduced
}

@Composable
internal fun Modifier.enterJournal(editor: Boolean = false): Modifier {
    val reduced = LocalReduced.current
    val progress = remember { Animatable(0f) }
    LaunchedEffect(reduced) {
        progress.animateTo(
            1f,
            tween(
                if (reduced) 120 else if (editor) 280 else 180,
                easing = if (editor && !reduced) Motion.drawer else Motion.out,
            ),
        )
    }
    return graphicsLayer {
        alpha = progress.value
        if (!reduced) {
            if (editor) translationY = (1f - alpha) * 14.dp.toPx()
            else {
                scaleX = .95f + .05f * alpha
                scaleY = scaleX
            }
        }
    }
}

@Composable
internal fun LoadingBee(label: String) {
    val reduced = LocalReduced.current
    val motion = remember { Animatable(0f) }
    LaunchedEffect(reduced) {
        if (!reduced)
            while (true) {
                motion.animateTo(1f, tween(1400, easing = Motion.cssInOut))
                motion.animateTo(0f, tween(1400, easing = Motion.cssInOut))
            }
    }
    Image(
        IconBitmaps.cached(R.drawable.bee) ?: painterResource(R.drawable.bee),
        label,
        Modifier.size(48.dp).graphicsLayer {
            if (!reduced) {
                translationX = (motion.value * 8 - 4).dp.toPx()
                translationY = (-7 * motion.value).dp.toPx()
                rotationZ = motion.value * 6 - 5
            }
        },
    )
}

// app/lib/voice-level.ts: one sample at the centre, then two attenuated copies.
internal fun waveFrame(history: FloatArray, level: Float): List<Float> {
    history.copyInto(history, 1, 0, history.lastIndex)
    history[0] = level.coerceIn(0f, 1f)
    val centre = history.lastIndex
    return List(2 * centre + 1) { i ->
        val distance = abs(i - centre)
        val fraction = distance.toFloat() / centre
        history[distance] * history[distance] * (1f - .85f * fraction * fraction)
    }
}

// Capture only the outgoing transcript. Draft edits always go to the real field.
internal class TranscriptShift(val top: Float, val text: String, val scroll: Int) {
    val time = Animatable(0f)

    fun revealAt(delay: Int) = Motion.fraction(time.value, 210, Motion.reveal, delay)

    fun offset(current: Float) =
        (top - current) * (1f - Motion.fraction(time.value, 290, Motion.lines))

    fun oldOpacity() = 1f - Motion.fraction(time.value, 165, Motion.cssInOut)
}

internal fun Modifier.revealPart(shift: TranscriptShift?, delay: Int, dy: Int): Modifier {
    if (shift == null) return this
    return graphicsLayer {
        alpha = shift.revealAt(delay)
        translationY = (1f - alpha) * dy.dp.toPx()
    }
}
