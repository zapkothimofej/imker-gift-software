package imker.android

import android.Manifest
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.unit.*
import androidx.compose.ui.window.*
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import kotlinx.coroutines.*

@Composable
fun Logbook.EditEntry(
    b: Book,
    note: Note,
    done: String,
    next: String,
    work: (String) -> Unit,
    plan: (String) -> Unit,
    close: () -> Unit,
    save: () -> Unit,
) {
    val dirty = done != note.work || next != note.plan
    var discard by remember { mutableStateOf(false) }
    var target by remember { mutableStateOf(false) }
    var recording by remember { mutableStateOf<Voice?>(null) }
    var partial by remember { mutableStateOf("") }
    var notice by remember { mutableStateOf(false) }
    var job by remember { mutableStateOf<Job?>(null) }
    var problem by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    val permission =
        rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (!granted)
                problem =
                    t(
                        "Mikrofon gesperrt. Du kannst weiterhin schreiben.",
                        "Нет доступа к микрофону.",
                    )
            else {
                val voice = Voice(voiceRu)
                recording = voice
                partial = ""
                problem = ""
                job = scope.launch {
                    try {
                        val text = voice.record { partial = it }
                        val split = Split.summarize(text, target)
                        if (split.first.isNotBlank()) work((done + " " + split.first).trim())
                        if (split.second.isNotBlank()) plan((next + " " + split.second).trim())
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        problem = t("Diktat fehlgeschlagen.", "Ошибка диктовки.")
                    } finally {
                        recording = null
                        partial = ""
                    }
                }
            }
        }
    DisposableEffect(Unit) { onDispose { recording?.cancel() } }
    LifecycleEventEffect(Lifecycle.Event.ON_STOP) { recording?.stop = true }
    fun cancel() {
        if (recording != null) recording?.stop = true else if (dirty) discard = true else close()
    }
    val density = androidx.compose.ui.platform.LocalDensity.current
    Dialog(
        { cancel() },
        DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false),
    ) {
        RemoveWindowAnimation()
        CompositionLocalProvider(androidx.compose.ui.platform.LocalDensity provides density) {
            val wide = LocalWide.current
            BoxWithConstraints(
                Modifier.widthIn(max = 1600.dp).fillMaxSize(),
                contentAlignment = Alignment.TopEnd,
            ) {
                val panel =
                    if (wide)
                        Modifier.width(maxOf(380.dp, (maxWidth - 233.dp) * (.92f / 1.92f)))
                            .fillMaxHeight()
                    else Modifier.fillMaxSize()

                Column(
                    panel
                        .background(colors.paper)
                        .enterJournal(editor = true)
                        .safeDrawingPadding()
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 22.dp, vertical = 18.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Row(
                        Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        TextButton({ cancel() }) {
                            Text(t("Abbrechen", "Отмена"), style = type(16), color = colors.ink)
                        }
                        Text(
                            t("Volk ", "Улей ") +
                                b.journal.hives.first { it.id == note.hiveId }.title,
                            style = type(16, 600),
                            maxLines = 1,
                        )
                    }
                    Column(Modifier.padding(vertical = 4.dp)) {
                        Text(
                            t("Eintrag bearbeiten", "Изменить запись"),
                            style = type(30, 640, -1.2f),
                        )
                        Text(date(note.createdAt), style = small, color = colors.muted)
                    }
                    for (future in listOf(false, true)) {
                        val active = recording != null && target == future
                        val value = if (future) next else done
                        val heading =
                            t(
                                if (future) "Nächste Durchsicht" else "Erledigt",
                                if (future) "Следующий осмотр" else "Сделано",
                            )
                        Column(
                            Modifier.fillMaxWidth()
                                .panel(
                                    fill =
                                        if (future) honey.copy(.12f).compositeOver(colors.card)
                                        else colors.card
                                )
                                .padding(start = 17.dp, end = 13.dp, top = 16.dp, bottom = 13.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(9.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Box(
                                    Modifier.size(28.dp)
                                        .background(
                                            if (future) colors.cream else colors.leaf.copy(.15f),
                                            CircleShape,
                                        ),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Glyph(
                                        if (future) R.drawable.ic_next else R.drawable.ic_check,
                                        size = 18,
                                        color = if (future) colors.accent else colors.leaf,
                                    )
                                }
                                Text(
                                    heading,
                                    style = type(17, 650),
                                    color = if (future) colors.accent else colors.ink,
                                )
                            }
                            BasicTextField(
                                if (active) (value + " " + partial).trim() else value,
                                if (future) plan else work,
                                Modifier.fillMaxWidth().heightIn(min = 77.dp),
                                minLines = 3,
                                maxLines = 8,
                                readOnly = recording != null,
                                textStyle =
                                    type(18, spacing = 0f)
                                        .copy(color = colors.ink, lineHeight = 25.sp),
                                cursorBrush = SolidColor(colors.accent),
                                decorationBox = { input ->
                                    Box {
                                        if (value.isEmpty() && !active)
                                            Text(
                                                if (future)
                                                    t(
                                                        "Zum Beispiel „Futter prüfen“",
                                                        "Например, проверить корм",
                                                    )
                                                else
                                                    t(
                                                        "Was hast du heute gemacht?",
                                                        "Что вы сделали сегодня?",
                                                    ),
                                                color = colors.muted,
                                                style = type(18),
                                            )
                                        input()
                                    }
                                },
                            )
                            if (!future) Photos(b.albums[note.id].orEmpty())
                            Row(
                                Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                if (active) VoiceStatus(recording!!, Modifier.weight(1f))
                                else
                                    Column(Modifier.weight(1f)) {
                                        Translation(listOf(value), recording != null)
                                    }
                                RecordButton(
                                    if (active) recording else null,
                                    recording == null || active,
                                    t("Diktieren", "Диктовать") + " · " + heading,
                                ) {
                                    if (active) {
                                        if (recording?.phase == Voice.Phase.Recording)
                                            recording?.stop = true
                                        else {
                                            job?.cancel()
                                            recording?.cancel()
                                        }
                                    } else {
                                        target = future
                                        if (speechAccepted)
                                            permission.launch(Manifest.permission.RECORD_AUDIO)
                                        else notice = true
                                    }
                                }
                            }
                        }
                    }
                    if (problem.isNotEmpty()) Text(problem, color = colors.rust)
                    Action(
                        t("Änderungen speichern", "Сохранить изменения"),
                        Modifier.fillMaxWidth(),
                        dirty && (done + next).isNotBlank() && recording == null,
                        save,
                    )
                }
            }
        }
        if (notice)
            SpeechNotice({ notice = false }) { permission.launch(Manifest.permission.RECORD_AUDIO) }
        if (discard)
            Confirm(
                t("Änderungen verwerfen?", "Отменить изменения?"),
                t("Der bisherige Eintrag bleibt erhalten.", "Запись останется без изменений."),
                t("Verwerfen", "Отменить"),
                { discard = false },
                close,
            )
    }
}
