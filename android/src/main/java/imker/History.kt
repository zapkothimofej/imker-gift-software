@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package imker.android

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.focus.*
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.key.*
import androidx.compose.ui.input.nestedscroll.*
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.*
import java.time.*
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.*

private val ruLocale by lazy(LazyThreadSafetyMode.NONE) { Locale.forLanguageTag("ru") }
private val fullDateDe by lazy(LazyThreadSafetyMode.NONE) {
    DateTimeFormatter.ofPattern("d. MMMM yyyy · HH:mm", Locale.GERMAN)
}
private val fullDateRu by lazy(LazyThreadSafetyMode.NONE) {
    DateTimeFormatter.ofPattern("d. MMMM yyyy · HH:mm", ruLocale)
}
private val clockFormat by lazy(LazyThreadSafetyMode.NONE) {
    DateTimeFormatter.ofPattern("HH:mm", Locale.ROOT)
}
private val shortYearDe by lazy(LazyThreadSafetyMode.NONE) {
    DateTimeFormatter.ofPattern("d. MMMM", Locale.GERMANY)
}
private val shortFullDe by lazy(LazyThreadSafetyMode.NONE) {
    DateTimeFormatter.ofPattern("d. MMMM yyyy", Locale.GERMANY)
}
private val shortYearRu by lazy(LazyThreadSafetyMode.NONE) {
    DateTimeFormatter.ofPattern("d MMMM", ruLocale)
}
private val shortFullRu by lazy(LazyThreadSafetyMode.NONE) {
    DateTimeFormatter.ofPattern("d MMMM yyyy\u202f'г.'", ruLocale)
}

fun Logbook.date(value: String): String = runCatching {
    val time = journalInstant(value).atZone(ZoneId.systemDefault())
    time.format(if (ru) fullDateRu else fullDateDe)
}
    .getOrDefault(value)

@Composable
fun Logbook.History(b: Book, tools: @Composable () -> Unit, create: () -> Unit) {
    val wide = LocalWide.current
    val editing = LocalEditing.current.value
    val focus = androidx.compose.ui.platform.LocalFocusManager.current

    var search by rememberSaveable(b.hive.id) { mutableStateOf("") }
    var all by rememberSaveable(b.hive.id) { mutableStateOf(false) }
    var trash by rememberSaveable(b.hive.id) { mutableStateOf(false) }
    val hives = remember(b.journal.hives) { b.journal.active.associateBy { it.id } }
    var outside by rememberSaveable(b.hive.id, search, all, trash) { mutableStateOf<String?>(null) }
    var limit by rememberSaveable(b.hive.id, search, all, trash) { mutableIntStateOf(30) }
    val today = LocalDate.now()
    val query = remember(search, today) { JournalQuery(search, today) }
    val results =
        remember(b.journal, query, all, trash, b.hive.id, limit, outside) {
            b.journal.notes
                .asSequence()
                .filter { n ->
                    n.deleted == trash &&
                        (if (all) n.hiveId in hives else n.hiveId == b.hive.id) &&
                        (trash || n.id == outside || query.matches(n))
                }
                .take(limit + 1)
                .toList()
        }
    val list = results.take(limit)
    var expanded by rememberSaveable(b.hive.id) { mutableStateOf(false) }
    val request = remember { FocusRequester() }
    val activity = androidx.activity.compose.LocalActivity.current as? MainActivity
    if (wide && !trash && !editing && activity != null)
        DisposableEffect(activity, request) {
            activity.findInJournal = { request.requestFocus() }
            onDispose { activity.findInJournal = null }
        }
    val trashCount =
        remember(b.journal.notes, b.hive.id) {
            b.journal.notes.count { it.hiveId == b.hive.id && it.deleted }
        }
    val hasTrash = trashCount > 0
    LaunchedEffect(trashCount) { if (!hasTrash) trash = false }

    val draft = b.draft
    val hasDraft = draft.done.isNotBlank() || draft.next.isNotBlank() || draft.photos.isNotEmpty()
    val action =
        if (hasDraft) t("Entwurf fortsetzen", "Продолжить черновик")
        else t("Neuer Eintrag", "Новая запись")
    if (wide && !trash) {
        Row(
            Modifier.fillMaxWidth().padding(bottom = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(
                t("Volk ", "Улей ") + b.hive.title,
                Modifier.weight(1f),
                type(30, 650, -1f),
                maxLines = 2,
            )
            if (!editing) {
                TextButton(create) { Text(action, style = type(16, 600)) }
                tools()
            }
        }
    }
    Row(
        Modifier.fillMaxWidth().padding(bottom = if (wide) 20.dp else 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        if (!expanded && (!wide || trash))
            Text(
                if (trash) t("Papierkorb", "Корзина") else t("Journal", "Журнал"),
                Modifier.weight(1f),
                type(26, 650, -.9f),
            )
        if (!wide && !trash && !expanded)
            IconButton({ expanded = true }) {
                Glyph(R.drawable.ic_search, t("Einträge durchsuchen", "Поиск по записям"))
            }
        if (expanded || (wide && !trash)) {
            if (!wide) LaunchedEffect(Unit) { request.requestFocus() }
            Field(
                search,
                { search = it },
                (if (wide) Modifier.weight(1f, fill = false).widthIn(max = 232.dp)
                    else Modifier.weight(1f))
                    .focusRequester(request)
                    .onFocusChanged { if (it.hasFocus) expanded = true }
                    .onPreviewKeyEvent { e ->
                        if (e.key == Key.Escape && e.type == KeyEventType.KeyDown) {
                            focus.clearFocus()
                            all = false
                            search = ""
                            expanded = false
                            true
                        } else false
                    },
                placeholder = t("Text oder Datum", "Текст или дата"),
                singleLine = true,
                icon = R.drawable.ic_search,
            )
            if (expanded)
                IconButton({
                    if (search.isEmpty()) {
                        focus.clearFocus()
                        expanded = false
                        all = false
                    } else search = ""
                }) {
                    Glyph(
                        R.drawable.ic_close,
                        if (search.isEmpty()) t("Suche schließen", "Закрыть поиск")
                        else t("Suche leeren", "Очистить поиск"),
                    )
                }
        }
        if (wide && trash) tools()
        if ((!expanded || wide) && hasTrash && !trash)
            TextButton({
                expanded = false
                trash = !trash
                all = false
                search = ""
            }) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                ) {
                    Glyph(
                        if (trash) R.drawable.ic_back else R.drawable.ic_trash,
                        size = 18,
                        color = colors.muted,
                    )
                    Text(
                        if (trash) t("Zurück zu den Einträgen", "Назад к записям")
                        else t("Papierkorb ($trashCount)", "Корзина ($trashCount)"),
                        style = small,
                        color = colors.muted,
                    )
                }
            }
    }
    if (trash)
        TextButton({ trash = false }) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Glyph(R.drawable.ic_down, size = 18, color = colors.muted, rotation = 90f)
                Text(
                    t("Zurück zu den Einträgen", "Назад к записям"),
                    style = small,
                    color = colors.muted,
                )
            }
        }
    if (expanded && hives.size > 1)
        Row(
            Modifier.fillMaxWidth()
                .padding(bottom = 14.dp)
                .background(colors.line.copy(.55f), RoundedCornerShape(17.dp))
                .padding(4.dp)
        ) {
            listOf(false, true).forEach { scope ->
                Box(
                    Modifier.weight(1f)
                        .heightIn(min = 44.dp)
                        .background(
                            if (all == scope) colors.card
                            else androidx.compose.ui.graphics.Color.Transparent,
                            RoundedCornerShape(13.dp),
                        )
                        .tap { all = scope },
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        if (scope) t("Alle Völker", "Все ульи") else t("Dieses Volk", "Этот улей"),
                        style = small,
                        color = if (scope == all) colors.ink else colors.muted,
                    )
                }
            }
        }
    val threshold = with(LocalDensity.current) { 72.dp.toPx() }
    var distance by remember { mutableFloatStateOf(0f) }
    val pull =
        remember(owner, threshold) {
            object : NestedScrollConnection {
                override fun onPostScroll(
                    consumed: Offset,
                    available: Offset,
                    source: NestedScrollSource,
                ): Offset {
                    if (source == NestedScrollSource.UserInput && available.y > 0 && !syncing) {
                        distance = minOf(threshold * 1.25f, distance + available.y)
                        return Offset(0f, available.y)
                    }
                    return Offset.Zero
                }

                override fun onPreScroll(available: Offset, source: NestedScrollSource): Offset {
                    if (distance == 0f || available.y >= 0) return Offset.Zero
                    val used = maxOf(-distance, available.y)
                    distance += used
                    return Offset(0f, used)
                }

                override suspend fun onPreFling(available: Velocity): Velocity {
                    if (distance >= threshold) sync()
                    distance = 0f
                    return Velocity.Zero
                }
            }
        }
    if (distance > 0f)
        Box(
            Modifier.fillMaxWidth().height((distance / threshold * 44).dp),
            contentAlignment = Alignment.Center,
        ) {
            Glyph(
                R.drawable.ic_repeat,
                size = 20,
                color = colors.ochre,
                rotation = distance / threshold * 180,
            )
        }
    LazyColumn(
        Modifier.fillMaxSize()
            .then(if (owner.isEmpty()) Modifier else Modifier.nestedScroll(pull)),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        contentPadding = PaddingValues(bottom = 32.dp),
    ) {
        if (!wide && hasDraft && !trash && !expanded && list.isNotEmpty())
            item {
                Column(
                    Modifier.fillMaxWidth()
                        .panel(18, colors.cream, colors.cream)
                        .tap(action = create)
                        .padding(16.dp)
                ) {
                    Text(action, style = caption, color = colors.ochre)
                    Text(
                        draft.done.ifBlank {
                            draft.next.ifBlank { t("Foto der Durchsicht", "Фото осмотра") }
                        },
                        maxLines = 1,
                    )
                }
            }
        if (list.isEmpty())
            item {
                Column(
                    Modifier.fillMaxWidth(),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Box(
                        Modifier.size(72.dp).background(colors.cream, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        Glyph(R.drawable.ic_book, size = 32, color = colors.accent)
                    }
                    Spacer(Modifier.height(18.dp))
                    Text(
                        if (expanded) t("Keine passenden Einträge", "Ничего не найдено")
                        else if (hasTrash)
                            t("Alle Einträge im Papierkorb", "Все записи в корзине")
                        else t("Noch keine Einträge", "Пока нет записей"),
                        style = type(24, 640, -1f),
                    )
                    if (expanded)
                        TextButton({
                            search = ""
                            request.requestFocus()
                        }) {
                            Text(t("Suche zurücksetzen", "Сбросить поиск"))
                        }
                    if (!wide && !trash && !expanded) {
                        Text(
                            if (hasTrash)
                                t(
                                    "Im Papierkorb kannst du sie wiederherstellen.",
                                    "Откройте корзину, чтобы вернуть запись.",
                                )
                            else
                                t(
                                    "Halte die erste Durchsicht dieses Volkes fest.",
                                    "Добавьте первый осмотр этого улья.",
                                ),
                            Modifier.widthIn(max = 250.dp).padding(top = 8.dp, bottom = 24.dp),
                            type(16)
                                .copy(
                                    textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                                    lineHeight = 23.sp,
                                ),
                            colors.muted,
                        )
                        if (!wide) Action(action, Modifier.width(220.dp), click = create)
                    }
                }
            }
        items(list, key = { it.id }) { n ->
            if (n.id == outside && !query.matches(n))
                Text(
                    t(
                        "Gespeichert. Der Eintrag passt nicht mehr zur Suche.",
                        "Сохранено. Запись больше не соответствует запросу.",
                    ),
                    style = caption,
                    color = colors.leaf,
                )
            Entry(
                n = n,
                hive = if (all) hives[n.hiveId]?.title else null,
                photos = b.albums[n.id].orEmpty(),
                photosMissing = n.photoCount != null && n.id !in b.albums,
            ) {
                if (search.isNotBlank()) outside = it
            }
        }
        if (results.size > limit)
            item {
                Secondary(t("Mehr anzeigen", "Показать ещё"), Modifier.fillMaxWidth()) {
                    limit += 30
                }
            }
    }
}

@Composable
private fun Logbook.SavedBadge(noteId: String, deleted: Boolean) {
    if (savedId == noteId && !deleted && !pending && !storageProblem)
        Text(
            t("✓ Gespeichert", "✓ Сохранено"),
            Modifier.padding(top = 3.dp).enterJournal(),
            style = type(16, 600),
            color = colors.leaf,
        )
}

@Composable
private fun Logbook.Entry(
    n: Note,
    hive: String?,
    photos: List<String>,
    photosMissing: Boolean,
    afterEdit: (String) -> Unit,
) {
    var menu by remember { mutableStateOf(false) }
    var edit by rememberSaveable { mutableStateOf(false) }
    var done by rememberSaveable { mutableStateOf("") }
    var next by rememberSaveable { mutableStateOf("") }
    var original by remember { mutableStateOf(n) }
    var history by remember { mutableStateOf(false) }
    val edits = remember(n.changes) { n.changes.filter { it.kind == "edit" } }
    // The day is a key: "Heute" must turn into a date after midnight.
    val headingDate = remember(n.createdAt, ru, LocalDate.now()) { shortDate(n.createdAt) }
    val headingStyle = remember { type(20, 650, -.45f).copy(lineHeight = 25.6.sp) }
    Panel {
        if (hive != null) Text(t("Volk ", "Улей ") + hive, style = caption, color = colors.ochre)
        Row(verticalAlignment = Alignment.CenterVertically) {
            FlowRow(
                Modifier.weight(1f),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalArrangement = Arrangement.Center,
            ) {
                Text(headingDate, style = headingStyle)
                SavedBadge(n.id, n.deleted)
            }
            if (!n.deleted) {
                IconButton({
                    done = n.work
                    next = n.plan
                    original = n
                    edit = true
                }) {
                    Box(
                        Modifier.size(36.dp).background(colors.paper, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        Glyph(R.drawable.ic_edit, t("Bearbeiten", "Изменить"), 20)
                    }
                }
                IconButton({ menu = true }) {
                    Box(
                        Modifier.size(36.dp).background(colors.paper, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        Glyph(R.drawable.ic_trash, t("Löschen", "Удалить"), 18, colors.rust)
                    }
                }
            }
        }
        Translation(listOf(n.work, n.plan)) { translations ->
            if (n.work.isNotBlank()) {
                if (n.plan.isNotBlank())
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Glyph(R.drawable.ic_check, size = 16, color = colors.leaf)
                        Text(t("Erledigt", "Сделано"), style = caption, color = colors.leaf)
                    }
                Text(n.work, style = type(18))
                Translated(translations.firstOrNull())
            }
            if (photosMissing)
                Text(t("Fotos nicht lokal verfügbar", "Фото недоступны на устройстве"))
            Photos(photos)
            if (n.plan.isNotBlank()) Plan(n.plan, translations.getOrNull(1))
        }
        undo
            ?.takeIf { it.first == n.id && !n.deleted && n.changes.isEmpty() }
            ?.let { (_, original) ->
                TextButton({
                    val current = book ?: return@TextButton
                    put(current.commit(current.journal.update(n.change("edit", original, ""))))
                    markSaved(n.id)
                    undo = null
                }) {
                    Text(
                        if (n.plan.isBlank()) t("Originaltext wiederherstellen", "Вернуть исходный текст")
                        else t("Zuordnung rückgängig machen", "Отменить распределение"),
                        style = small,
                    )
                }
            }
        if (n.deleted)
            TextButton({
                val current = book ?: return@TextButton
                put(current.commit(current.journal.update(n.change("restore"))))
            }) {
                Text(t("Wiederherstellen", "Восстановить"), style = caption, color = colors.leaf)
            }
        if (!n.deleted && edits.isNotEmpty()) {
            HorizontalDivider()
            Row(
                Modifier.fillMaxWidth().heightIn(min = 44.dp).tap { history = !history },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    t("Frühere Versionen", "Предыдущие версии") + " (" + edits.size + ")",
                    Modifier.weight(1f),
                    style = caption,
                    color = colors.muted,
                )
                Glyph(
                    if (history) R.drawable.ic_up else R.drawable.ic_down,
                    size = 18,
                    color = colors.muted,
                )
            }
            if (history) {
                val versions =
                    listOf(Triple(n.createdAt, n.done, n.next)) +
                        edits.dropLast(1).map {
                            Triple(it.at, it.done.orEmpty(), it.next.orEmpty())
                        }
                for ((at, a, z) in versions.reversed()) {
                    Column(
                        Modifier.fillMaxWidth()
                            .background(colors.paper, roundedShape(14))
                            .padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Text(date(at), style = caption)
                        if (a.isNotBlank())
                            Text(t("Erledigt · ", "Сделано · ") + a, style = type(16))
                        if (z.isNotBlank())
                            Text(
                                t("Nächste Durchsicht · ", "Следующий осмотр · ") + z,
                                style = type(16),
                            )
                        if ((a + z).isNotBlank())
                            TextButton({
                                val current = book ?: return@TextButton
                                put(current.commit(current.journal.update(n.change("edit", a, z))))
                                markSaved(n.id)
                                afterEdit(n.id)
                                history = false
                            }) {
                                Text(
                                    t("Diese Version wiederherstellen", "Вернуть эту версию"),
                                    style = caption,
                                    color = colors.leaf,
                                )
                            }
                    }
                }
            }
        }
    }
    if (menu) {
        val current = book
        if (current != null)
            Sheet({ menu = false }) {
                Column(
                    Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(22.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    SheetTitle(t("Eintrag löschen?", "Удалить запись?")) { menu = false }
                    Text(headingDate, style = type(18, 650))
                    Text(
                        t("Volk ", "Улей ") +
                            current.journal.hives.first { it.id == n.hiveId }.title +
                            " · " +
                            n.work.ifBlank { n.plan }.take(90)
                    )
                    Text(
                        t(
                            "Du kannst den Eintrag im Papierkorb dieses Volkes wiederherstellen.",
                            "Запись можно восстановить из корзины этого улья.",
                        ),
                        color = colors.muted,
                    )
                    Box(
                        Modifier.fillMaxWidth()
                            .heightIn(min = 54.dp)
                            .background(
                                androidx.compose.ui.graphics.Color(0xFFAD362B),
                                roundedShape(17),
                            )
                            .primaryTap {
                                menu = false
                                val latest = book ?: return@primaryTap
                                put(latest.commit(latest.journal.update(n.change("delete"))))
                            },
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            t("In den Papierkorb", "В корзину"),
                            style = type(16, 650),
                            color = androidx.compose.ui.graphics.Color.White,
                        )
                    }
                    Secondary(
                        t("Abbrechen", "Отмена"),
                        Modifier.fillMaxWidth(),
                        sheetDismiss { menu = false },
                    )
                }
            }
    }
    if (edit) {
        val current = book
        if (current != null) {
            val state = LocalEditing.current
            DisposableEffect(state) {
                state.value = true
                onDispose { state.value = false }
            }
            EditEntry(current, original, done, next, { done = it }, { next = it }, { edit = false }) {
                val latest = book ?: return@EditEntry
                if (original != n)
                    error = t("Eintrag wurde inzwischen geändert.", "Запись уже изменена.")
                else {
                    put(
                        latest.commit(
                            latest.journal.update(n.change("edit", done.trim(), next.trim()))
                        )
                    )
                    markSaved(n.id)
                    afterEdit(n.id)
                    edit = false
                }
            }
        }
    }
}

@Composable
fun Logbook.Plan(text: String, translation: String? = null) {
    Column(
        Modifier.fillMaxWidth()
            .background(honey.copy(.16f), roundedShape(14))
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Glyph(R.drawable.ic_next, size = 16, color = colors.ochre)
            Text(t("Nächste Durchsicht", "Следующий осмотр"), style = caption, color = colors.ochre)
        }
        Text(text, style = type(18))
        Translated(translation)
    }
}

fun Logbook.shortDate(value: String): String = runCatching {
    val stamp = journalInstant(value).atZone(ZoneId.systemDefault())
    val today = LocalDate.now()
    if (stamp.toLocalDate() == today)
        t("Heute, ", "Сегодня, ") + stamp.format(clockFormat)
    else {
        val sameYear = stamp.year == today.year
        val fmt =
            if (ru) {
                if (sameYear) shortYearRu else shortFullRu
            } else {
                if (sameYear) shortYearDe else shortFullDe
            }
        stamp.format(fmt)
    }
}
    .getOrDefault(value)
