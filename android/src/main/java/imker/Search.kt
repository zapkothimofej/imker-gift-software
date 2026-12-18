package imker.android

import java.time.*
import java.time.format.DateTimeFormatter
import java.util.Locale

internal class JournalQuery(query: String, private val today: LocalDate) {
    private val text = query.trim().lowercase()
    private fun normalized(value: String) = Split.measured(value.replace('ё', 'е'))
    private val measure = normalized(text)
    private val isToday = text == "heute" || text == "сегодня"
    private val reference = if (isToday) today.format(DateTimeFormatter.ofPattern("dd.MM.yyyy"))
        else Split.dated(text, today).takeIf { it.startsWith("$text (") }?.substringAfterLast("(")?.removeSuffix(")")
    private val exact = if (Split.isMeasurement(text))
        Regex("""(?<![\d.,])${Regex.escape(measure)}(?![\p{L}\d])""", RegexOption.IGNORE_CASE) else null
    private val searchDetails = measure != text || text.any { it.isDigit() || it == 'е' || it == 'ё' }
    private val words =
        if (text.matches(Regex("""[\p{L}\p{M}\s]+"""))) text.split(Regex("""\s+"""))
        else emptyList()
    private val numeric =
        Regex("""(\d{1,2})\.(\d{1,2})(?:\.(\d{4})?)?""").matchEntire(text)?.groupValues
    private val named = Regex("""(\d{1,2})\.?\s+(\p{L}.*)""").matchEntire(text)?.groupValues
    private val digits = text.matches(Regex("""[\d.,:\s]+"""))
    private val year = text.matches(Regex("""\d{4}"""))
    private val time = text.matches(Regex("""\d{2}:\d{2}"""))
    fun matches(note: Note): Boolean {
        if (text.isEmpty()) return true
        val content = note.work.lowercase() + "\u0000" + note.plan.lowercase()
        if (exact != null) return exact.containsMatchIn(normalized(content))
        if (reference != null) {
            val anchor = journalInstant(note.createdAt).atZone(ZoneId.systemDefault()).toLocalDate()
            if (reference in Split.dated(content, anchor)) return true
            if (!isToday) return false
        }
        if (text in content || (words.isNotEmpty() && words.all { it in content })) return true
        val stamp = journalInstant(note.createdAt).atZone(ZoneId.systemDefault())
        val date = stamp.toLocalDate()
        if (searchDetails && measure in normalized(Split.dated(content, date))) return true
        numeric?.let {
            return date.dayOfMonth == it[1].toInt() &&
                date.monthValue == it[2].toInt() &&
                (it[3].isEmpty() || date.year == it[3].toInt())
        }
        named?.let { parts ->
            return date.dayOfMonth == parts[1].toInt() &&
                calendars.any { date.format(it).lowercase().startsWith(parts[2]) }
        }
        if (year) return date.year == text.toInt()
        if (time) return stamp.format(clock) == text
        if (digits) return text in stamp.format(number)
        if (date == today) {
            val timeLabel = stamp.format(clock)
            if (text in "heute, $timeLabel" || text in "сегодня, $timeLabel") return true
        }
        return calendars.any { text in date.format(it).lowercase() }
    }

    companion object {
        private val russian = Locale.forLanguageTag("ru")
        private val calendars =
            listOf(
                DateTimeFormatter.ofPattern("MMMM yyyy", Locale.GERMAN),
                DateTimeFormatter.ofPattern("MMMM yyyy\u202f'г.'", russian),
            )
        private val clock = DateTimeFormatter.ofPattern("HH:mm", Locale.ROOT)
        private val number = DateTimeFormatter.ofPattern("dd.MM.yyyy, HH:mm", Locale.ROOT)
    }
}
