@file:OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)

package imker.android

import android.content.Context
import android.content.res.Resources
import android.graphics.BitmapFactory
import android.graphics.Typeface
import android.graphics.fonts.Font as PlatformFont
import android.graphics.fonts.FontFamily as PlatformFontFamily
import android.graphics.fonts.FontStyle as PlatformFontStyle
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.interaction.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.foundation.text.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.painter.BitmapPainter
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.input.pointer.*
import androidx.compose.ui.layout.Measurable
import androidx.compose.ui.layout.MeasureResult
import androidx.compose.ui.layout.MeasureScope
import androidx.compose.ui.node.CompositionLocalConsumerModifierNode
import androidx.compose.ui.node.DelegatableNode
import androidx.compose.ui.node.LayoutModifierNode
import androidx.compose.ui.node.currentValueOf
import androidx.compose.ui.platform.*
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.*
import androidx.compose.ui.text.font.*
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import androidx.compose.ui.window.*
import java.io.FileInputStream
import java.nio.ByteBuffer
import java.nio.channels.FileChannel
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

val honey = Color(0xFFFFC044)
val brown = Color(0xFF392616)

@Immutable
class Paper(dark: Boolean) {
    val accent = if (dark) Color(0xFFFFBF70) else Color(0xFF945B05)
    val ink = if (dark) Color(0xFFFFF3DE) else brown
    val paper = if (dark) Color(0xFF191612) else Color(0xFFFAF7EF)
    val card = if (dark) Color(0xFF302A23) else Color(0xFFFFFEFA)
    val muted = if (dark) Color(0xFFC9BCAA) else Color(0xFF6A6154)
    val line = if (dark) Color(0xFF504639) else Color(0xFFE5DFD1)
    val leaf = if (dark) Color(0xFFA7D6A5) else Color(0xFF3E6444)
    val ochre = if (dark) Color(0xFFFFBF70) else Color(0xFFA44C0B)
    val cream = if (dark) Color(0xFF493516) else Color(0xFFFFF0C9)
    val disabled = if (dark) Color(0xFF39342D) else Color(0xFFE9E8E2)
    val rust = if (dark) Color(0xFFFF998C) else Color(0xFFAD362B)
}

val LocalPaper = staticCompositionLocalOf { Paper(false) }
val colors
    @Composable get() = LocalPaper.current

// The browser uses font-optical-sizing: auto. Allo's default opsz of 14
// produces visibly wider headings. Match the CSS size, independent of screen density.
// Decompress allo.ttf once into a direct ByteBuffer on a background thread and reuse
// zero-copy views for every (opsz, wght) variation instead of re-reading the 2.4 MB resource
// on the main thread for every distinct size/weight pair.
internal object AlloFonts {
    private val faces = ConcurrentHashMap<Int, FontFamily>(48)
    private val styles = ConcurrentHashMap<Long, TextStyle>(64)
    private val latch = CountDownLatch(1)
    @Volatile private var started = false
    @Volatile private var buffer: ByteBuffer? = null
    @Volatile private var baseFont: PlatformFont? = null

    private val startupFaces =
        arrayOf(
            28 to 690,
            15 to 690,
            18 to 400,
            20 to 650,
            17 to 650,
            17 to 400,
            15 to 400,
            15 to 600,
        )

    private val deferredFaces =
        arrayOf(
            16 to 600,
            16 to 650,
            20 to 550,
            21 to 650,
            24 to 640,
            26 to 650,
            32 to 640,
        )

    fun warmUp(context: Context, scope: CoroutineScope) {
        if (started) return
        synchronized(this) {
            if (started) return
            started = true
        }
        val resources = context.applicationContext.resources
        scope.launch {
            try {
                @android.annotation.SuppressLint("ResourceType")
                val mapped =
                    runCatching {
                        resources.openRawResourceFd(R.font.allo)?.use { afd ->
                            FileInputStream(afd.fileDescriptor).channel.map(
                                FileChannel.MapMode.READ_ONLY,
                                afd.startOffset,
                                afd.length,
                            )
                        }
                    }.getOrNull()
                val readyBuf =
                    if (mapped != null) mapped.asReadOnlyBuffer()
                    else {
                        @android.annotation.SuppressLint("ResourceType")
                        val bytes = resources.openRawResource(R.font.allo).use { it.readBytes() }
                        val direct = ByteBuffer.allocateDirect(bytes.size)
                        direct.put(bytes)
                        direct.flip()
                        direct.asReadOnlyBuffer()
                    }
                buffer = readyBuf
                if (android.os.Build.VERSION.SDK_INT >= 31) {
                    baseFont =
                        runCatching { PlatformFont.Builder(readyBuf.duplicate()).build() }
                            .getOrNull()
                }
            } catch (_: Throwable) {
                buffer = null
                baseFont = null
            } finally {
                latch.countDown()
            }
            if (buffer != null) {
                // Pre-build only the first screen's faces sequentially on a single background
                // thread so they overlap Activity/Compose init without starving CPU cores.
                for ((size, weight) in startupFaces) {
                    face(size, weight)
                }
                kotlinx.coroutines.delay(450)
                for ((size, weight) in deferredFaces) {
                    face(size, weight)
                }
            }
        }
    }

    fun face(size: Int, weight: Int): FontFamily {
        val optical = size.coerceIn(9, 32)
        val key = (optical shl 12) or weight
        faces[key]?.let { return it }
        if (started) {
            try {
                latch.await()
            } catch (_: InterruptedException) {
                Thread.currentThread().interrupt()
            }
        }
        return faces.computeIfAbsent(key) {
            val base = baseFont
            val buf = buffer
            val built =
                if (base != null && android.os.Build.VERSION.SDK_INT >= 31) {
                    try {
                        val font =
                            PlatformFont.Builder(base)
                                .setWeight(weight)
                                .setSlant(PlatformFontStyle.FONT_SLANT_UPRIGHT)
                                .setFontVariationSettings("'wght' $weight, 'opsz' $optical")
                                .build()
                        val typeface =
                            Typeface.CustomFallbackBuilder(PlatformFontFamily.Builder(font).build())
                                .setSystemFallback("sans-serif")
                                .build()
                        FontFamily(typeface)
                    } catch (_: Throwable) {
                        null
                    }
                } else if (buf != null) {
                    try {
                        val font =
                            PlatformFont.Builder(buf.duplicate())
                                .setWeight(weight)
                                .setSlant(PlatformFontStyle.FONT_SLANT_UPRIGHT)
                                .setFontVariationSettings("'wght' $weight, 'opsz' $optical")
                                .build()
                        val typeface =
                            Typeface.CustomFallbackBuilder(PlatformFontFamily.Builder(font).build())
                                .setSystemFallback("sans-serif")
                                .build()
                        FontFamily(typeface)
                    } catch (_: Throwable) {
                        null
                    }
                } else null
            built
                ?: FontFamily(
                    Font(
                        R.font.allo,
                        weight = FontWeight(weight),
                        variationSettings =
                            FontVariation.Settings(
                                FontVariation.weight(weight),
                                FontVariation.Setting("opsz", optical.toFloat()),
                            ),
                    )
                )
        }
    }

    private val centeredLineHeight =
        LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None)

    fun style(size: Int, weight: Int, spacing: Float): TextStyle {
        val key =
            (size.toLong() shl 44) or
                (weight.toLong() shl 32) or
                (spacing.toRawBits().toLong() and 0xFFFFFFFFL)
        styles[key]?.let { return it }
        return styles.computeIfAbsent(key) {
            TextStyle(
                fontFamily = face(size, weight),
                fontWeight = FontWeight(weight),
                fontSize = size.sp,
                fontSynthesis = FontSynthesis.None,
                lineHeight = (size * 1.45).sp,
                letterSpacing = spacing.sp,
                lineHeightStyle = centeredLineHeight,
            )
        }
    }
}

fun type(size: Int, weight: Int = 400, spacing: Float = -.192f): TextStyle =
    AlloFonts.style(size, weight, spacing)

val small
    get() = type(15)
val caption
    get() = type(15, 600)
private val LocalTint = compositionLocalOf { Color.Unspecified }

@Composable
fun Text(
    value: String,
    modifier: Modifier = Modifier,
    style: TextStyle = type(17),
    color: Color = LocalTint.current,
    maxLines: Int = Int.MAX_VALUE,
) {
    val resolved = if (color.isSpecified) color else colors.ink
    BasicText(
        value,
        modifier,
        style,
        maxLines = maxLines,
        overflow = TextOverflow.Ellipsis,
        color = { resolved },
    )
}

internal object IconBitmaps {
    private val cache = ConcurrentHashMap<Int, Painter>(48)
    @Volatile private var started = false

    private val startupIcons =
        intArrayOf(
            R.drawable.ic_settings,
            R.drawable.ic_down,
            R.drawable.ic_camera,
            R.drawable.ic_image,
            R.drawable.ic_mic,
            R.drawable.ic_edit,
            R.drawable.ic_book,
            R.drawable.ic_hive,
            R.drawable.bee,
        )

    fun warmUp(context: Context, scope: CoroutineScope) {
        if (started) return
        started = true
        val res = context.applicationContext.resources
        scope.launch {
            for (id in startupIcons) {
                decode(res, id)
            }
        }
    }

    fun decode(res: Resources, id: Int): Painter? {
        cache[id]?.let { return it }
        val bmp = BitmapFactory.decodeResource(res, id) ?: return null
        val painter = BitmapPainter(bmp.asImageBitmap())
        return cache.putIfAbsent(id, painter) ?: painter
    }

    fun cached(id: Int): Painter? = cache[id]
}

@Composable
fun Glyph(
    id: Int,
    label: String? = null,
    size: Int = 22,
    color: Color = LocalTint.current,
    rotation: Float = 0f,
) {
    val resolved = if (color.isSpecified) color else colors.ink
    val tint = remember(resolved) { ColorFilter.tint(resolved) }
    val base = Modifier.size(size.dp)
    val res = LocalContext.current.resources
    val painter =
        IconBitmaps.cached(id)
            ?: remember(id) { IconBitmaps.decode(res, id) }
            ?: painterResource(id)
    Image(
        painter,
        label,
        if (rotation == 0f) base else base.graphicsLayer { rotationZ = rotation },
        colorFilter = tint,
    )
}

@Composable fun Heading(text: String) = Text(text, style = type(21, 650, -.6f))

private object TapIndication : IndicationNodeFactory {
    override fun create(interactionSource: InteractionSource): DelegatableNode =
        TapIndicationNode(interactionSource)

    override fun hashCode(): Int = 1001

    override fun equals(other: Any?): Boolean = other === this
}

private class TapIndicationNode(private val interactionSource: InteractionSource) :
    Modifier.Node(), LayoutModifierNode {
    private val pressed = mutableStateOf(false)

    override fun onAttach() {
        coroutineScope.launch {
            var count = 0
            interactionSource.interactions.collect { interaction ->
                when (interaction) {
                    is PressInteraction.Press -> count++
                    is PressInteraction.Release,
                    is PressInteraction.Cancel -> count = (count - 1).coerceAtLeast(0)
                }
                pressed.value = count > 0
            }
        }
    }

    override fun MeasureScope.measure(
        measurable: Measurable,
        constraints: Constraints,
    ): MeasureResult {
        val placeable = measurable.measure(constraints)
        return layout(placeable.width, placeable.height) {
            if (pressed.value) {
                placeable.placeWithLayer(0, 0) { alpha = .68f }
            } else {
                placeable.place(0, 0)
            }
        }
    }
}

private object PrimaryTapIndication : IndicationNodeFactory {
    override fun create(interactionSource: InteractionSource): DelegatableNode =
        PrimaryTapIndicationNode(interactionSource)

    override fun hashCode(): Int = 1002

    override fun equals(other: Any?): Boolean = other === this
}

private val primaryTapSpec = tween<Float>(120, easing = Motion.out)

private class PrimaryTapIndicationNode(private val interactionSource: InteractionSource) :
    Modifier.Node(), LayoutModifierNode, CompositionLocalConsumerModifierNode {
    private var anim: Animatable<Float, AnimationVector1D>? = null
    private val progress = mutableFloatStateOf(0f)

    override fun onAttach() {
        coroutineScope.launch {
            var count = 0
            interactionSource.interactions.collect { interaction ->
                when (interaction) {
                    is PressInteraction.Press -> count++
                    is PressInteraction.Release,
                    is PressInteraction.Cancel -> count = (count - 1).coerceAtLeast(0)
                }
                val target = if (count > 0) 1f else 0f
                val a = anim ?: Animatable(0f).also { anim = it }
                launch { a.animateTo(target, primaryTapSpec) { progress.floatValue = value } }
            }
        }
    }

    override fun MeasureScope.measure(
        measurable: Measurable,
        constraints: Constraints,
    ): MeasureResult {
        val placeable = measurable.measure(constraints)
        return layout(placeable.width, placeable.height) {
            val p = progress.floatValue
            if (p == 0f) {
                placeable.place(0, 0)
            } else {
                val reduced = currentValueOf(LocalReduced)
                placeable.placeWithLayer(0, 0) {
                    if (reduced) alpha = 1f - .15f * p
                    else {
                        val s = 1f - .03f * p
                        scaleX = s
                        scaleY = s
                    }
                }
            }
        }
    }
}

fun Modifier.tap(enabled: Boolean = true, action: () -> Unit): Modifier =
    clickable(
        interactionSource = null,
        indication = TapIndication,
        enabled = enabled,
        role = Role.Button,
        onClick = action,
    )

internal fun Modifier.primaryTap(enabled: Boolean = true, action: () -> Unit): Modifier =
    clickable(
        interactionSource = null,
        indication = PrimaryTapIndication,
        enabled = enabled,
        role = Role.Button,
        onClick = action,
    )

private val panelShapes = ConcurrentHashMap<Int, RoundedCornerShape>(16)

internal fun roundedShape(radius: Int): RoundedCornerShape =
    panelShapes[radius] ?: panelShapes.computeIfAbsent(radius) { RoundedCornerShape(it.dp) }

@Composable
fun Modifier.panel(
    radius: Int = 20,
    fill: Color = colors.card,
    stroke: Color = colors.line,
    strokeWidth: Dp = 1.dp,
): Modifier {
    val shape = roundedShape(radius)
    return background(fill, shape).border(strokeWidth, stroke, shape)
}

@Composable
fun Panel(content: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier.fillMaxWidth().panel().padding(horizontal = 17.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        content = content,
    )
}

private val actionSpec = tween<Float>(180, easing = Motion.cssEase)

@Composable
fun Action(
    label: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    click: () -> Unit,
) {
    val progress = remember { Animatable(if (enabled) 1f else 0f) }
    var initialized by remember { mutableStateOf(enabled) }
    if (enabled != initialized) {
        LaunchedEffect(enabled) {
            initialized = enabled
            progress.animateTo(if (enabled) 1f else 0f, actionSpec)
        }
    }
    val disabledFill = colors.disabled
    val mutedText = colors.muted
    Box(
        modifier
            .primaryTap(enabled, click)
            .drawWithCache {
                val r = CornerRadius(17.dp.toPx(), 17.dp.toPx())
                onDrawBehind {
                    drawRoundRect(
                        lerp(disabledFill, honey, progress.value),
                        cornerRadius = r,
                    )
                }
            }
            .heightIn(min = 54.dp)
            .padding(horizontal = 14.dp, vertical = 8.dp),
        contentAlignment = Alignment.Center,
    ) {
        BasicText(
            label,
            style = type(17, 650, 0f),
            overflow = TextOverflow.Ellipsis,
            color = { lerp(mutedText, brown, progress.value) },
        )
    }
}

@Composable
fun IconButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    content: @Composable () -> Unit,
) {
    Box(
        modifier
            .size(44.dp)
            .tap(enabled, onClick)
            .then(if (enabled) Modifier else Modifier.alpha(.45f)),
        contentAlignment = Alignment.Center,
    ) {
        content()
    }
}

@Composable
fun CircleButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) = IconButton(onClick, modifier.background(colors.paper, CircleShape), content = content)

@Composable
fun TextButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    content: @Composable () -> Unit,
) {
    Box(
        modifier
            .heightIn(min = 44.dp)
            .tap(enabled, onClick)
            .then(if (enabled) Modifier else Modifier.alpha(.45f)),
        contentAlignment = Alignment.CenterStart,
    ) {
        CompositionLocalProvider(LocalTint provides colors.ochre) { content() }
    }
}

@Composable
fun HorizontalDivider() {
    Spacer(Modifier.fillMaxWidth().height(1.dp).background(colors.line))
}

@Composable
fun Field(
    value: String,
    change: (String) -> Unit,
    modifier: Modifier = Modifier,
    label: (@Composable () -> Unit)? = null,
    singleLine: Boolean = false,
    isError: Boolean = false,
    minLines: Int = 1,
    placeholder: String = "",
    icon: Int? = null,
) {
    val source = remember { MutableInteractionSource() }
    val focused by source.collectIsFocusedAsState()
    val ink = colors.ink
    val ochre = colors.ochre
    val textSize = if (label != null) 19 else 16
    val fieldStyle = remember(textSize, ink) { type(textSize).copy(color = ink) }
    val cursor = remember(ochre) { SolidColor(ochre) }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(5.dp)) {
        label?.invoke()
        Row(
            Modifier.fillMaxWidth()
                .panel(
                    16,
                    stroke =
                        if (isError) colors.rust else if (focused) colors.ochre else colors.line,
                )
                .heightIn(min = if (label != null) 60.dp else 46.dp)
                .padding(horizontal = if (label != null) 16.dp else 12.dp, vertical = 9.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            if (icon != null) Glyph(icon, size = 19, color = colors.muted)
            BasicTextField(
                value,
                change,
                Modifier.weight(1f),
                singleLine = singleLine,
                minLines = minLines,
                interactionSource = source,
                cursorBrush = cursor,
                textStyle = fieldStyle,
                decorationBox = { input ->
                    Box {
                        if (value.isEmpty())
                            Text(
                                placeholder,
                                style = type(textSize),
                                color = colors.muted,
                                maxLines = 1,
                            )
                        input()
                    }
                },
            )
        }
    }
}

@Composable
fun Waiting() {
    val tintColor = colors.ochre
    if (LocalReduced.current) {
        Glyph(R.drawable.ic_repeat, size = 22, color = tintColor)
        return
    }
    val animation = rememberInfiniteTransition()
    val angle =
        animation.animateFloat(0f, 360f, infiniteRepeatable(tween(1000, easing = LinearEasing)))
    val tint = remember(tintColor) { ColorFilter.tint(tintColor) }
    val res = LocalContext.current.resources
    val painter =
        IconBitmaps.cached(R.drawable.ic_repeat)
            ?: remember { IconBitmaps.decode(res, R.drawable.ic_repeat) }
            ?: painterResource(R.drawable.ic_repeat)
    Image(
        painter,
        null,
        Modifier.size(22.dp).graphicsLayer { rotationZ = angle.value },
        colorFilter = tint,
    )
}

private val sheetShape = RoundedCornerShape(topStart = 26.dp, topEnd = 26.dp)

private val LocalDismiss = compositionLocalOf<(() -> Unit)?> { null }

@Composable
internal fun RemoveWindowAnimation() {
    val host = LocalView.current.parent as? DialogWindowProvider
    DisposableEffect(host) {
        host?.window?.setDimAmount(0f)
        host?.window?.setWindowAnimations(0)
        onDispose {}
    }
}

@Composable
fun Sheet(close: () -> Unit, content: @Composable () -> Unit) {
    val reduced = LocalReduced.current
    val position = remember { Animatable(0f) }
    var closing by remember { mutableStateOf(false) }
    val finish by rememberUpdatedState(close)
    val dismiss: () -> Unit = remember { { closing = true } }
    LaunchedEffect(closing, reduced) {
        position.animateTo(
            if (closing) 0f else 1f,
            tween(
                if (reduced) 120 else if (closing) 200 else 250,
                easing = if (reduced && !closing) Motion.out else Motion.drawer,
            ),
        )
        if (closing) finish()
    }
    Dialog(
        dismiss,
        properties =
            DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false),
    ) {
        RemoveWindowAnimation()
        Box(Modifier.fillMaxSize().imePadding(), contentAlignment = Alignment.BottomCenter) {
            Spacer(
                Modifier.matchParentSize()
                    .background(Color(0x5C201E18))
                    .clickable(remember { MutableInteractionSource() }, null, onClick = dismiss)
            )
            Column(
                Modifier.widthIn(max = 600.dp)
                    .fillMaxWidth()
                    .statusBarsPadding()
                    .graphicsLayer {
                        if (reduced) alpha = position.value
                        else translationY = size.height * (1f - position.value)
                    }
                    .background(colors.paper, sheetShape)
                    .then(
                        if (closing)
                            Modifier.pointerInput(Unit) {
                                awaitPointerEventScope {
                                    while (true) {
                                        val event = awaitPointerEvent(PointerEventPass.Initial)
                                        event.changes.forEach { it.consume() }
                                    }
                                }
                            }
                        else Modifier
                    )
                    .navigationBarsPadding()
                    .padding(bottom = 18.dp)
            ) {
                CompositionLocalProvider(LocalDismiss provides dismiss) { content() }
            }
        }
    }
}

@Composable internal fun sheetDismiss(close: () -> Unit) = LocalDismiss.current ?: close

@Composable
fun Logbook.Confirm(
    title: String,
    description: String,
    yes: String,
    close: () -> Unit,
    accept: () -> Unit,
) {
    Sheet(close) {
        Column(
            Modifier.padding(22.dp).verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            SheetTitle(title, close)
            Text(description)
            Action(yes, Modifier.fillMaxWidth()) {
                close()
                accept()
            }
            TextButton(sheetDismiss(close)) { Text(t("Abbrechen", "Отмена")) }
        }
    }
}

@Composable
fun Logbook.SheetTitle(title: String, close: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 44.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(title, Modifier.weight(1f), type(23, 650, -.8f))
        IconButton(sheetDismiss(close), Modifier.offset(x = 8.dp)) {
            Glyph(R.drawable.ic_close, t("Schließen", "Закрыть"), 20)
        }
    }
}

@Composable
fun SettingRow(
    icon: Int,
    label: String,
    danger: Boolean = false,
    arrow: Boolean = false,
    click: () -> Unit,
) {
    Row(
        Modifier.fillMaxWidth()
            .heightIn(min = if (arrow) 56.dp else 50.dp)
            .tap(action = click)
            .padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Glyph(icon, size = 19, color = if (danger) colors.rust else colors.ochre)
        Text(
            label,
            Modifier.weight(1f),
            type(if (arrow) 16 else 17, 500),
            if (danger) colors.rust else colors.ink,
        )
        if (arrow) Glyph(R.drawable.ic_down, size = 17, rotation = -90f, color = colors.muted)
    }
}

@Composable
fun Secondary(label: String, modifier: Modifier = Modifier, click: () -> Unit) {
    Box(
        modifier.panel(17).heightIn(min = 54.dp).tap(action = click).padding(horizontal = 8.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(label, style = type(17, 650, 0f))
    }
}
