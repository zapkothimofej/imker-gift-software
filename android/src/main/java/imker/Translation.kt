package imker.android

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.*

internal fun hasCyrillic(value: String): Boolean {
    for (i in 0 until value.length) {
        val c = value[i]
        if (c in 'а'..'я' || c in 'А'..'Я' || c == 'ё' || c == 'Ё') return true
    }
    return false
}

@Composable
fun Logbook.Translation(
    fields: List<String>,
    locked: Boolean = false,
    content: @Composable (List<String>) -> Unit = {},
) {
    if (fields.none(::hasCyrillic)) {
        content(emptyList())
        return
    }
    key(fields) {
        var confirm by remember { mutableStateOf(false) }
        var waiting by remember { mutableStateOf(false) }
        var problem by remember { mutableStateOf("") }
        var result by remember { mutableStateOf<List<String>?>(null) }
        var visible by remember { mutableStateOf(false) }
        val scope = rememberCoroutineScope()
        val translated = if (visible) result.orEmpty() else emptyList()
        content(translated)
        if (fields.size > 1) HorizontalDivider()
        TextButton(
            { if (result == null) confirm = true else visible = !visible },
            enabled = !waiting && !locked,
        ) {
            Text(
                when {
                    waiting -> t("Übersetze…", "Перевод…")
                    visible -> t("Übersetzung ausblenden", "Скрыть перевод")
                    else -> t("Auf Deutsch übersetzen", "На немецкий")
                },
                style = caption,
                color = if (fields.size > 1) colors.muted else colors.leaf,
            )
        }
        if (fields.size == 1) Translated(translated.firstOrNull())
        if (problem.isNotEmpty()) Text(problem, style = small, color = colors.rust)
        if (confirm)
            Sheet({ confirm = false }) {
                Column(
                    Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(22.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    SheetTitle(t("Ins Deutsche übersetzen?", "Перевести на немецкий?")) {
                        confirm = false
                    }
                    if (fields.any { it.length > 8000 && hasCyrillic(it) })
                        Text(t("Maximal 8.000 Zeichen pro Feld.", "Максимум 8000 символов."))
                    else {
                        Text(
                            t(
                                "Nur die Felder mit russischem Text werden über Vercel AI Gateway an OpenAI gesendet. Das Original bleibt unverändert.",
                                "Только поля с русским текстом будут отправлены в OpenAI через Vercel AI Gateway. Оригинал сохранится без изменений.",
                            )
                        )
                        Action(t("Übersetzen", "Перевести"), Modifier.fillMaxWidth()) {
                            confirm = false
                            waiting = true
                            problem = ""
                            scope.launch {
                                try {
                                    result =
                                        coroutineScope {
                                            fields
                                                .map { field ->
                                                    async(Dispatchers.IO) {
                                                        ensureActive()
                                                        if (!hasCyrillic(field)) ""
                                                        else
                                                            Network.post(
                                                                    "translate",
                                                                    Network.body(mapOf("text" to field)),
                                                                )["translation"]
                                                                .asString
                                                                .also { require(it.isNotBlank()) }
                                                    }
                                                }
                                                .awaitAll()
                                        }
                                    visible = true
                                } catch (e: CancellationException) {
                                    throw e
                                } catch (e: Exception) {
                                    problem =
                                        if ((e as? Network.Status)?.code == 429)
                                            t(
                                                "Bitte in einer Minute erneut versuchen.",
                                                "Повторите через минуту.",
                                            )
                                        else
                                            t(
                                                "Übersetzung nicht verfügbar. Bitte erneut versuchen.",
                                                "Перевод недоступен. Попробуйте ещё раз.",
                                            )
                                } finally {
                                    waiting = false
                                }
                            }
                        }
                    }
                }
            }
    }
}

@Composable
fun Translated(value: String?) {
    if (!value.isNullOrBlank())
        Text(
            value,
            Modifier.fillMaxWidth()
                .background(colors.cream, RoundedCornerShape(12.dp))
                .padding(12.dp),
            type(16),
        )
}
