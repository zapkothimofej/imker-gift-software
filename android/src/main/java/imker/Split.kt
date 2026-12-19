package imker.android

import java.time.LocalDate
import java.time.format.DateTimeFormatter

// Same bilingual rules as app/lib/classify-dictation.ts and iOS.
object Split {
    private fun pattern(s: String) = Regex(s, RegexOption.IGNORE_CASE)

    private data class Part(val sep: String, val text: String, var future: Boolean?)

    private val ruDay = """(?:понедельник|вторник|среду|четверг|пятницу|субботу|воскресенье)"""
    private val ruSmall = """(?:один|одну|одна|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять|одиннадцать|двенадцать|тринадцать|четырнадцать|пятнадцать|шестнадцать|семнадцать|восемнадцать|девятнадцать|(?:двадцать|тридцать|сорок|пятьдесят|шестьдесят|семьдесят|восемьдесят|девяносто)(?: (?:один|одну|одна|два|две|три|четыре|пять|шесть|семь|восемь|девять))?)"""
    private val ruInterval = """(?:(?:[0-9]{1,3}|$ruSmall) (?:день|дня|дней|сутки|неделю|недели|недель|месяц|месяца|месяцев)|день|сутки|неделю|месяц)"""
    private val ruFuture = """в (?:следующий|следующую|следующее) $ruDay"""
    private val ruPast = """в (?:прошлый|прошлую|прошлое) $ruDay"""

    private val later by lazy {
        pattern(
            """(?<!\p{L})(?:morgen|übermorgen|später|demnächst|kommenden (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|in einem monat|in einem tag|kommende woche|nächstes mal|nächste[nr]? (?:woche|monat|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|beim nächsten (?:mal|besuch|termin|durchgang)|bei der nächsten (?:durchsicht|kontrolle)|in (?:\d+|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|dreizehn|vierzehn|fünfzehn|sechzehn|siebzehn|achtzehn|neunzehn|zwanzig|einundzwanzig|eine?[rm]?|ein paar) (?:tag(?:en)?|wochen?|monat(?:en)?)|завтра|послезавтра|позже|в следующий раз|при следующем осмотре|на следующей неделе|в следующем месяце|$ruFuture|через $ruInterval|через (?:пару|несколько) (?:день|дня|дней|сутки|неделю|недели|недель|месяц|месяца|месяцев))(?!\p{L})"""
        )
    }
    private val now by lazy {
        pattern(
            """(?<!\p{L})(?:$ruPast|на прошлой неделе|$ruInterval назад|heute|gerade|soeben|gestern|vorgestern|letzte woche|vor (?:\d+|\p{L}+) (?:tag(?:en)?|wochen?|monat(?:en)?)|diesmal|сегодня|вчера|позавчера|только что|сейчас)(?!\p{L})"""
        )
    }
    private val intention by lazy {
        pattern(
            """(?<!\p{L})(?:muss|müssen|müsste[n]?|möcht(?:en?)?|will|wollen|soll(?:te)?[nt]?|werde[n]? wir|werde|noch zu tun|nicht vergessen|bitte|hab(?:e|en)? (?:ich |wir )?vor|steht noch an|ist noch zu|vornehmen|vorgenommen|geplant|надо|нужно|нужн[аы]|необходимо|не забыть|не забудь|планирую|хочу|буду|будем|предстоит|следует|придётся|проверю|посмотрю|подкормлю|откачаю|добавлю|принесу|поставлю|сниму|дам|заменю|осмотрю|сделаю)(?!\p{L})"""
        )
    }
    private val past by lazy {
        pattern(
            """(?<!\p{L})(?:hab(?:e|en)?|war(?:en)?|wurde[n]?|musste[n]?|wollte[n]?|konnte[n]?|hat(?:te)?|gemacht|gesehen|erledigt|vorbereitet|(?:über|nach)?geprüft|kontrolliert|(?:nach|ein|zu)?gefüttert|gegeben|behandelt|aufgesetzt|abgenommen|entfernt|entdeckt|gezählt|gewogen|gezeichnet|markiert|ausgetauscht|eingestellt|nachgelegt|geschleudert|eingehängt|reingehängt|rausgenommen|herausgenommen|eingesetzt|gewechselt|gefunden|gebrochen|zugesetzt|erweitert|geschwärmt|nachgesehen|geöffnet|geschaut|(?:установил|переставил|поменял|убрал|обнаружил|проверил|посмотрел|сделал|осмотрел|дал|подкормил|покормил|кормил|увидел|видел|поставил|снял|добавил|заменил|обработал|откачал|успел|смог|хотел|подготовил|нашёл|нашел|забыл|был|смотрел|взвесил)[аио]?)(?!\p{L})"""
        )
    }
    private val action by lazy {
        pattern(
            """(?<!\p{L})(?:(?:über|nach)?prüfen|kontrollieren|nachsehen|nachschauen|schauen|achten|(?:nach|ein|zu)?füttern|behandeln|aufsetzen|entfernen|geben|wechseln|mitbringen|mitnehmen|schleudern|wiegen|zählen|zeichnen|markieren|abnehmen|ausschneiden|einhängen|ersetzen|erweitern|einlegen|reinigen|nachlegen|austauschen|durchsehen|einengen|auflegen|holen|bestellen|kaufen|machen|einsetzen|umsetzen|bilden|поменять|проконтролировать|установить|переставить|проверить|осмотреть|посмотреть|подкормить|кормить|обработать|поставить|снять|дать|принести|взять|добавить|взвесить|заменить|купить|откачать|сделать|заглянуть|убрать|расширить|открыть|закрыть|вынуть|привезти)(?!\p{L})"""
        )
    }
    private val observation by lazy {
        pattern(
            """(?<!\p{L})(?:ist|sind|liegt|liegen|legt|sitzt|sitzen|sieht|wirkt|reicht|genug|ausreichend|vorhanden|ruhig|unruhig|weisellos|brutfrei|keine? (?:brut|stifte|eier|königin|futter|schwarmzellen)|есть|нет|видно|хватает|достаточно|хорош(?:ий|ая|ее|о)|спокойн(?:ые|ая|ое)|работает|сеет)(?!\p{L})"""
        )
    }
    private val report by lazy {
        pattern(
            """(?<!\p{L})(?:(?:muss|müsste) .{0,45} (?:gewesen |worden )?sein|kein\p{L}* .{0,40} (?:nötig|erforderlich)|nicht mehr nötig|не нужн[аоы]|не требуется|не пришлось|(?:muss|müssen|brauche[n]?) (?:\p{L}+ ){0,3}(?:nicht mehr|nichts mehr|nicht) (?:zu )?(?!vergessen)\p{L}+|не надо|не нужно|не придётся)(?!\p{L})"""
        )
    }
    private val newPlan by lazy {
        pattern(
            """(?<!\p{L})(?:(?:ich|wir) (?:muss|müssen|will|wollen|werde|möcht(?:en?)?|sollten)|надо|нужно|я буду|я хочу|я планирую|мне надо|мне нужно)(?!\p{L})"""
        )
    }
    private val dependent by lazy {
        pattern("""(?<!\p{L})(?:für|bis|seit|von|ab|am|на|до|с)(?: die| den| zum)?$""")
    }
    private val boundary by lazy {
        pattern(
            """(?:[,;](?!\d)\s*|(?<=[!?])\s+|(?<=\.)\s+(?!Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)|\n+|\s+(?=(?:und|и|aber|но|а)\s))(?:(?:und|и|aber|но|а)\s+)?"""
        )
    }
    private val timeChange by lazy {
        pattern("""\s+(?=(${later.pattern}|${newPlan.pattern})|${now.pattern})""")
    }
    private val dependentQuestion by lazy { pattern("""\s+(?:ob|dass|чтобы)\s+""") }
    private val morning by lazy {
        pattern("""(?<!\p{L})(?:heute|gestern|vorgestern|am) morgen(?!\p{L})""")
    }
    private val necessity by lazy { pattern("""(?:hab(?:e|en)?|hat) .+ müssen[.!?]?$""") }
    private val reported by lazy {
        pattern("""^(?:ob|wie|wann|wo|dass|что|чтобы)(?!\p{L})|^(?:\p{L}+\s+){1,3}ли(?!\p{L})""")
    }
    private val conditional by lazy { pattern("""^(?:wenn|falls|если)(?!\p{L})""") }
    private val whitespace by lazy { Regex("\\s+") }

    private fun signal(s: String): Boolean? {
        val text = dependentQuestion.split(s.replace(whitespace, " "), 2).first()
        val time = morning.replace(text, "heute")
        if (report.containsMatchIn(text) || (text.contains("müssen", ignoreCase = true) && necessity.containsMatchIn(text))) return false
        if (intention.containsMatchIn(text)) return true
        if (past.containsMatchIn(text)) return false
        val laterHit = later.find(time)
        if (action.containsMatchIn(text) || laterHit?.range?.first == 0) return true
        if (observation.containsMatchIn(text)) return false
        if (laterHit != null) return true
        if (now.containsMatchIn(text)) return false
        return null
    }

    private val counts by lazy {
        "null ноль|ein eins eine einen einem einer один одну одна|zwei два две|drei три|vier четыре|fünf пять|sechs шесть|sieben семь|acht восемь|neun девять|zehn десять|elf одиннадцать|zwölf двенадцать|dreizehn тринадцать|vierzehn четырнадцать|fünfzehn пятнадцать|sechzehn шестнадцать|siebzehn семнадцать|achtzehn восемнадцать|neunzehn девятнадцать|zwanzig двадцать|einundzwanzig|zweiundzwanzig|dreiundzwanzig|vierundzwanzig|fünfundzwanzig|sechsundzwanzig|siebenundzwanzig|achtundzwanzig|neunundzwanzig|dreißig"
            .split("|")
            .map { it.split(" ") }
    }
    private val countPattern = """\d+|null|ein(?:s|e|en)?|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|dreizehn|vierzehn|fünfzehn|sechzehn|siebzehn|achtzehn|neunzehn|zwanzig|(?:ein|zwei|drei|vier|fünf|sechs|sieben|acht|neun)undzwanzig|dreißig"""
    private val ruNumber = """(?:(?:сто|двести|триста|четыреста|пятьсот|шестьсот|семьсот|восемьсот|девятьсот)(?: $ruSmall)?|$ruSmall)"""
    private val amountPattern = """\d+[.,]\d+|(?:$countPattern)(?: komma (?:$countPattern))?|anderthalb|eineinhalb|zweieinhalb|dreieinhalb|viereinhalb|fünfeinhalb|полтора|полторы|(?:ноль|$ruNumber|\d+)(?: с половиной| запятая (?:$ruSmall|\d+))?"""
    private val unitPattern = """(?:brut|futter|honig|leer|drohnen)?waben?|rähmchen|zargen?|weiselzellen?|schwarmzellen?|milben?|mittelwand|mittelwände|honigraum|honigräume|uhr|stunden?|minuten?|prozent|grad(?: celsius| fahrenheit)?|рам(?:ка|ки|ку|ок)|маточн(?:ая ячейка|ые ячейки|ых ячеек)|сот(?:а|ы|ов)?|маточни(?:к|ка|ков)|клещ(?:а|ей)?|корпус(?:а|ов)?|час(?:а|ов)?|минут(?:а|ы|у)?|процент(?:а|ов)?|градус(?:а|ов)?(?: цельсия| по цельсию| по фаренгейту)?|milliliter|ml|kilogramme?|kilo|kg|gramm|litern?|(?:килограмм|грамм|миллилитр|литр)(?:а|ов)?|кило|кг|мл|г|л"""
    private val quantity by lazy { pattern("""(?<![\p{L}\d])($amountPattern)\s*($unitPattern)(?!\p{L})""") }
    private val correction by lazy { pattern("""(?<![\p{L}\d.,])(?<!komma )(?<!запятая )(?:$amountPattern)(?: *(?:$unitPattern))?,? (?:nein|ich meine|besser gesagt|нет|точнее|вернее|то есть),? (?=(?:$amountPattern) *(?:$unitPattern)(?!\p{L}))""") }
    private val repeatedCount by lazy {
        val restarts =
            counts
                .mapIndexed { number, words ->
                    val count = "(?:" + number + "|" + words.joinToString("|") + ")"
                    count + "(?:,? +" + count + ")+"
                }
                .joinToString("|")
        pattern("""(?<![\p{L}\d.,])(?<!komma )(?<!запятая )(?:$restarts)(?= *(?:$unitPattern)(?!\p{L}))""")
    }
    private val workPrefix by lazy { pattern("""^(?:(?:heute|сегодня) (?!ist |sind |war |waren |hat |haben |liegt |sitzt |morgen |abend |früh |mittag |утром |вечером )|(?:(?:ich|wir) hab(?:e|en)?|hab(?:e|en)? (?:ich|wir)|hab(?:e|en)?(?= heute )|я) ){1,3}""") }
    private val planPrefix by lazy { pattern("""^(?:(?:dann|bitte|nächste woche(?!\s*\(\d)|nächstes mal|beim nächsten (?:mal|besuch)|bei der nächsten durchsicht|в следующий раз|при следующем осмотре|на следующей неделе(?!\s*\(\d)|(?:ich|wir) (?:möcht(?:en?)?|will|wollen|muss|müssen|werden?)|(?:möcht(?:en?)?|will|wollen|muss|müssen|werden?) (?:ich|wir)|(?:möcht(?:en?)?|will|wollen|muss|müssen|werden?)(?= (?:nächste woche|nächstes mal|beim nächsten mal|morgen|übermorgen|in (?:\d+|\p{L}+) (?:tag|woche|monat)))|(?:я )?(?:хочу|планирую)|(?:мне |нам )?(?:надо|нужно|необходимо)(?: будет)?)[,:]? ){1,5}""") }

    private val russianValues by lazy {
        buildMap {
            counts.forEachIndexed { n, group -> group.forEach { put(it, n) } }
            "двадцать тридцать сорок пятьдесят шестьдесят семьдесят восемьдесят девяносто"
                .split(" ")
                .forEachIndexed { i, word -> put(word, (i + 2) * 10) }
            "сто двести триста четыреста пятьсот шестьсот семьсот восемьсот девятьсот"
                .split(" ")
                .forEachIndexed { i, word -> put(word, (i + 1) * 100) }
        }
    }

    private val germanValues by lazy {
        buildMap { counts.forEachIndexed { n, group -> group.forEach { put(it, n) } } }
    }

    private fun spokenNumber(amount: String): String {
        val lower = amount.lowercase()
        if (lower == "полтора" || lower == "полторы") return "1,5"
        if (lower.endsWith(" с половиной")) return spokenNumber(lower.removeSuffix(" с половиной")) + ",5"
        if (" запятая " in lower) return lower.split(" запятая ").joinToString(",") { spokenNumber(it) }
        if (lower.isNotEmpty() && lower.first() in 'а'..'я') {
            val words = lower.split(" ")
            if (words.all { it in russianValues }) return words.sumOf { russianValues.getValue(it) }.toString()
        }
        if (lower == "anderthalb") return "1,5"
        if (lower.endsWith("einhalb")) return spokenNumber(lower.dropLast(7).ifEmpty { "ein" }) + ",5"
        return lower.split(" komma ").joinToString(",") { word ->
            germanValues[word]?.toString() ?: word
        }
    }

    private val nextWeek by lazy { pattern("""(?<!\p{L})(nächste woche|на следующей неделе)(?!\p{L}|\s*\(\d)""") }
    private val compactRuPlan by lazy { pattern("""(?<!\p{L})(завтра|послезавтра|через (?:[а-яё0-9]+ ){0,3}(?:день|дня|дней|сутки|неделю|недели|недель|месяц|месяца|месяцев)|в следующ(?:ий|ую|ее) [а-яё]+)(?:,)? (?:(?:я )?(?:хочу|планирую)|(?:мне |нам )?(?:надо|нужно|необходимо)(?: будет)?) """) }
    private val compactRuPast by lazy { pattern("""(?<!\p{L})(вчера|позавчера|назад|в прошл(?:ый|ую|ое) [а-яё]+) я """) }
    private val compactDePast by lazy { pattern("""((?:vor (?:\d+|\p{L}+) (?:tag(?:en)?|wochen?|monat(?:en)?)|(?:vorgestern|gestern)(?: abend| morgen| früh| mittag)?)) hab(?:e|en)? (?:ich|wir) """) }
    private val compactDeFuture by lazy { pattern("""(?:^|(?<= und ))(am (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|(?:morgen|übermorgen)(?: früh| abend| mittag)?|in (?:\d+|\p{L}+) (?:tag(?:en)?|wochen?|monat(?:en)?)|nächsten (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)) (?:(?:möcht(?:en?)?|will|wollen|muss|müssen|werden?) (?:ich|wir) |bitte )""") }
    private val compactDeGive by lazy { pattern("""^(?:gebe? ich|ich gebe?|geben wir|wir geben) (.+?)(?:\.)?$""") }
    private val compactDeCut by lazy { pattern("""^wird (?:der |die |das )?(.+?) (?:raus|heraus|aus)geschnitten\.?$""") }
    private val compactDeAndModal by lazy { pattern(""" und (?:dann )?(?:(?:ich|wir) (?:möcht(?:en?)?|will|wollen|muss|müssen|werden?)|(?:möcht(?:en?)?|will|wollen|muss|müssen|werden?) (?:ich|wir)) """) }
    private val compactDeBeesNext by lazy { pattern("""^(?:denen|ihnen|den bienen|meinen bienen) (?:nächste woche|nächstes mal) (?=.+ geben)""") }
    private val compactDeBees by lazy { pattern("""(?<!\p{L})(?:meinen bienen|den bienen|denen|ihnen) (?=[^.!?]*(?<!\p{L})(?:gegeben|geben)(?!\p{L}))""") }
    private val fillerAehm by lazy { pattern("""[, ]+ähm?[, ]+""") }
    private val multiSpace by lazy { pattern(""" +""") }
    private val greetingPrefix by lazy { pattern("""^(?:(?:ja also|hallo|hi|ähm?|also|okay|привет|здравствуйте|добрый день|ну)[,!.\s]+|(?:so|так)[,!.]\s*)+""") }
    private val closingSuffix by lazy { pattern("""(?:[\s,]+(?:so|okay|das war(?:s|[’']s)|всё|все понятно)[.!]*)+$""") }

    private val correctionHints = arrayOf("nein", "meine", "besser", "нет", "точнее", "вернее", "то есть")
    private val relativeDateHints =
        arrayOf(
            "morgen",
            "gestern",
            "woche",
            "tag",
            "monat",
            "montag",
            "dienstag",
            "mittwoch",
            "donnerstag",
            "freitag",
            "samstag",
            "sonntag",
            "завтра",
            "вчера",
            "недел",
            "назад",
            "через",
            "следующ",
            "прошл",
        )

    private fun hasRelativeDateHint(text: String): Boolean {
        if (text.length < 3) return false
        for (h in relativeDateHints) if (text.contains(h, ignoreCase = true)) return true
        return false
    }

    private fun compact(text: String, future: Boolean): String {
        if (". " in text) return text.split(". ").joinToString(". ") { compact(it, future) }
        var stripped = text.replace(if (future) planPrefix else workPrefix, "")
        // Russian rules need Cyrillic to match. German rules always run: a German note may contain one Russian word.
        if (hasCyrillic(stripped)) {
            stripped = stripped.replace(compactRuPlan, "$1 ").replace(compactRuPast, "$1 ")
        }
        stripped =
            stripped
                .replace(compactDePast, "$1 ")
                .replace(compactDeFuture, "$1 ")
                .replace(compactDeGive, "$1 geben")
                .replace(compactDeCut, "$1 ausschneiden")
                .replace(compactDeAndModal, " und ")
                .replace(compactDeBeesNext, "")
        if (stripped.contains("geben", ignoreCase = true)) {
            stripped = stripped.replace(compactDeBees, "")
        }
        val note = measured(stripped)
        if (note.isEmpty()) return text
        if (note == text) return if (hasRelativeDateHint(note) && relativeDate.find(note)?.range?.first == 0) text.replaceFirstChar { it.uppercase() } else text
        val week = nextWeek.find(text)?.value
        val summary = if (week != null && !nextWeek.containsMatchIn(note)) "$week $note" else note
        return summary.removeSuffix(".").replaceFirstChar { it.uppercase() }
    }

    fun summarize(text: String, selected: Boolean, today: LocalDate = LocalDate.now()): Pair<String, String> {
        var clean = text.trim().replace(fillerAehm, " ")
        if (correctionHints.any { clean.contains(it, ignoreCase = true) }) {
            clean = clean.replace(correction, "")
        }
        clean =
            clean
                .replace(repeatedCount) { it.value.substringAfterLast(' ') }
                .replace(multiSpace, " ")
                .replace(greetingPrefix, "")
                .replace(closingSuffix, "")
        val (work, plan) = split(clean.ifEmpty { text }, selected)
        return dated(compact(work, false), today) to dated(compact(plan, true), today)
    }

    fun isMeasurement(text: String) = quantity.matches(text)

    fun measured(text: String): String {
        if (text.length < 2) return text
        return text.replace(quantity) { match ->
            val (amount, unit) = match.destructured
            val lower = unit.lowercase()
            val symbol = when {
                "celsius" in lower || "цельси" in lower -> "°C"
                "fahrenheit" in lower || "фаренгейту" in lower -> "°F"
                lower.startsWith("grad") || lower.startsWith("градус") -> "°"
                lower.startsWith("prozent") || lower.startsWith("процент") -> "%"
                lower.startsWith("кило") -> "кг"
                lower.startsWith("грамм") -> "г"
                lower.startsWith("литр") -> "л"
                lower.startsWith("миллилитр") -> "мл"
                lower.startsWith("kilo") -> "kg"
                lower.startsWith("liter") -> "l"
                lower == "gramm" -> "g"
                lower == "milliliter" -> "ml"
                else -> unit
            }
            spokenNumber(amount) + " " + symbol
        }
    }

    fun dated(value: String, today: LocalDate): String {
        if (!hasRelativeDateHint(value)) return value
        return value.replace(relativeDate) { resolveDate(it.value, today) }
    }

    private val relativePhrase = """(?<!\p{L})(?:(?<!heute )(?<!gestern )(?<!vorgestern )(?<!am )(?<!jeden )(?<!guten )(?<!frühen )morgen|завтра|übermorgen|послезавтра|gestern|вчера|vorgestern|позавчера|(?:nächsten|kommenden|letzten|(?:nächste|kommende|letzte) woche(?: am)?) (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|(?:nächste|kommende|letzte) woche|$ruFuture|$ruPast|на (?:следующей|прошлой) неделе во? $ruDay|на следующей неделе|на прошлой неделе|$ruInterval назад|(?:in|vor) (?:[0-9]{1,3}|[\p{L}]+) (?:tag(?:en)?|wochen?|monat(?:en)?)|через $ruInterval)"""
    private val relativeDate by lazy { pattern("""$relativePhrase(?!\p{L}|\s*\(\d)""") }
    private val reminder by lazy { pattern("""$relativePhrase \((\d{2}\.\d{2}\.\d{4})(?:–(\d{2}\.\d{2}\.\d{4}))?\)""") }

    fun visitReminder(text: String, anchor: LocalDate, today: LocalDate, now: String, tomorrow: String): String {
        if (!hasRelativeDateHint(text)) return text
        val source = dated(text, anchor)
        if (anchor == today) return source
        return source.replace(reminder) { match ->
            val (start, end) = match.destructured
            when {
                end.isNotEmpty() -> "$start–$end"
                start == today.format(dateFormat) -> "$now ($start)"
                start == today.plusDays(1).format(dateFormat) -> "$tomorrow ($start)"
                else -> start
            }
        }
    }

    private val weekdays by lazy {
        "montag dienstag mittwoch donnerstag freitag samstag sonntag понедельник вторник среду четверг пятницу субботу воскресенье".split(" ")
    }
    private val dateFormat by lazy { DateTimeFormatter.ofPattern("dd.MM.yyyy") }

    private fun resolveDate(phrase: String, today: LocalDate): String {
        val lower = phrase.lowercase()
        val ago = lower.endsWith(" назад")
        val words = (if (ago) "vor " + lower.removeSuffix(" назад") else lower).split(" ")
        val unit = words.last()
        val weekday = weekdays.indexOf(unit) % 7
        val previous = ago || lower.startsWith("в прошл") || lower.startsWith("letzt") || lower.startsWith("на прошлой") || lower.startsWith("vor ")
        val monday = today.plusDays((if (previous) -6L else 8L) - today.dayOfWeek.value)
        fun result(date: LocalDate) = "$phrase (${date.format(dateFormat)})"
        if (weekday >= 0) return result(monday.plusDays(weekday.toLong()))
        if (words.first() in listOf("nächste", "kommende", "letzte", "на"))
            return "$phrase (${monday.format(dateFormat)}–${monday.plusDays(6).format(dateFormat)})"
        if (words.size == 1) return result(today.plusDays(when (lower) {
            "übermorgen", "послезавтра" -> 2L
            "vorgestern", "позавчера" -> -2L
            "gestern", "вчера" -> -1L
            else -> 1L
        }))
        val count = if (words.size == 2) 1L else spokenNumber(words.drop(1).dropLast(1).joinToString(" ")).toLongOrNull() ?: return phrase
        if (count < 1) return phrase
        val amount = if (previous) -count else count
        return result(when {
            unit.startsWith("monat") || unit.startsWith("месяц") -> today.plusMonths(amount)
            unit.startsWith("woche") || unit.startsWith("недел") -> today.plusWeeks(amount)
            else -> today.plusDays(amount)
        })
    }

    fun split(input: String, selected: Boolean): Pair<String, String> {
        val parts = mutableListOf<Part>()
        var sep = ""
        fun phrase(s: String) {
            var start = 0
            for (hit in timeChange.findAll(s)) {
                val before = s.substring(start, hit.range.first)
                val future = hit.groups[1] != null
                if (dependent.containsMatchIn(before) || dependentQuestion.containsMatchIn(before))
                    continue
                if (
                    before.lowercase() in listOf("heute", "gestern", "vorgestern") &&
                        hit.groupValues[1].lowercase() == "morgen"
                )
                    continue
                if (!future && !action.containsMatchIn(before) && !later.containsMatchIn(before))
                    continue
                if (signal(before) != !future) continue
                parts += Part(sep, before, !future)
                sep = hit.value
                start = hit.range.last + 1
            }
            val rest = s.substring(start)
            if (rest.isNotEmpty()) parts += Part(sep, rest, signal(rest))
        }
        var start = 0
        for (hit in boundary.findAll(input)) {
            phrase(input.substring(start, hit.range.first).trim())
            start = hit.range.last + 1
            sep = hit.value
        }
        phrase(input.substring(start).trim())
        for (i in 1 until parts.size) {
            val p = parts[i]
            val prev = parts[i - 1]
            if (',' in p.sep) {
                if (reported.containsMatchIn(p.text)) p.future = prev.future
                if (conditional.containsMatchIn(prev.text)) prev.future = p.future
            }
        }
        for (i in parts.size - 2 downTo 0) {
            val p = parts[i]
            if (
                p.future == null &&
                    parts[i + 1].sep.trim().lowercase() in listOf("und", "и") &&
                    p.text.last() !in ".!?"
            )
                p.future = parts[i + 1].future
        }
        var prev: Boolean? = null
        val workOut = StringBuilder()
        val planOut = StringBuilder()
        for (p in parts) {
            val key = p.future ?: prev ?: selected
            val target = if (key) planOut else workOut
            val join = if (key == prev) p.sep else if (target.isNotEmpty()) " " else ""
            target.append(join).append(p.text)
            prev = key
        }
        return workOut.toString() to planOut.toString()
    }
}
