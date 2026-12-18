@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package imker.android

import android.content.Intent
import androidx.activity.compose.*
import androidx.activity.result.contract.ActivityResultContracts.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.*
import androidx.core.net.toUri
import com.clerk.api.Clerk
import com.clerk.api.network.serialization.ClerkResult
import kotlinx.coroutines.*

@Composable
private fun Logbook.Language(label: String, value: Boolean, change: (Boolean) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Row(
        Modifier.fillMaxWidth().heightIn(min = 56.dp).tap { open = true },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, Modifier.weight(1f), style = type(17, 550))
        Text(if (value) "Русский" else "Deutsch", color = colors.muted)
        Spacer(Modifier.width(6.dp))
        Glyph(R.drawable.ic_down, size = 16, color = colors.muted)
    }
    if (open)
        Sheet({ open = false }) {
            Column(Modifier.padding(22.dp)) {
                Heading(label)
                listOf(false, true).forEach { lang ->
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 56.dp).tap {
                            change(lang)
                            settings()
                            open = false
                        },
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(if (lang) "Русский" else "Deutsch", Modifier.weight(1f))
                        if (lang == value) Glyph(R.drawable.ic_check, color = colors.leaf)
                    }
                }
            }
        }
}

@Composable
fun Logbook.Settings(b: Book) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var login by rememberSaveable { mutableStateOf(false) }
    var backup by remember { mutableStateOf<Book?>(null) }
    var export by remember { mutableStateOf(false) }
    var versions by remember { mutableStateOf<List<Pair<Int, String>>?>(null) }
    var deleteOwner by remember { mutableStateOf<String?>(null) }
    var askLeave by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    var download by remember { mutableStateOf<Journal?>(null) }
    var working by remember { mutableStateOf(false) }
    fun runTask(block: suspend () -> Unit) {
        if (working) return
        working = true
        message = ""
        scope.launch {
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error =
                    t(
                        "Vorgang fehlgeschlagen. Daten und Verbindung prüfen.",
                        "Ошибка. Проверьте данные и соединение.",
                    )
            } finally {
                working = false
            }
        }
    }
    val save =
        rememberLauncherForActivityResult(CreateDocument("application/json")) { uri ->
            if (uri != null)
                runTask {
                    withContext(Dispatchers.IO) {
                        requireNotNull(context.contentResolver.openOutputStream(uri, "wt"))
                            .bufferedWriter()
                            .use { it.write((download ?: b.journal).encode().toString()) }
                    }
                }
        }
    val read =
        rememberLauncherForActivityResult(OpenDocument()) { uri ->
            if (uri != null)
                runTask {
                    backup =
                        withContext(Dispatchers.IO) {
                            val data =
                                requireNotNull(context.contentResolver.openInputStream(uri)).use {
                                    input ->
                                    val out = java.io.ByteArrayOutputStream()
                                    val buffer = ByteArray(8192)
                                    while (true) {
                                        val count = input.read(buffer)
                                        if (count < 0) break
                                        require(out.size() + count <= 5000000)
                                        out.write(buffer, 0, count)
                                    }
                                    out.toString("UTF-8")
                                }
                            Book(journal = Journal.decode(data))
                        }
                }
        }
    Column(
        Modifier.verticalScroll(rememberScrollState()).padding(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Panel {
            if (owner.isEmpty()) {
                Text(t("Lokales Journal", "Локальный журнал"), style = type(23, 650, -.8f))
                Text(
                    t(
                        "Beim ersten Anmelden werden Einträge ins Konto kopiert. Das Original bleibt auf diesem Gerät.",
                        "При первом входе записи копируются в аккаунт. Оригинал останется на устройстве.",
                    ),
                    style = type(16).copy(lineHeight = 23.sp),
                    color = colors.muted,
                )
                Spacer(Modifier.height(2.dp))
                Action(t("Anmelden", "Войти") + "  →", Modifier.fillMaxWidth()) { login = true }
            } else {
                Heading(t("Mein Konto", "Мой аккаунт"))
                Text(Clerk.user?.primaryEmailAddress?.emailAddress.orEmpty())
                key(owner) { PremiumTest(owner) }
                Text(
                    when {
                        syncing -> t("Abgleich läuft …", "Синхронизация …")
                        issue.isNotEmpty() -> issue
                        b.dirty || b.uploads.isNotEmpty() || !b.ready ->
                            t("Abgleich ausstehend", "Ожидает синхронизации")
                        else -> t("Synchronisiert", "Синхронизировано")
                    }
                )
                Action(t("Jetzt abgleichen", "Синхронизировать"), enabled = !syncing) { sync() }
                if (b.ready) {
                    val currentStore = storage
                    if (currentStore?.hasLegacy == true)
                        TextButton({
                            runTask {
                                backup =
                                    withContext(Dispatchers.IO) { Network.oldBeta(currentStore) }
                            }
                        }) {
                            Text(
                                t(
                                    "Frühere Android-Beta importieren",
                                    "Импортировать прежнюю Android-бету",
                                )
                            )
                        }
                    TextButton({ runTask { backup = localCopy() } }) {
                        Text(t("Lokales Journal kopieren", "Скопировать местный журнал"))
                    }
                    TextButton({
                        runTask {
                            versions =
                                withContext(Dispatchers.IO) {
                                    Network.call(owner, "action" to "history")["versions"]
                                        .asJsonArray
                                        .map {
                                            it.asJsonObject["revision"].asInt to
                                                it.asJsonObject["saved_at"].asString
                                        }
                                }
                        }
                    }) {
                        Text(t("Gesicherte Versionen", "Сохранённые версии"))
                    }
                }
                TextButton(
                    {
                        if (b.dirty || b.uploads.isNotEmpty() || syncing) askLeave = true
                        else runTask { check(Clerk.auth.signOut() is ClerkResult.Success) }
                    },
                    enabled = !pending,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Glyph(R.drawable.ic_exit, size = 19)
                        Text(t("Abmelden", "Выйти"))
                    }
                }
                TextButton({ deleteOwner = owner }, enabled = !pending && !working && !syncing) {
                    Text(t("Konto löschen", "Удалить аккаунт"))
                }
            }
            if (working)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Waiting()
                    Text(t("Wird geladen …", "Загрузка…"))
                }
            if (message.isNotEmpty()) Text(message, color = colors.leaf)
        }
        if (b.ready)
            Column(Modifier.fillMaxWidth().panel().padding(vertical = 7.dp)) {
                Text(
                    t("Daten und Sicherungen", "Данные и резервные копии"),
                    Modifier.padding(start = 17.dp, top = 9.dp, bottom = 3.dp),
                    type(23, 650, -.8f),
                )
                if (b.journal.notes.any { it.photoCount != null })
                    Text(
                        t(
                            "Die Sicherungsdatei enthält die Einträge ohne Fotos.",
                            "Файл содержит записи без фотографий.",
                        ),
                        Modifier.padding(horizontal = 17.dp),
                        small,
                        colors.muted,
                    )
                if (owner.isEmpty() && b.previous != null) {
                    SettingRow(R.drawable.ic_book, t("Vorheriger Stand", "Предыдущая версия")) {
                        backup = Book(b.previous, albums = b.previousAlbums.orEmpty())
                    }
                    DividerInset()
                }
                SettingRow(R.drawable.ic_download, t("Sicherung herunterladen", "Скачать копию")) {
                    download = null
                    export = true
                }
                DividerInset()
                SettingRow(
                    R.drawable.ic_upload,
                    t("Sicherungsdatei auswählen", "Выбрать файл копии"),
                ) {
                    read.launch(
                        arrayOf("application/json", "text/plain", "application/octet-stream")
                    )
                }
                DividerInset()
                SettingRow(
                    R.drawable.ic_person,
                    t("Datenschutzerklärung", "Политика конфиденциальности"),
                ) {
                    runCatching {
                        context.startActivity(
                            Intent(
                                Intent.ACTION_VIEW,
                                "https://imker.thimofej.de/daten".toUri(),
                            )
                        )
                    }
                        .onFailure { error = t("Kein Browser verfügbar", "Браузер недоступен") }
                }
                if (speechAccepted) {
                    DividerInset()
                    SettingRow(R.drawable.ic_person, t("Diktierzustimmung widerrufen", "Отозвать согласие на диктовку")) {
                        acceptSpeech(false)
                        message = t("Vor dem nächsten Diktat fragen wir erneut.", "Перед следующей диктовкой мы снова запросим согласие.")
                    }
                }
            }
    }
    deleteOwner?.takeIf { it == owner && it.isNotBlank() }?.let { account ->
        Sheet({ deleteOwner = null }) {
            Column(Modifier.verticalScroll(rememberScrollState()).padding(22.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                SheetTitle(t("Konto endgültig löschen?", "Удалить аккаунт навсегда?")) { deleteOwner = null }
                Text(t(
                    "Dein Konto, Journal, Fotos, Sicherungen und Zuchtdaten auf dem Server werden unwiderruflich gelöscht. Lokale Kopien und Exporte bleiben auf deinen Geräten. Sichere wichtige Daten vorher.",
                    "Аккаунт, дневник, фото, резервные копии и данные селекции на сервере будут удалены навсегда. Локальные копии и экспорт останутся на устройствах. Сохраните важные данные заранее.",
                ))
                Action(t("Abbrechen", "Отмена"), Modifier.fillMaxWidth()) { deleteOwner = null }
                Secondary(t("Endgültig löschen", "Удалить навсегда"), Modifier.fillMaxWidth()) {
                    deleteOwner = null
                    runTask {
                        withContext(Dispatchers.IO) { Network.deleteAccount(account) }
                        if (Clerk.user?.id == account && Clerk.auth.signOut() !is ClerkResult.Success)
                            message = t("Konto gelöscht. Bitte melde dich ab.", "Аккаунт удалён. Выйдите из приложения.")
                    }
                }
            }
        }
    }
    if (askLeave)
        Sheet({ askLeave = false }) {
            Column(Modifier.padding(22.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                SheetTitle(t("Jetzt abmelden?", "Выйти?")) { askLeave = false }
                Text(
                    t(
                        "Einige Änderungen sind nur auf diesem Gerät gespeichert. Sie werden bei der nächsten Anmeldung mit demselben Konto abgeglichen.",
                        "Не все записи синхронизированы. Они останутся на этом устройстве до следующего входа в тот же аккаунт.",
                    )
                )
                Action(
                    t("Erst synchronisieren", "Сначала синхронизировать"),
                    Modifier.fillMaxWidth(),
                ) {
                    askLeave = false
                    sync()
                }
                Secondary(t("Trotzdem abmelden", "Всё равно выйти"), Modifier.fillMaxWidth()) {
                    askLeave = false
                    runTask { check(Clerk.auth.signOut() is ClerkResult.Success) }
                }
            }
        }
    if (login) Login { login = false }
    if (export)
        Confirm(
            t("Sicherung exportieren?", "Экспортировать копию?"),
            t(
                "Die Datei enthält Texte und Standorte im Klartext. Fotos und Entwürfe sind nicht enthalten.",
                "Тексты и места сохраняются без шифрования. Фото и черновики не входят в копию.",
            ),
            t("Weiter", "Далее"),
            { export = false },
        ) {
            save.launch("imker-" + java.time.LocalDate.now() + ".json")
        }
    versions?.let { list ->
        Sheet({ versions = null }) {
            Column(Modifier.verticalScroll(rememberScrollState()).padding(18.dp)) {
                Heading(t("Gesicherte Versionen", "Сохранённые версии"))
                if (list.isEmpty()) Text(t("Keine Sicherungen", "Нет копий"))
                for ((rev, at) in list) TextButton({
                    versions = null
                    runTask {
                        backup =
                            withContext(Dispatchers.IO) {
                                Book(
                                    journal =
                                        Journal.decode(
                                            Network.call(
                                                    owner,
                                                    "action" to "download",
                                                    "revision" to rev,
                                                )["journal"]
                                                .toString()
                                        )
                                )
                            }
                    }
                }) {
                    Text("#$rev · " + date(at))
                }
            }
        }
    }
    backup?.let { incoming ->
        val j = incoming.journal
        Sheet({ backup = null }) {
            Column(
                Modifier.verticalScroll(rememberScrollState()).padding(22.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                SheetTitle(t("Einträge ergänzen?", "Добавить записи?")) { backup = null }
                Text(
                    t("Völker", "Ульи") +
                        " (" +
                        j.hives.size +
                        ") · " +
                        t("Einträge", "Записи") +
                        " (" +
                        j.notes.size +
                        ")"
                )
                Text(
                    (if (owner.isEmpty())
                        t("Ins lokale Journal übernehmen?", "Добавить в местный дневник?")
                    else
                        t("Zum Konto ", "Добавить в аккаунт ") +
                            Clerk.user?.primaryEmailAddress?.emailAddress +
                            "?") +
                        " " +
                        t(
                            "Bestehende Einträge bleiben erhalten.",
                            "Существующие записи сохранятся.",
                        )
                )
                Action(t("Übernehmen", "Добавить"), Modifier.fillMaxWidth(), !working) {
                    runTask {
                        put(requireNotNull(book).importBook(incoming))
                        backup = null
                        message = t("Auf dem Gerät übernommen.", "Принято на устройстве.")
                    }
                }
                Secondary(t("JSON herunterladen", "Скачать JSON"), Modifier.fillMaxWidth()) {
                    download = j
                    export = true
                }
                Secondary(
                    t("Abbrechen", "Отмена"),
                    Modifier.fillMaxWidth(),
                    sheetDismiss { backup = null },
                )
            }
        }
    }
}

@Composable
private fun DividerInset() {
    Box(Modifier.padding(horizontal = 17.dp)) { HorizontalDivider() }
}

@Composable
fun Logbook.Preferences(account: () -> Unit) {
    var demo by remember { mutableStateOf(false) }
    var support by rememberSaveable { mutableStateOf(false) }
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(24.dp),
    ) {
        Row(
            Modifier.fillMaxWidth()
                .panel()
                .tap(action = account)
                .padding(horizontal = 17.dp, vertical = 17.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Glyph(R.drawable.ic_person, size = 24)
            Column(Modifier.weight(1f)) {
                Text(t("Konto", "Аккаунт"), style = type(18, 600).copy(lineHeight = 26.sp))
                Text(
                    t("Daten und Sicherungen", "Данные и резервные копии"),
                    style = small.copy(lineHeight = 22.sp),
                    color = colors.muted,
                )
            }
            Glyph(R.drawable.ic_next, size = 20, color = colors.muted)
        }
        Column {
            Text(
                t("Allgemein", "Общие"),
                Modifier.padding(start = 14.dp, bottom = 6.dp),
                type(21, 650, -.7f),
            )
            Column(Modifier.fillMaxWidth().panel().padding(horizontal = 17.dp, vertical = 1.dp)) {
                Language(t("Sprache / Язык", "Язык / Sprache"), ru) { ru = it }
                HorizontalDivider()
                Language(t("Diktiersprache", "Язык диктовки"), voiceRu) { voiceRu = it }
            }
        }
        Column {
            Text(
                t("Hilfe", "Помощь"),
                Modifier.padding(start = 14.dp, bottom = 6.dp),
                type(21, 650, -.7f),
            )
            Column(Modifier.fillMaxWidth().panel()) {
                SettingRow(R.drawable.ic_play, t("Durchsicht ausprobieren", "Пример осмотра")) {
                    demo = true
                }
                DividerInset()
                SettingRow(R.drawable.ic_mail, t("Hilfe und Feedback", "Помощь и отзывы")) {
                    support = true
                }
            }
        }
    }
    if (demo) Demo({ demo = false })
    if (support) SupportSheet { support = false }
}

@Composable
internal fun Logbook.SupportSheet(close: () -> Unit) {
    val context = LocalContext.current
    val email = "imkerlogbuch@gmail.com"
    val version = "Imker Logbuch · Android ${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})"
    var noMail by remember { mutableStateOf(false) }
    Sheet(close) {
        Column(
            Modifier.verticalScroll(rememberScrollState()).padding(22.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            SheetTitle(t("Hilfe und Feedback", "Помощь и отзывы"), close)
            Text(t(
                "Fehlen Einträge auf einem anderen Gerät? Prüfe unter „Konto“ die E-Mail-Adresse und tippe auf „Jetzt abgleichen“. Entwürfe bleiben auf diesem Gerät.",
                "Не видите записи на другом устройстве? Проверьте адрес почты в разделе «Аккаунт» и нажмите «Синхронизировать». Черновики остаются на этом устройстве.",
            ))
            Text(t(
                "Schreib uns, was du versucht hast und was passiert ist. Bitte schick keine Anmeldecodes, Sicherungen oder Standorte.",
                "Напишите, что вы хотели сделать и что произошло. Не отправляйте коды входа, резервные копии или координаты пасеки.",
            ))
            SelectionContainer { Text(email, style = type(18, 600)) }
            Text(version, style = small, color = colors.muted)
            if (noMail) AlertText(t(
                "Keine E-Mail-App gefunden. Halte die Adresse gedrückt, um sie zu kopieren.",
                "Почтовое приложение не найдено. Нажмите и удерживайте адрес, чтобы скопировать его.",
            ))
            Action(t("E-Mail schreiben", "Написать письмо"), Modifier.fillMaxWidth()) {
                val uri = "mailto:$email?subject=${android.net.Uri.encode(version)}".toUri()
                noMail = runCatching { context.startActivity(Intent(Intent.ACTION_SENDTO, uri)) }.isFailure
            }
        }
    }
}
