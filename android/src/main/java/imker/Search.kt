package imker.android

import java.time.*
import java.time.format.DateTimeFormatter
import java.util.Locale

internal class JournalQuery(query: String, private val today: LocalDate) {
    private val text = query.trim().lowercase()
    private fun normalized(value: String) = Split.measured(value.replace('ё', 'е'))
    private val measure = if (text.isEmpty()) "" else normalized(text)
    private val isToday = text == "heute" || text == "сегодня"
    private val reference =
        if (text.isEmpty()) null
        else if (isToday) today.format(dayFormat)
        else Split.dated(text, today).takeIf { it.startsWith("$text (") }?.substringAfterLast("(")?.removeSuffix(")")
    private val exact =
        if (text.isNotEmpty() && Split.isMeasurement(text))
            Regex("""(?<![\d.,])${Regex.escape(measure)}(?![\p{L}\d])""", RegexOption.IGNORE_CASE)
        else null
    private val searchDetails =
        text.isNotEmpty() && (measure != text || text.any { it.isDigit() || it == 'е' || it == 'ё' })
    private val words =
        if (text.isNotEmpty() && wordsOnlyRegex.matches(text)) text.split(spaceRegex)
        else emptyList()
    private val numeric = if (text.isEmpty()) null else numericRegex.matchEntire(text)?.groupValues
    private val named = if (text.isEmpty()) null else namedRegex.matchEntire(text)?.groupValues
    private val digits = text.isNotEmpty() && digitsRegex.matches(text)
    private val year = text.isNotEmpty() && yearRegex.matches(text)
    private val time = text.isNotEmpty() && timeRegex.matches(text)
    private val yearInt = if (year) text.toInt() else -1
    private val numericDay = numeric?.get(1)?.toInt() ?: -1
    private val numericMonth = numeric?.get(2)?.toInt() ?: -1
    private val numericYear = numeric?.get(3)?.takeIf { it.isNotEmpty() }?.toInt()
    private val namedDay = named?.get(1)?.toInt() ?: -1
    private val namedMonth = named?.get(2)
    private val zone = ZoneId.systemDefault()

    fun matches(note: Note): Boolean {
        if (text.isEmpty()) return true
        val content = note.work.lowercase() + "\u0000" + note.plan.lowercase()
        if (exact != null) return exact.containsMatchIn(normalized(content))
        if (reference != null) {
            val anchor = journalInstant(note.createdAt).atZone(zone).toLocalDate()
            if (reference in Split.dated(content, anchor)) return true
            if (!isToday) return false
        }
        if (text in content || (words.isNotEmpty() && words.all { it in content })) return true
        val stamp = journalInstant(note.createdAt).atZone(zone)
        val date = stamp.toLocalDate()
        if (searchDetails && measure in normalized(Split.dated(content, date))) return true
        if (numeric != null) {
            return date.dayOfMonth == numericDay &&
                date.monthValue == numericMonth &&
                (numericYear == null || date.year == numericYear)
        }
        if (namedMonth != null) {
            return date.dayOfMonth == namedDay &&
                calendars.any { date.format(it).lowercase().startsWith(namedMonth) }
        }
        if (year) return date.year == yearInt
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
        private val dayFormat = DateTimeFormatter.ofPattern("dd.MM.yyyy", Locale.ROOT)
        private val calendars =
            listOf(
                DateTimeFormatter.ofPattern("MMMM yyyy", Locale.GERMAN),
                DateTimeFormatter.ofPattern("MMMM yyyy\u202f'г.'", russian),
            )
        private val clock = DateTimeFormatter.ofPattern("HH:mm", Locale.ROOT)
        private val number = DateTimeFormatter.ofPattern("dd.MM.yyyy, HH:mm", Locale.ROOT)
        private val wordsOnlyRegex = Regex("""[\p{L}\p{M}\s]+""")
        private val spaceRegex = Regex("""\s+""")
        private val numericRegex = Regex("""(\d{1,2})\.(\d{1,2})(?:\.(\d{4})?)?""")
        private val namedRegex = Regex("""(\d{1,2})\.?\s+(\p{L}.*)""")
        private val digitsRegex = Regex("""[\d.,:\s]+""")
        private val yearRegex = Regex("""\d{4}""")
        private val timeRegex = Regex("""\d{2}:\d{2}""")
    }
}
