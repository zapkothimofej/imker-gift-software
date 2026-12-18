package imker.android

import java.time.*
import java.time.format.DateTimeFormatter
import java.util.Locale

internal class JournalQuery(query: String, private val today: LocalDate) {
    private val text = query.trim().lowercase()
    private val foldedText = if ('ё' in text) text.replace('ё', 'е') else text
    private fun normalized(value: String) =
        Split.measured(if ('ё' in value) value.replace('ё', 'е') else value)
    private val measure = if (text.isEmpty()) "" else Split.measured(foldedText)
    private val isToday = text == "heute" || text == "сегодня"
    private val reference =
        if (text.isEmpty()) null
        else if (isToday) today.format(dayFormat)
        else Split.dated(text, today).takeIf { it.startsWith("$text (") }?.substringAfterLast("(")?.removeSuffix(")")
    private val exact =
        if (text.isNotEmpty() && Split.isMeasurement(text))
            Regex("""(?<![\d.,])${Regex.escape(measure)}(?![\p{L}\d])""", RegexOption.IGNORE_CASE)
        else null
    private val hasDigit = text.any { it.isDigit() }
    private val needsYoFold = text.any { it == 'е' || it == 'ё' }
    private val needsMeasured = text.isNotEmpty() && (measure != foldedText || hasDigit)
    private val needsDatedInDetails = hasDigit
    private val words =
        if (text.isNotEmpty() && wordsOnlyRegex.matches(text)) text.split(spaceRegex)
        else emptyList()
    private val multiWord = words.size > 1
    private val numeric = if (text.isEmpty()) null else numericRegex.matchEntire(text)?.groupValues
    private val named = if (text.isEmpty()) null else namedRegex.matchEntire(text)?.groupValues
    private val digits = text.isNotEmpty() && digitsRegex.matches(text)
    private val year = text.isNotEmpty() && yearRegex.matches(text)
    private val time = text.isNotEmpty() && timeRegex.matches(text)
    private val yearInt = if (year) text.toInt() else -1
    private val timeHour = if (time) text.substring(0, 2).toInt() else -1
    private val timeMinute = if (time) text.substring(3, 5).toInt() else -1
    private val numericDay = numeric?.get(1)?.toInt() ?: -1
    private val numericMonth = numeric?.get(2)?.toInt() ?: -1
    private val numericYear = numeric?.get(3)?.takeIf { it.isNotEmpty() }?.toInt()
    private val namedDay = named?.get(1)?.toInt() ?: -1
    private val namedMonth = named?.get(2)
    private val zone = ZoneId.systemDefault()
    private val monthCache = HashMap<Int, Array<String>>(32)

    private fun calendarLabels(date: LocalDate): Array<String> {
        val key = date.year * 12 + date.monthValue
        return monthCache.getOrPut(key) {
            Array(calendars.size) { i -> date.format(calendars[i]).lowercase() }
        }
    }

    fun matches(note: Note): Boolean {
        if (text.isEmpty()) return true
        val content = note.work.lowercase() + "\u0000" + note.plan.lowercase()
        if (exact != null) return exact.containsMatchIn(normalized(content))
        if (reference != null) {
            val anchor = journalInstant(note.createdAt).atZone(zone).toLocalDate()
            if (reference in Split.dated(content, anchor)) return true
            if (!isToday) return false
        }
        if (text in content || (multiWord && words.all { it in content })) return true
        if (needsYoFold && 'ё' in content && foldedText in content.replace('ё', 'е')) return true
        val stamp = journalInstant(note.createdAt).atZone(zone)
        val date = stamp.toLocalDate()
        if (needsMeasured) {
            val expanded = if (needsDatedInDetails) Split.dated(content, date) else content
            if (measure in normalized(expanded)) return true
        }
        if (numeric != null) {
            return date.dayOfMonth == numericDay &&
                date.monthValue == numericMonth &&
                (numericYear == null || date.year == numericYear)
        }
        if (namedMonth != null) {
            return date.dayOfMonth == namedDay &&
                calendarLabels(date).any { it.startsWith(namedMonth) }
        }
        if (year) return date.year == yearInt
        if (time) return stamp.hour == timeHour && stamp.minute == timeMinute
        if (digits) return text in stamp.format(number)
        if (date == today) {
            val timeLabel = stamp.format(clock)
            if (text in "heute, $timeLabel" || text in "сегодня, $timeLabel") return true
        }
        return calendarLabels(date).any { text in it }
    }

    companion object {
        private val russian by lazy { Locale.forLanguageTag("ru") }
        private val dayFormat by lazy { DateTimeFormatter.ofPattern("dd.MM.yyyy", Locale.ROOT) }
        private val calendars by lazy {
            arrayOf(
                DateTimeFormatter.ofPattern("MMMM yyyy", Locale.GERMAN),
                DateTimeFormatter.ofPattern("MMMM yyyy\u202f'г.'", russian),
            )
        }
        private val clock by lazy { DateTimeFormatter.ofPattern("HH:mm", Locale.ROOT) }
        private val number by lazy { DateTimeFormatter.ofPattern("dd.MM.yyyy, HH:mm", Locale.ROOT) }
        private val wordsOnlyRegex by lazy { Regex("""[\p{L}\p{M}\s]+""") }
        private val spaceRegex by lazy { Regex("""\s+""") }
        private val numericRegex by lazy { Regex("""(\d{1,2})\.(\d{1,2})(?:\.(\d{4})?)?""") }
        private val namedRegex by lazy { Regex("""(\d{1,2})\.?\s+(\p{L}.*)""") }
        private val digitsRegex by lazy { Regex("""[\d.,:\s]+""") }
        private val yearRegex by lazy { Regex("""\d{4}""") }
        private val timeRegex by lazy { Regex("""\d{2}:\d{2}""") }
    }
}
