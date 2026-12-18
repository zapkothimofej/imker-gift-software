@file:OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)

package imker.android

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.interaction.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.foundation.text.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.input.pointer.*
import androidx.compose.ui.platform.*
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.*
import androidx.compose.ui.text.font.*
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import androidx.compose.ui.window.*

val honey = Color(0xFFFFC044)
val brown = Color(0xFF392616)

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
private val faces = java.util.concurrent.ConcurrentHashMap<Pair<Int, Int>, FontFamily>()

private fun allo(size: Int, weight: Int): FontFamily =
    faces.computeIfAbsent(size.coerceIn(9, 32) to weight) { (optical, w) ->
        FontFamily(
            Font(
                R.font.allo,
                weight = FontWeight(w),
                variationSettings =
                    FontVariation.Settings(
                        FontVariation.weight(w),
                        FontVariation.Setting("opsz", optical.toFloat()),
                        FontVariation.Setting("ROND", 50f),
                    ),
            )
        )
    }

fun type(size: Int, weight: Int = 400, spacing: Float = -.192f) =
    TextStyle(
        fontFamily = allo(size, weight),
        fontWeight = FontWeight(weight),
        fontSize = size.sp,
        fontSynthesis = FontSynthesis.None,
        textMotion = TextMotion.Animated,
        lineHeight = (size * 1.45).sp,
        letterSpacing = spacing.sp,
        lineHeightStyle =
            LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None),
    )

val small = type(15)
val caption = type(15, 600)
private val LocalTint = compositionLocalOf { Color.Unspecified }

@Composable
fun Text(
    value: String,
    modifier: Modifier = Modifier,
    style: TextStyle = type(17),
    color: Color = LocalTint.current,
    maxLines: Int = Int.MAX_VALUE,
) {
    BasicText(
        value,
        modifier,
        style.copy(color = if (color.isSpecified) color else colors.ink),
        maxLines = maxLines,
        overflow = TextOverflow.Ellipsis,
    )
}

@Composable
fun Glyph(
    id: Int,
    label: String? = null,
    size: Int = 22,
    color: Color = LocalTint.current,
    rotation: Float = 0f,
) {
    Image(
        painterResource(id),
        label,
        Modifier.size(size.dp).rotate(rotation),
        colorFilter = ColorFilter.tint(if (color.isSpecified) color else colors.ink),
    )
}

@Composable fun Heading(text: String) = Text(text, style = type(21, 650, -.6f))

@Composable
fun Modifier.tap(enabled: Boolean = true, action: () -> Unit): Modifier {
    val source = remember { MutableInteractionSource() }
    val down by source.collectIsPressedAsState()
    return graphicsLayer { alpha = if (down && enabled) .68f else 1f }
        .clickable(source, null, enabled = enabled, role = Role.Button, onClick = action)
}

@Composable
internal fun Modifier.primaryTap(enabled: Boolean = true, action: () -> Unit): Modifier {
    val source = remember { MutableInteractionSource() }
    val down by source.collectIsPressedAsState()
    val reduced = LocalReduced.current
    val progress by
        animateFloatAsState(if (down && enabled) 1f else 0f, tween(120, easing = Motion.out))
    return graphicsLayer {
            if (reduced) alpha = 1f - .15f * progress
            else {
                scaleX = 1f - .03f * progress
                scaleY = scaleX
            }
        }
        .clickable(source, null, enabled = enabled, role = Role.Button, onClick = action)
}

@Composable
fun Modifier.panel(
    radius: Int = 20,
    fill: Color = colors.card,
    stroke: Color = colors.line,
): Modifier {
    val shape = RoundedCornerShape(radius.dp)
    return clip(shape).background(fill).border(1.dp, stroke, shape)
}

@Composable
fun Panel(content: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier.fillMaxWidth().panel().padding(horizontal = 17.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        content = content,
    )
}

@Composable
fun Action(
    label: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    click: () -> Unit,
) {
    val spec = tween<Color>(180, easing = Motion.cssEase)
    val fill by animateColorAsState(if (enabled) honey else colors.disabled, spec)
    val foreground by animateColorAsState(if (enabled) brown else colors.muted, spec)
    Box(
        modifier
            .primaryTap(enabled, click)
            .background(fill, RoundedCornerShape(17.dp))
            .heightIn(min = 54.dp)
            .padding(horizontal = 14.dp, vertical = 8.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(label, style = type(17, 650, 0f), color = foreground)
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
            .clip(CircleShape)
            .tap(enabled, onClick)
            .alpha(if (enabled) 1f else .45f),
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
        modifier.heightIn(min = 44.dp).tap(enabled, onClick).alpha(if (enabled) 1f else .45f),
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
                cursorBrush = SolidColor(colors.ochre),
                textStyle = type(if (label != null) 19 else 16).copy(color = colors.ink),
                decorationBox = { input ->
                    Box {
                        if (value.isEmpty())
                            Text(
                                placeholder,
                                style = type(if (label != null) 19 else 16),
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
    if (LocalReduced.current) {
        Glyph(R.drawable.ic_repeat, size = 22, color = colors.ochre)
        return
    }
    val animation = rememberInfiniteTransition()
    val angle by
        animation.animateFloat(0f, 360f, infiniteRepeatable(tween(1000, easing = LinearEasing)))
    Glyph(R.drawable.ic_repeat, size = 22, color = colors.ochre, rotation = angle)
}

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
                    .background(colors.paper, RoundedCornerShape(topStart = 26.dp, topEnd = 26.dp))
                    .pointerInput(closing) {
                        awaitPointerEventScope {
                            while (true) {
                                val event = awaitPointerEvent(PointerEventPass.Initial)
                                if (closing) event.changes.forEach { it.consume() }
                            }
                        }
                    }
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
