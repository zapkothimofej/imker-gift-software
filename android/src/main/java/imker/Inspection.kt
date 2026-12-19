@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package imker.android

import android.Manifest
import androidx.activity.compose.*
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.*
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.gestures.rememberTransformableState
import androidx.compose.foundation.gestures.transformable
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.focus.*
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.*
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.platform.*
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.*
import androidx.compose.ui.window.Dialog
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import java.io.File
import java.time.*
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.*

private object LocalPhotoCache {
    private val cache =
        object : LruCache<String, ImageBitmap>(16 * 1024 * 1024) {
            override fun sizeOf(key: String, value: ImageBitmap): Int =
                value.width * value.height * 2
        }

    fun get(key: String): ImageBitmap? = cache.get(key)

    fun decode(file: File, maxPx: Int): ImageBitmap? {
        val key = "${file.path}:$maxPx"
        cache.get(key)?.let { return it }
        if (!file.isFile) return null
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(file.path, bounds)
        val w = bounds.outWidth
        val h = bounds.outHeight
        if (w <= 0 || h <= 0) return null
        var sample = 1
        val longest = maxOf(w, h)
        while (longest / (sample * 2) >= maxPx) sample *= 2
        val opts =
            BitmapFactory.Options().apply {
                inSampleSize = sample
                inPreferredConfig = Bitmap.Config.RGB_565
            }
        val bmp = BitmapFactory.decodeFile(file.path, opts) ?: return null
        val image = bmp.asImageBitmap()
        cache.put(key, image)
        return image
    }
}

@Composable
private fun LocalPhoto(
    file: File?,
    contentDescription: String?,
    modifier: Modifier,
    contentScale: ContentScale,
    maxPx: Int,
    onError: () -> Unit = {},
) {
    val cacheKey = if (file != null) "${file.path}:$maxPx" else null
    val initial = remember(cacheKey) { cacheKey?.let { LocalPhotoCache.get(it) } }
    val image by
        produceState(initial, cacheKey) {
            if (value != null) return@produceState
            if (file == null) {
                onError()
                return@produceState
            }
            val loaded = withContext(Dispatchers.IO) { LocalPhotoCache.decode(file, maxPx) }
            if (loaded == null) onError() else value = loaded
        }
    val bmp = image
    if (bmp != null) {
        Image(bmp, contentDescription, modifier, contentScale = contentScale)
    } else {
        Box(modifier.background(colors.line.copy(alpha = .25f)))
    }
}

@Composable
fun Logbook.Photos(ids: List<String>, remove: ((String) -> Unit)? = null) {
    var zoom by remember { mutableStateOf<String?>(null) }
    if (ids.isNotEmpty())
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            ids.forEach { id ->
                Box {
                    var missing by remember(id) { mutableStateOf(false) }
                    val file = remember(storage, id) { storage?.image(id) }
                    if (missing)
                        Text(
                            t("Foto nicht verfügbar", "Фото недоступно"),
                            Modifier.width(76.dp),
                            style = small,
                            color = colors.muted,
                        )
                    else
                        LocalPhoto(
                            file,
                            t("Foto öffnen", "Открыть фото"),
                            Modifier.size(
                                    if (remove == null) 76.dp else 64.dp,
                                    if (remove == null) 60.dp else 64.dp,
                                )
                                .clip(roundedShape(12))
                                .clickable { zoom = id },
                            ContentScale.Crop,
                            maxPx = 256,
                            onError = { missing = true },
                        )
                    if (remove != null)
                        CircleButton(
                            { remove(id) },
                            Modifier.align(Alignment.TopEnd).size(34.dp),
                        ) {
                            Glyph(R.drawable.ic_close, t("Foto entfernen", "Убрать фото"), 18)
                        }
                }
            }
        }
    zoom?.takeIf { it in ids }?.let { id ->
        Dialog(
            { zoom = null },
            androidx.compose.ui.window.DialogProperties(
                usePlatformDefaultWidth = false,
                decorFitsSystemWindows = false,
            ),
        ) {
            Box(
                Modifier.fillMaxSize().background(Color(0xFF111111)).safeDrawingPadding(),
                contentAlignment = Alignment.Center,
            ) {
                val pager = rememberPagerState(initialPage = ids.indexOf(id)) { ids.size }
                HorizontalPager(pager, Modifier.fillMaxSize()) { page ->
                    var scale by remember(ids[page], pager.settledPage) { mutableFloatStateOf(1f) }
                    var offset by remember(ids[page], pager.settledPage) { mutableStateOf(Offset.Zero) }
                    var size by remember { mutableStateOf(IntSize.Zero) }
                    val transform = rememberTransformableState { centroid, factor, pan, _ ->
                        val before = scale
                        scale = (scale * factor).coerceIn(1f, 5f)
                        val x = size.width * (scale - 1) / 2
                        val y = size.height * (scale - 1) / 2
                        val center = Offset(size.width / 2f, size.height / 2f)
                        val focus = if (centroid.x.isFinite() && centroid.y.isFinite()) centroid - center else Offset.Zero
                        val target = focus + (offset - focus) * (scale / before) + pan
                        offset = Offset(target.x.coerceIn(-x, x), target.y.coerceIn(-y, y))
                    }
                    val pageFile = remember(storage, ids[page]) { storage?.image(ids[page]) }
                    Box(Modifier.fillMaxSize().clipToBounds(), contentAlignment = Alignment.Center) {
                        LocalPhoto(
                            pageFile,
                            t("Foto", "Фото") + " ${page + 1} / ${ids.size}",
                            Modifier.fillMaxWidth().fillMaxHeight(.9f)
                                .onSizeChanged { size = it }
                                .transformable(transform, canPan = { scale > 1f })
                                .clickable {
                                    if (scale == 1f) zoom = null
                                    else { scale = 1f; offset = Offset.Zero }
                                }
                                .graphicsLayer {
                                    scaleX = scale
                                    scaleY = scale
                                    translationX = offset.x
                                    translationY = offset.y
                                },
                            ContentScale.Fit,
                            maxPx = 1440,
                        )
                    }
                }
                if (ids.size > 1) Text(
                    "${pager.currentPage + 1} / ${ids.size}",
                    Modifier.align(Alignment.BottomCenter).padding(16.dp),
                    color = Color.White,
                )
                IconButton(
                    { zoom = null },
                    Modifier.align(Alignment.TopEnd)
                        .padding(14.dp)
                        .background(Color(0xBB222222), CircleShape),
                ) {
                    Glyph(R.drawable.ic_close, t("Schließen", "Закрыть"), 22, Color.White)
                }
            }
        }
    }
}

@Composable
fun Logbook.Inspection(b: Book, busy: (Boolean) -> Unit, saved: () -> Unit) {
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current
    val haptic = LocalHapticFeedback.current
    val d = b.draft
    var future by rememberSaveable(b.hive.id) { mutableStateOf(false) }
    var disclose by remember { mutableStateOf(false) }
    var demo by remember { mutableStateOf(false) }
    var voice by remember { mutableStateOf<Voice?>(null) }
    var retry by remember { mutableStateOf<Voice?>(null) }
    var partial by remember { mutableStateOf("") }
    var dictationJob by remember { mutableStateOf<Job?>(null) }
    var micError by remember { mutableStateOf("") }
    val locked = voice != null || adding
    val reduced = LocalReduced.current
    val scroll = rememberScrollState()
    var fieldTop by remember(b.hive.id) { mutableFloatStateOf(0f) }
    var shift by remember(b.hive.id) { mutableStateOf<TranscriptShift?>(null) }
    LaunchedEffect(shift, reduced) {
        val motion = shift ?: return@LaunchedEffect
        if (!reduced) motion.time.animateTo(300f, tween(300, easing = LinearEasing))
        if (shift === motion) shift = null
    }
    LaunchedEffect(locked) { busy(locked) }
    DisposableEffect(Unit) {
        onDispose {
            voice?.cancel()
            busy(false)
        }
    }
    LifecycleEventEffect(Lifecycle.Event.ON_STOP) { voice?.stop = true }
    fun listen(v: Voice, again: Boolean = false) {
        val hive = b.hive.id
        voice = v
        partial = ""
        micError = ""
        dictationJob = scope.launch {
            try {
                val text =
                    if (again) withContext(Dispatchers.IO) { v.retry() }
                    else v.record { partial = it }
                val current = book ?: return@launch
                val draft = current.drafts[hive] ?: Draft()
                val edited = draft.append(text, future)
                if (
                    !reduced &&
                        draft.next.isBlank() &&
                        edited.next.isNotBlank() &&
                        current.hive.id == hive
                ) {
                    shift =
                        TranscriptShift(fieldTop, (draft.done + " " + partial).trim(), scroll.value)
                }
                put(current.copy(drafts = current.drafts + (hive to edited)))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (v.phase == Voice.Phase.Starting)
                    micError = t("Mikrofon nicht verfügbar.", "Микрофон недоступен.")
                else retry = v
            } finally {
                voice = null
            }
        }
    }
    val permission =
        rememberLauncherForActivityResult(RequestPermission()) {
            if (it) listen(Voice(voiceRu))
            else
                micError =
                    t(
                        "Mikrofon gesperrt. Du kannst weiterhin schreiben.",
                        "Нет доступа к микрофону. Можно писать вручную.",
                    )
        }
    val picker = rememberLauncherForActivityResult(PickMultipleVisualMedia(3)) { addPhotos(it) }
    var cameraOpen by remember { mutableStateOf(false) }
    val camera =
        rememberLauncherForActivityResult(RequestPermission()) { granted ->
            if (granted) cameraOpen = true
            else
                error =
                    t(
                        "Kamera gesperrt. Wähle ein Foto aus der Galerie.",
                        "Нет доступа к камере. Выберите фото из галереи.",
                    )
        }
    if (cameraOpen) CameraSheet { cameraOpen = false }
    val canSave = d.done.isNotBlank() || d.next.isNotBlank() || d.photos.isNotEmpty()
    val request = remember { FocusRequester() }
    var options by remember(b.hive.id) { mutableStateOf(false) }
    var discard by remember(b.hive.id) { mutableStateOf(false) }
    var plan by rememberSaveable(b.hive.id) { mutableStateOf(false) }
    val last =
        remember(b.journal.notes, b.hive.id) {
            b.journal.notes.firstOrNull { it.hiveId == b.hive.id && !it.deleted }
        }
    val showPlan = plan || d.next.isNotEmpty()
    val todayDate = LocalDate.now()
    val today = remember(todayDate, ru) { BootCache.today(todayDate, ru) }
    val lastDate = remember(last?.createdAt, ru, todayDate) { last?.let { shortDate(it.createdAt) } }
    val reminderText =
        remember(last, ru, todayDate) {
            last?.let {
                if (it.plan.isBlank()) it.work
                else
                    Split.visitReminder(
                        it.plan,
                        journalInstant(it.createdAt).atZone(ZoneId.systemDefault()).toLocalDate(),
                        todayDate,
                        t("Heute", "Сегодня"),
                        t("Morgen", "Завтра"),
                    )
            }
        }
    var focused by remember { mutableStateOf(false) }
    var expanded by remember(b.hive.id) { mutableStateOf(false) }
    fun record(next: Boolean) {
        focus.clearFocus()
        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
        if (voice != null) {
            if (voice?.phase == Voice.Phase.Recording) voice?.stop = true
            else {
                dictationJob?.cancel()
                voice?.cancel()
            }
        } else {
            future = next
            micError = ""
            if (speechAccepted) permission.launch(Manifest.permission.RECORD_AUDIO)
            else disclose = true
        }
    }
    fun save() {
        focus.clearFocus()
        val parts =
            if (!d.dictated && d.next.isBlank() && !plan) Split.split(d.done.trim(), false)
            else null
        val revised =
            if (d.done.isBlank() && d.next.isBlank() && d.photos.isNotEmpty())
                d.copy(done = t("Foto der Durchsicht", "Фото осмотра"))
            else if (parts != null && parts.second.isNotBlank())
                d.copy(
                    done = parts.first,
                    next = if (parts.first.isBlank()) d.done else parts.second,
                )
            else d
        val result = b.edit(revised).save()
        undo =
            if (d.original != null) result.journal.notes.first().id to d.original
            else if (d != revised && d.done.isNotBlank()) result.journal.notes.first().id to d.done
            else null
        markSaved(result.journal.notes.first().id)
        put(result)
        saved()
    }
    val ink = colors.ink
    val ochre = colors.ochre
    val lines = remember(ink) { ink.copy(alpha = .13f) }
    val notebookBaseStyle = remember { type(18, spacing = 0f).copy(lineHeight = 32.sp) }
    val notebookTextStyle = remember(ink) { notebookBaseStyle.copy(color = ink) }
    val notebookCursor = remember(ochre) { SolidColor(ochre) }

    val neededDp =
        ((if (last != null || b.journal.notes.isEmpty()) 68 else 0) +
            236 +
            66 +
            (if (showPlan) 102 else 0) +
            (if (d.photos.isEmpty()) 0 else 92) +
            (if (hasCyrillic(d.done) || hasCyrillic(d.next)) 100 else 0))
            .dp
    val outerScroll = rememberScrollState()
    val viewportHeight = remember { intArrayOf(0) }
    // Single-pass viewport-minimum layout: avoids BoxWithConstraints' SubcomposeLayout
    // (which triggers a second Compose:recompose + applyChanges during onMeasure on Frame 1).
    Layout(
        modifier = Modifier.fillMaxSize(),
        content = {
            Column(
                Modifier.fillMaxSize().verticalScroll(outerScroll).layout { measurable, constraints ->
                    val minH = maxOf(viewportHeight[0], neededDp.roundToPx())
                    val placeable =
                        measurable.measure(
                            constraints.copy(minHeight = maxOf(constraints.minHeight, minH))
                        )
                    layout(placeable.width, placeable.height) { placeable.place(0, 0) }
                }
            ) {
            if (last != null) {
                Row(
                    Modifier.fillMaxWidth()
                        .heightIn(min = 56.dp)
                        .tap(!locked) { expanded = !expanded }
                        .padding(horizontal = 2.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f)) {
                        val title =
                            if (last.plan.isBlank()) t("Letzter Besuch", "Последний осмотр")
                            else t("Beim letzten Mal geplant", "План с прошлого осмотра")
                        Text(
                            title + " · " + lastDate.orEmpty(),
                            style = caption,
                            color = colors.ochre,
                        )
                        Text(
                            reminderText.orEmpty(),
                            maxLines = if (expanded) Int.MAX_VALUE else 1,
                        )
                        if (expanded && last.plan.isNotBlank() && last.work.isNotBlank())
                            Text(last.work, color = colors.muted)
                    }
                    Glyph(
                        R.drawable.ic_down,
                        size = 18,
                        color = colors.muted,
                        rotation = if (expanded) 180f else 0f,
                    )
                }
                Spacer(Modifier.height(12.dp))
            } else if (b.journal.notes.isEmpty()) {
                Row(
                    Modifier.fillMaxWidth()
                        .background(colors.cream, roundedShape(16))
                        .tap(!locked) { demo = true }
                        .padding(start = 10.dp, end = 14.dp, top = 8.dp, bottom = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Box(
                        Modifier.size(40.dp).background(honey, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        Canvas(Modifier.size(18.dp)) {
                            drawPath(
                                Path().apply {
                                    moveTo(size.width * .31f, 3.dp.toPx())
                                    lineTo(size.width * .81f, size.height * .5f)
                                    lineTo(size.width * .31f, size.height - 3.dp.toPx())
                                    close()
                                },
                                brown,
                            )
                        }
                    }
                    Text(
                        t("So geht eine Durchsicht", "Как сделать запись"),
                        Modifier.weight(1f),
                        type(17, 620, 0f),
                    )
                    Glyph(R.drawable.ic_down, size = 18, color = colors.muted, rotation = -90f)
                }
                Spacer(Modifier.height(12.dp))
            }
            val space = 12.dp
            Column(
                Modifier.fillMaxWidth()
                    .weight(1f)
                    .panel(
                        stroke = if (focused || voice != null) colors.accent else colors.line,
                        strokeWidth = if (focused || voice != null) 2.dp else 1.dp,
                    )
                    .pointerInput(shift) {
                        if (shift != null)
                            awaitPointerEventScope {
                                while (true) {
                                    val event = awaitPointerEvent(PointerEventPass.Initial)
                                    if (event.type == PointerEventType.Press) {
                                        shift = null
                                        break
                                    }
                                }
                            }
                    }
                    .padding(17.dp),
                verticalArrangement = Arrangement.spacedBy(space),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(today, Modifier.weight(1f), type(20, 650, -.6f))
                    Box(Modifier.size(44.dp).tap(!locked) { options = true }, contentAlignment = Alignment.Center) {
                        Image(IconBitmaps.cached(R.drawable.bee) ?: painterResource(R.drawable.bee),
                            t("Eintragsoptionen", "Параметры записи"), Modifier.size(30.dp))
                    }
                }
                if (showPlan)
                    Row(
                        Modifier.revealPart(shift, 90, -5),
                        horizontalArrangement = Arrangement.spacedBy(9.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(
                            Modifier.size(28.dp).background(colors.leaf.copy(.15f), CircleShape),
                            contentAlignment = Alignment.Center,
                        ) {
                            Glyph(R.drawable.ic_check, size = 18, color = colors.leaf)
                        }
                        Text(t("Erledigt", "Сделано"), style = type(16, 650), color = colors.leaf)
                    }
                val hint = t("Was hast du heute gemacht?", "Что вы сделали сегодня?")
                val preview = if (!future && voice != null) partial else ""
                val movement = shift
                Box(
                    Modifier.weight(1f)
                        .fillMaxWidth()
                        .onPlaced { fieldTop = it.positionInParent().y }
                        .graphicsLayer { translationY = movement?.offset(fieldTop) ?: 0f }
                        .clipToBounds()
                        .notebookLines(lines) { scroll.value }
                ) {
                    BasicTextField(
                        if (preview.isEmpty()) d.done else (d.done + " " + preview).trim(),
                        {
                            put(b.edit(d.copy(done = it, original = null)))
                        },
                        Modifier.fillMaxSize()
                            .focusRequester(request)
                            .onFocusChanged { focused = it.isFocused }
                            .semantics { contentDescription = hint }
                            .verticalScroll(scroll),
                        readOnly = locked,
                        cursorBrush = notebookCursor,
                        textStyle = notebookTextStyle,
                        decorationBox = { input ->
                            Box {
                                if (d.done.isEmpty() && preview.isEmpty())
                                    Text(
                                        hint,
                                        style = notebookBaseStyle,
                                        color = colors.muted,
                                    )
                                input()
                            }
                        },
                    )
                    if (movement != null)
                        Box(
                            Modifier.matchParentSize()
                                .graphicsLayer { alpha = movement.oldOpacity() }
                                .background(colors.card)
                                .notebookLines(lines) { movement.scroll }
                                .clearAndSetSemantics {}
                        ) {
                            Text(
                                movement.text,
                                Modifier.fillMaxWidth()
                                    .wrapContentHeight(align = Alignment.Top, unbounded = true)
                                    .graphicsLayer { translationY = -movement.scroll.toFloat() },
                                style = notebookBaseStyle,
                            )
                        }
                }
                if (showPlan)
                    Column(
                        Modifier.fillMaxWidth()
                            .revealPart(shift, 70, 12)
                            .background(honey.copy(.12f), RoundedCornerShape(14.dp))
                            .padding(horizontal = 12.dp, vertical = 6.dp)
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(
                                Modifier.size(28.dp).background(colors.cream, CircleShape),
                                contentAlignment = Alignment.Center,
                            ) {
                                Glyph(R.drawable.ic_next, size = 18, color = colors.accent)
                            }
                            Spacer(Modifier.width(9.dp))
                            Text(
                                t("Nächste Durchsicht", "Следующий осмотр"),
                                Modifier.weight(1f),
                                type(16, 650),
                                colors.ochre,
                            )
                            IconButton({ record(true) }, enabled = !locked) {
                                Glyph(
                                    R.drawable.ic_mic,
                                    t("Plan diktieren", "Диктовать план"),
                                    21,
                                    colors.ochre,
                                )
                            }
                        }
                        FieldPlan(
                            if (future && voice != null) (d.next + " " + partial).trim()
                            else d.next,
                            locked,
                            t("Zum Beispiel „Futter prüfen“", "Например, проверить корм"),
                        ) {
                            plan = true
                            put(b.edit(d.copy(next = it, original = null)))
                        }
                        Translation(listOf(d.next), locked)
                    }
                Column(
                    Modifier.fillMaxWidth().revealPart(shift, 0, 3),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Photos(d.photos) { put(b.edit(d.copy(photos = d.photos - it))) }
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        if (voice == null) {
                            if (d.photos.size < 3) {
                                IconButton(
                                    {
                                        camera.launch(Manifest.permission.CAMERA)
                                    },
                                    enabled = !adding,
                                ) {
                                    Box(
                                        Modifier.size(36.dp).background(colors.paper, CircleShape),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        Glyph(
                                            R.drawable.ic_camera,
                                            t("Foto aufnehmen", "Сделать фото"),
                                            21,
                                        )
                                    }
                                }
                                Spacer(Modifier.width(2.dp))
                                IconButton(
                                    {
                                        picker.launch(
                                            PickVisualMediaRequest(PickVisualMedia.ImageOnly)
                                        )
                                    },
                                    enabled = !adding,
                                ) {
                                    Box(
                                        Modifier.size(36.dp).background(colors.paper, CircleShape),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        Glyph(
                                            R.drawable.ic_image,
                                            t("Foto wählen", "Выбрать фото"),
                                            20,
                                        )
                                    }
                                }
                            }
                            if (adding) Waiting()
                        } else voice?.let { VoiceStatus(it, Modifier.weight(1f)) }
                        if (voice == null) Spacer(Modifier.weight(1f))
                        RecordButton(
                            voice,
                            !adding,
                            t("Arbeit per Sprache erfassen", "Записать выполненную работу голосом"),
                        ) {
                            record(false)
                        }
                    }
                    if (micError.isNotEmpty()) AlertText(micError)
                    Translation(listOf(d.done), locked)
                }
            }
            Spacer(Modifier.height(12.dp))
            Action(
                t("Eintrag speichern", "Сохранить запись"),
                Modifier.fillMaxWidth(),
                canSave && !locked,
            ) {
                save()
            }
        }
        },
    ) { measurables, constraints ->
        viewportHeight[0] = if (constraints.hasBoundedHeight) constraints.maxHeight else 0
        val placeable = measurables.single().measure(constraints)
        layout(placeable.width, placeable.height) { placeable.place(0, 0) }
    }
    if (options) Sheet({ options = false }) {
        Column(Modifier.padding(22.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            SheetTitle(t("Eintragsoptionen", "Параметры записи")) { options = false }
            Action(t("Nächste Durchsicht", "Следующий осмотр"), Modifier.fillMaxWidth()) {
                options = false
                plan = true
            }
            if (canSave) Secondary(t("Entwurf verwerfen", "Удалить черновик"), Modifier.fillMaxWidth()) {
                options = false
                discard = true
            }
        }
    }
    if (discard) Confirm(
        t("Entwurf verwerfen?", "Удалить черновик?"),
        t("Text und Fotos dieses Entwurfs werden entfernt.", "Текст и фотографии черновика будут удалены."),
        t("Verwerfen", "Удалить"), { discard = false },
    ) {
        discard = false
        plan = false
        shift = null
        micError = ""
        retry = null
        put(b.copy(drafts = b.drafts - b.hive.id))
    }
    if (disclose)
        SpeechNotice({ disclose = false }) { permission.launch(Manifest.permission.RECORD_AUDIO) }
    if (demo) Demo({ demo = false }) { request.requestFocus() }
    retry?.let { v ->
        Confirm(
            t("Diktat fehlgeschlagen", "Ошибка диктовки"),
            t("Aufnahme erneut zur Erkennung senden?", "Отправить запись повторно?"),
            t("Erneut versuchen", "Повторить"),
            { retry = null },
        ) {
            listen(v, true)
        }
    }
}

@Composable
private fun FieldPlan(text: String, locked: Boolean, hint: String, change: (String) -> Unit) {
    BasicTextField(
        text,
        change,
        Modifier.fillMaxWidth().heightIn(min = 38.dp).semantics { contentDescription = hint },
        maxLines = 3,
        readOnly = locked,
        textStyle = type(18).copy(color = colors.ink),
        cursorBrush = SolidColor(colors.ochre),
        decorationBox = { input ->
            Box {
                if (text.isEmpty()) Text(hint, color = colors.muted)
                input()
            }
        },
    )
}

private enum class DemoStep {
    Idle,
    Playing,
    Review,
    Saved,
}

@Composable
fun Logbook.Demo(close: () -> Unit, start: (() -> Unit)? = null) {
    var step by rememberSaveable { mutableStateOf(DemoStep.Idle) }
    var word by rememberSaveable { mutableIntStateOf(1) }
    val example =
        t(
            "Honigraum aufgesetzt. In einer Woche prüfen, ob die Bienen ihn annehmen.",
            "Поставил магазин. Через неделю проверю, осваивают ли его пчёлы.",
        )
    val words = remember(example) { example.split(" ") }
    LaunchedEffect(step) {
        if (step == DemoStep.Playing) {
            while (word < words.size) {
                delay(220)
                word++
            }
            step = DemoStep.Review
        }
    }
    Sheet(close) {
        Column(
            Modifier.fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(start = 22.dp, end = 22.dp, top = 17.dp, bottom = 4.dp)
        ) {
            SheetTitle(t("So geht eine Durchsicht", "Пример осмотра"), close)
            Text(
                t(
                    "Wähle dein Volk, sprich deine Beobachtung ein und speichere sie im Journal.",
                    "Выберите улей, продиктуйте наблюдения и сохраните их в журнале.",
                ),
                Modifier.padding(vertical = 16.dp),
            )
            Column(
                Modifier.fillMaxWidth()
                    .panel(20, colors.paper)
                    .heightIn(min = 174.dp)
                    .padding(17.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        t("Volk 3 · 10. Mai", "Улей 3 · 10 мая"),
                        Modifier.weight(1f),
                        type(20, 650, -.6f),
                    )
                    Image(painterResource(R.drawable.bee), null, Modifier.size(28.dp))
                }
                Text(
                    when (step) {
                        DemoStep.Idle -> t("Was hast du heute gemacht?", "Что вы сделали сегодня?")
                        DemoStep.Playing -> words.take(word).joinToString(" ")
                        else -> example
                    },
                    style = type(18, spacing = 0f),
                )
            }
            Spacer(Modifier.height(12.dp))
            val (icon, title) =
                when (step) {
                    DemoStep.Idle ->
                        R.drawable.ic_mic to t("Beispieldiktat starten", "Запустить пример")
                    DemoStep.Playing -> R.drawable.ic_next to t("Zum Ergebnis", "К результату")
                    DemoStep.Review ->
                        R.drawable.ic_book to t("Im Beispiel speichern", "Сохранить в примере")
                    DemoStep.Saved ->
                        R.drawable.ic_repeat to t("Noch einmal abspielen", "Повторить")
                }
            Row(
                Modifier.fillMaxWidth()
                    .heightIn(min = 54.dp)
                    .background(honey, RoundedCornerShape(17.dp))
                    .primaryTap {
                        step =
                            when (step) {
                                DemoStep.Idle,
                                DemoStep.Saved -> {
                                    word = 1
                                    DemoStep.Playing
                                }
                                DemoStep.Playing -> DemoStep.Review
                                DemoStep.Review -> DemoStep.Saved
                            }
                    },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
            ) {
                Glyph(icon, size = 20, color = brown)
                Text(title, style = type(16, 650, 0f), color = brown)
            }
            Text(
                if (step == DemoStep.Saved)
                    t("Beispieleintrag für Volk 3 gespeichert", "Пример сохранён для улья 3")
                else t("Beispiel ohne Mikrofonzugriff", "Пример без доступа к микрофону"),
                Modifier.align(Alignment.CenterHorizontally).padding(top = 8.dp, bottom = 36.dp),
                type(14),
                colors.muted,
            )
            Box(
                Modifier.fillMaxWidth()
                    .background(colors.ink, RoundedCornerShape(17.dp))
                    .heightIn(min = 54.dp)
                    .primaryTap {
                        close()
                        start?.invoke()
                    },
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    if (start == null) t("Zurück zu den Einstellungen", "Вернуться к настройкам")
                    else t("Loslegen", "Начать"),
                    style = type(18, 650, 0f),
                    color = colors.card,
                )
            }
        }
    }
}

@Composable
fun Logbook.SpeechNotice(close: () -> Unit, accept: () -> Unit) {
    Confirm(
        t("Diktieren", "Диктовка"),
        t(
            "ElevenLabs wandelt deine Aufnahme in Text um. Falls die direkte Verbindung scheitert, senden wir die Aufnahme über unseren Server bei Vercel erneut an ElevenLabs. Du kannst bis zu drei Minuten sprechen oder ohne Mikrofon tippen.",
            "ElevenLabs преобразует запись в текст. Если прямое соединение не сработает, мы повторно отправим запись в ElevenLabs через наш сервер на Vercel. Можно говорить до трёх минут или вводить текст без микрофона.",
        ),
        t("Zustimmen und diktieren", "Согласиться и диктовать"),
        close,
    ) {
        acceptSpeech()
        accept()
    }
}

private fun Modifier.notebookLines(color: Color, scroll: () -> Int) = drawBehind {
    val step = 32.sp.toPx()
    var y = step - 1.dp.toPx() - scroll() % step
    while (y < size.height) {
        drawLine(color, Offset(0f, y), Offset(size.width, y), 1.dp.toPx())
        y += step
    }
}
