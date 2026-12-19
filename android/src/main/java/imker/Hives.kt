@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package imker.android

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.key.*
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.*
import androidx.core.net.toUri

@Composable
fun Logbook.Hives(b: Book, select: (Int) -> Unit) {
    val j = b.journal
    var editor by remember { mutableStateOf<Hive?>(null) }
    val activeHives = remember(j.hives) { j.active }
    val archived =
        remember(j.hives, b.hive.id) { j.hives.filter { it.archived && it.id != b.hive.id } }
    val lastByHive =
        remember(j.notes) {
            buildMap<String, Note> {
                for (n in j.notes) {
                    if (!n.deleted && n.hiveId !in this) put(n.hiveId, n)
                }
            }
        }
    val context = LocalContext.current
    var selected by remember { mutableStateOf<Hive?>(null) }
    var siteEditor by remember { mutableStateOf<Hive?>(null) }
    var removing by remember { mutableStateOf<Hive?>(null) }
    var sorting by remember { mutableStateOf(false) }
    var siteFilter by remember { mutableStateOf("") }
    val sites = remember(activeHives) { activeHives.mapNotNull { it.site?.name }.distinct() }
    val grid = rememberLazyGridState()
    val activeSite = siteFilter.takeIf { it in sites && !sorting }.orEmpty()
    val rows =
        remember(activeHives, activeSite) {
            if (activeSite.isEmpty()) activeHives
            else activeHives.filter { it.site?.name == activeSite }
        }
    var target by remember { mutableStateOf<String?>(null) }
    fun reorder(from: String, to: String) {
        val hives = j.hives.toMutableList()
        val a = hives.indexOfFirst { it.id == from }
        val z = hives.indexOfFirst { it.id == to }
        if (a >= 0 && z >= 0 && a != z) {
            hives.add(z, hives.removeAt(a))
            put(b.commit(j.copy(hives = hives)))
        }
    }
    Row(
        Modifier.fillMaxWidth().padding(bottom = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        if (sorting) {
            Text(
                t("Zum Verschieben am rechten Symbol ziehen", "Перетащите улей за значок справа"),
                Modifier.weight(1f),
                style = small,
                color = colors.muted,
            )
            Action(t("Fertig", "Готово")) { sorting = false }
        } else {
            Row(
                Modifier.panel(14, colors.paper)
                    .tap { editor = Hive("") }
                    .heightIn(min = 44.dp)
                    .padding(horizontal = 17.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Glyph(R.drawable.ic_plus, size = 19)
                Text(t("Neues Volk", "Новый улей"), style = type(16, 600, 0f))
            }
            Spacer(Modifier.weight(1f))
            if (owner.isEmpty() && j.active.size > 1)
                TextButton({
                    sorting = true
                    siteFilter = ""
                }) {
                    Row(
                        Modifier.padding(end = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Glyph(R.drawable.ic_drag, size = 18, color = colors.muted)
                        Text(
                            t("Sortieren", "Порядок"),
                            style = type(15, 600, 0f),
                            color = colors.muted,
                        )
                    }
                }
        }
    }
    val single = owner.isNotEmpty() && j.active.size == 1
    if (!single && !sorting && sites.isNotEmpty()) {
        Row(
            Modifier.fillMaxWidth()
                .padding(bottom = 12.dp)
                .background(colors.line.copy(.55f), RoundedCornerShape(17.dp))
                .horizontalScroll(rememberScrollState())
                .padding(4.dp)
        ) {
            (listOf("") + sites).forEach { site ->
                Box(
                    Modifier.background(
                            if (site == activeSite) colors.card else Color.Transparent,
                            RoundedCornerShape(13.dp),
                        )
                        .tap { siteFilter = site }
                        .heightIn(min = 44.dp)
                        .padding(horizontal = 16.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        site.ifEmpty { t("Alle", "Все") },
                        style = small,
                        color = if (site == activeSite) colors.ink else colors.muted,
                    )
                }
            }
        }
    }
    val hiveTitleShort = remember { type(20, 550, -.6f).copy(lineHeight = 25.sp) }
    val hiveTitleLong = remember { type(17, 550, -.6f).copy(lineHeight = 25.sp) }
    val activeHiveId = b.hive.id
    if (!single)
        LazyVerticalGrid(
            GridCells.Fixed(2),
            state = grid,
            verticalArrangement = Arrangement.spacedBy(10.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            itemsIndexed(rows, key = { _, it -> it.id }, contentType = { _, _ -> "hive" }) { index, h ->
                var focused by remember { mutableStateOf(false) }
                val chosen = if (sorting) target == h.id || focused else h.id == activeHiveId
                val last = lastByHive[h.id]
                val lastLabel =
                    remember(last?.createdAt, ru, java.time.LocalDate.now()) {
                        last?.let { shortDate(it.createdAt).substringBefore(",") }
                            ?: t("Noch kein Eintrag", "Пока нет записей")
                    }
                Column(
                    Modifier.panel(
                            16,
                            if (chosen) colors.cream else colors.card,
                            if (chosen) honey else colors.line,
                        )
                        .onPreviewKeyEvent { e ->
                            if (!sorting || e.type != KeyEventType.KeyDown)
                                return@onPreviewKeyEvent false
                            val step =
                                when (e.key) {
                                    Key.DirectionLeft -> -1
                                    Key.DirectionRight -> 1
                                    Key.DirectionUp -> -2
                                    Key.DirectionDown -> 2
                                    else -> return@onPreviewKeyEvent false
                                }
                            rows.getOrNull(index + step)?.let { reorder(h.id, it.id) }
                            true
                        }
                        .onFocusChanged { focused = it.isFocused }
                        .focusable(sorting)
                        .tap(!sorting) {
                            put(b.copy(selected = h.id))
                            selected = h
                        }
                        .heightIn(min = 78.dp)
                        .padding(horizontal = 16.dp, vertical = 11.dp),
                    verticalArrangement = Arrangement.Center,
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            t("Volk ", "Улей ") + h.title,
                            Modifier.weight(1f),
                            if (h.title.length > 5) hiveTitleLong else hiveTitleShort,
                            maxLines = 2,
                        )
                        if (sorting) {
                            Box(
                                Modifier.size(38.dp).pointerInput(h.id, j.hives) {
                                    var pointer = Offset.Zero
                                    detectDragGestures(
                                        onDragStart = { start ->
                                            val item =
                                                grid.layoutInfo.visibleItemsInfo.firstOrNull {
                                                    it.key == h.id
                                                }
                                            pointer =
                                                if (item == null) start
                                                else
                                                    Offset(
                                                        item.offset.x + item.size.width / 2f,
                                                        item.offset.y + item.size.height / 2f,
                                                    )
                                        },
                                        onDragCancel = { target = null },
                                        onDragEnd = {
                                            target?.let { reorder(h.id, it) }
                                            target = null
                                        },
                                    ) { change, delta ->
                                        change.consume()
                                        pointer += delta
                                        target =
                                            grid.layoutInfo.visibleItemsInfo
                                                .firstOrNull { item ->
                                                    pointer.x.toInt() in
                                                        item.offset.x..(item.offset.x +
                                                                item.size.width) &&
                                                        pointer.y.toInt() in
                                                            item.offset.y..(item.offset.y +
                                                                    item.size.height)
                                                }
                                                ?.key as? String
                                    }
                                },
                                contentAlignment = Alignment.Center,
                            ) {
                                Glyph(
                                    R.drawable.ic_drag,
                                    t("Verschieben", "Переместить"),
                                    20,
                                    colors.muted,
                                )
                            }
                        } else if (chosen) Glyph(R.drawable.ic_check, size = 20, color = colors.ink)
                    }
                    h.site?.let {
                        Text(it.name, style = caption, color = colors.leaf, maxLines = 1)
                    }
                    Text(
                        lastLabel,
                        style = small,
                        color = colors.muted,
                    )
                }
            }
            if (!sorting) item(span = { GridItemSpan(maxLineSpan) }) { Archive(b, archived) }
        }
    (if (single) b.hive else selected)?.let { h ->
        val last = lastByHive[h.id]
        val location = h.site
        val details: @Composable () -> Unit = {
            Column(
                Modifier.fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = if (single) 0.dp else 22.dp)
                    .padding(top = if (single) 4.dp else 17.dp, bottom = 22.dp)
            ) {
                if (single) Heading(t("Volk ", "Улей ") + h.title)
                else SheetTitle(t("Volk ", "Улей ") + h.title) { selected = null }
                Text(
                    listOfNotNull(
                            location?.name,
                            last?.let { shortDate(it.createdAt) }
                                ?: t("Noch kein Eintrag", "Пока нет записей"),
                        )
                        .joinToString(" · "),
                    Modifier.padding(top = 6.dp, bottom = 17.dp),
                    type(16),
                    colors.muted,
                )
                last
                    ?.plan
                    ?.takeIf { it.isNotBlank() }
                    ?.let {
                        Plan(it)
                        Spacer(Modifier.height(16.dp))
                    }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Action(
                        if (b.drafts[h.id]?.let { it != Draft() } == true)
                            t("Entwurf fortsetzen", "Продолжить черновик")
                        else t("Neuer Eintrag", "Новая запись"),
                        Modifier.weight(1.25f),
                    ) {
                        selected = null
                        if (h !in j.hives) return@Action
                        run {
                            put(b.copy(selected = h.id))
                            select(0)
                        }
                    }
                    Secondary(t("Journal", "Журнал"), Modifier.weight(1f)) {
                        selected = null
                        put(b.copy(selected = h.id))
                        select(1)
                    }
                }
                run {
                    Spacer(Modifier.height(16.dp))
                    Column(Modifier.fillMaxWidth().panel().padding(vertical = 1.dp)) {
                        SettingRow(
                            R.drawable.ic_pin,
                            location?.let { t("Standort · ", "Место · ") + it.name }
                                ?: t("Standort hinzufügen", "Указать место"),
                            arrow = true,
                        ) {
                            siteEditor = h
                            selected = null
                        }
                        if (
                            location != null &&
                                (location.point != null || location.address.isNotBlank())
                        ) {
                            HorizontalDivider()
                            SettingRow(
                                R.drawable.ic_route,
                                t("Route starten", "Проложить маршрут"),
                                arrow = true,
                            ) {
                                val q =
                                    location.point?.let { "${it.lat},${it.lng}" }
                                        ?: location.address
                                runCatching {
                                    context.startActivity(
                                        Intent(
                                            Intent.ACTION_VIEW,
                                            ("geo:0,0?q=" + Uri.encode(q)).toUri(),
                                        )
                                    )
                                }
                                    .onFailure {
                                        error = t("Keine Karten-App gefunden", "Карты недоступны")
                                    }
                            }
                        }
                        HorizontalDivider()
                        SettingRow(
                            R.drawable.ic_edit,
                            t("Umbenennen", "Переименовать"),
                            arrow = true,
                        ) {
                            editor = h
                            selected = null
                        }
                        if (j.active.size > 1) {
                            HorizontalDivider()
                            SettingRow(
                                if (owner.isEmpty()) R.drawable.ic_trash
                                else R.drawable.ic_bookmark,
                                if (owner.isEmpty()) t("Volk löschen", "Удалить улей")
                                else t("Archivieren", "В архив"),
                                danger = owner.isEmpty(),
                                arrow = true,
                            ) {
                                removing = h
                                selected = null
                            }
                        }
                    }
                }
                if (single) Archive(b, archived)
            }
        }
        if (single) details() else Sheet({ selected = null }, details)
    }
    removing?.let { h ->
        val local = owner.isEmpty()
        Confirm(
            if (local) t("Volk ${h.title} löschen?", "Удалить улей ${h.title}?")
            else t("Volk ${h.title} archivieren?", "В архив: ${h.title}?"),
            if (local)
                t(
                    "Alle Einträge, Fotos und Entwürfe dieses Volkes werden aus dem lokalen Journal entfernt. Das lässt sich nicht rückgängig machen.",
                    "Все записи, фото и черновики этого улья будут удалены без возможности восстановления.",
                )
            else
                t(
                    "Das Volk kann aus dem Archiv wiederhergestellt werden.",
                    "Улей можно восстановить из архива.",
                ),
            if (local) t("Löschen", "Удалить") else t("Archivieren", "В архив"),
            { removing = null },
        ) {
            if (j.active.size <= 1 || h !in j.active) return@Confirm
            if (local) put(b.withoutHive(h)) else put(b.commit(j.update(h.change("archive"))))
        }
    }
    siteEditor?.let {
        SiteEditor(b, it) {
            siteEditor = null
            siteFilter = ""
        }
    }
    editor?.let { h ->
        val new = h.name.isEmpty()
        val known = j.active.mapNotNull { it.site }.distinct()
        var selectedStand by remember(h.id) { mutableStateOf<Site?>(null) }
        var pickingStand by remember(h.id) { mutableStateOf(false) }
        var name by remember { mutableStateOf(h.title) }
        var checked by remember { mutableStateOf(false) }
        val request = remember { FocusRequester() }
        val duplicate = j.active.any { it.id != h.id && it.title.trim().equals(name.trim(), true) }
        Sheet({ editor = null }) {
            Column(
                Modifier.fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(start = 22.dp, end = 22.dp, top = 17.dp, bottom = 22.dp)
            ) {
                SheetTitle(
                    if (new) t("Neues Volk", "Новый улей")
                    else t("Volk umbenennen", "Переименовать улей")
                ) {
                    editor = null
                }
                Spacer(Modifier.height(14.dp))
                Field(
                    name,
                    {
                        name = it
                        checked = false
                    },
                    Modifier.fillMaxWidth().focusRequester(request),
                    label = {
                        Text(
                            t("Nummer oder Name des Volkes", "Номер или название улья"),
                            style = type(16, 600),
                        )
                    },
                    singleLine = true,
                    isError = checked && (duplicate || name.isBlank()),
                    placeholder = t("Zum Beispiel 3 oder Obstwiese", "Например, 3 или Сад"),
                )
                if (new && known.isNotEmpty()) {
                    Spacer(Modifier.height(12.dp))
                    Secondary(selectedStand?.selectionLabel(known) ?: t("Standort (optional)", "Место (необязательно)"), Modifier.fillMaxWidth()) {
                        pickingStand = !pickingStand
                    }
                    if (pickingStand) {
                        TextButton({ selectedStand = null; pickingStand = false }) { Text(t("Ohne Standort", "Без места")) }
                        known.forEach { site ->
                            TextButton({ selectedStand = site; pickingStand = false }) { Text(site.selectionLabel(known)) }
                        }
                    }
                }
                LaunchedEffect(Unit) { request.requestFocus() }
                if (checked)
                    Text(
                        if (duplicate) t("Dieser Name ist schon vergeben.", "Такое имя уже есть.")
                        else t("Gib einen Namen ein.", "Введите название."),
                        color = colors.rust,
                    )
                Spacer(Modifier.height(18.dp))
                Action(
                    if (new) t("Hinzufügen", "Добавить") else t("Speichern", "Сохранить"),
                    Modifier.fillMaxWidth(),
                ) {
                    if (duplicate || name.isBlank()) {
                        checked = true
                        return@Action
                    }
                    if (!new && h !in j.hives) {
                        error = t("Volk wurde bereits geändert", "Семья уже изменена")
                        return@Action
                    }
                    val row =
                        if (new) h.copy(name = name.trim()).let { created ->
                            selectedStand?.let { created.change("move", site = it) } ?: created
                        }
                        else if (name.trim() != h.title) h.change("rename", name.trim()) else h
                    put(
                        b.commit(if (new) j.copy(hives = j.hives + row) else j.update(row))
                            .copy(selected = row.id)
                    )
                    editor = null

                    siteFilter = ""
                }
            }
        }
    }
}

@Composable
private fun Logbook.Archive(b: Book, archived: List<Hive>) {
    var open by remember { mutableStateOf(false) }
    if (b.hive.archived)
        Secondary(
            t("Volk aus dem Archiv holen", "Вернуть улей из архива"),
            Modifier.fillMaxWidth(),
        ) {
            put(b.commit(b.journal.update(b.hive.change("restore"))))
        }
    if (archived.isEmpty()) return
    Column(Modifier.fillMaxWidth().padding(top = 16.dp).panel().padding(horizontal = 16.dp)) {
        Row(
            Modifier.fillMaxWidth().heightIn(min = 56.dp).tap { open = !open },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                t("Archiv", "Архив") + " (" + archived.size + ")",
                Modifier.weight(1f),
                type(17, 575),
            )
            Glyph(
                if (open) R.drawable.ic_up else R.drawable.ic_down,
                size = 18,
                color = colors.muted,
            )
        }
        if (open)
            for (h in archived) {
                HorizontalDivider()
                Row(
                    Modifier.fillMaxWidth().heightIn(min = 56.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(t("Volk ", "Улей ") + h.title, Modifier.weight(1f))
                    TextButton({ put(b.commit(b.journal.update(h.change("restore")))) }) {
                        Text(t("Wiederherstellen", "Вернуть"), style = caption, color = colors.leaf)
                    }
                }
            }
    }
}
