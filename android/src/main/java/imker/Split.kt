package imker.android

// Same bilingual rules as app/lib/classify-dictation.ts and iOS.
object Split {
    private fun pattern(s: String) = Regex(s, RegexOption.IGNORE_CASE)

    private data class Part(val sep: String, val text: String, var future: Boolean?)

    private val later =
        pattern(
            """(?<!\p{L})(?:morgen|übermorgen|später|demnächst|in einem monat|in einem tag|kommende woche|nächstes mal|nächste[nr]? (?:woche|monat|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|beim nächsten (?:mal|besuch|termin|durchgang)|bei der nächsten (?:durchsicht|kontrolle)|in (?:\d+|zwei|drei|vier|fünf|sechs|sieben|acht|zehn|vierzehn|einer?|ein paar) (?:tag(?:en)?|wochen?|monaten)|завтра|послезавтра|позже|в следующий раз|при следующем осмотре|на следующей неделе|в следующем месяце|через (?:\d+|один|два|три|четыре|пять|шесть|семь|десять|пару|несколько) (?:день|дня|дней|недели|недель)|через (?:сутки|неделю|месяц|день))(?!\p{L})"""
        )
    private val now =
        pattern(
            """(?<!\p{L})(?:heute|gerade|soeben|gestern|diesmal|сегодня|вчера|только что|сейчас)(?!\p{L})"""
        )
    private val intention =
        pattern(
            """(?<!\p{L})(?:muss|müssen|müsste[n]?|möchte[n]?|will|wollen|soll(?:te)?[nt]?|werde[n]? wir|werde|noch zu tun|nicht vergessen|bitte|hab(?:e|en)? (?:ich |wir )?vor|steht noch an|ist noch zu|vornehmen|vorgenommen|geplant|надо|нужно|нужн[аы]|необходимо|не забыть|не забудь|планирую|хочу|буду|будем|предстоит|следует|придётся|проверю|посмотрю|подкормлю|откачаю|добавлю|принесу|поставлю|сниму|дам|заменю|осмотрю|сделаю)(?!\p{L})"""
        )
    private val past =
        pattern(
            """(?<!\p{L})(?:hab(?:e|en)?|war(?:en)?|wurde[n]?|musste[n]?|wollte[n]?|konnte[n]?|hat(?:te)?|gemacht|gesehen|erledigt|vorbereitet|(?:über|nach)?geprüft|kontrolliert|(?:nach|ein|zu)?gefüttert|gegeben|behandelt|aufgesetzt|abgenommen|entfernt|entdeckt|gezählt|gewogen|gezeichnet|markiert|ausgetauscht|eingestellt|nachgelegt|geschleudert|eingehängt|reingehängt|rausgenommen|herausgenommen|eingesetzt|gewechselt|gefunden|gebrochen|zugesetzt|erweitert|geschwärmt|nachgesehen|geöffnet|geschaut|(?:проверил|сделал|осмотрел|дал|подкормил|покормил|кормил|увидел|видел|поставил|снял|добавил|заменил|обработал|откачал|успел|смог|хотел|подготовил|нашёл|нашел|забыл|был|смотрел|взвесил)[аио]?)(?!\p{L})"""
        )
    private val action =
        pattern(
            """(?<!\p{L})(?:(?:über|nach)?prüfen|kontrollieren|nachsehen|nachschauen|schauen|achten|(?:nach|ein|zu)?füttern|behandeln|aufsetzen|entfernen|geben|wechseln|mitbringen|mitnehmen|schleudern|wiegen|zählen|zeichnen|markieren|abnehmen|ausschneiden|einhängen|ersetzen|erweitern|einlegen|reinigen|nachlegen|austauschen|durchsehen|einengen|auflegen|holen|bestellen|kaufen|machen|einsetzen|umsetzen|bilden|проверить|осмотреть|посмотреть|подкормить|кормить|обработать|поставить|снять|дать|принести|взять|добавить|взвесить|заменить|купить|откачать|сделать|заглянуть|убрать|расширить|открыть|закрыть|вынуть|привезти)(?!\p{L})"""
        )
    private val observation =
        pattern(
            """(?<!\p{L})(?:ist|sind|liegt|liegen|legt|sitzt|sitzen|sieht|wirkt|reicht|genug|ausreichend|vorhanden|ruhig|unruhig|weisellos|brutfrei|keine? (?:brut|stifte|eier|königin|futter|schwarmzellen)|есть|нет|видно|хватает|достаточно|хорош(?:ий|ая|ее|о)|спокойн(?:ые|ая|ое)|работает|сеет)(?!\p{L})"""
        )
    private val report =
        pattern(
            """(?<!\p{L})(?:(?:muss|müsste) .{0,45} (?:gewesen |worden )?sein|kein\p{L}* .{0,40} (?:nötig|erforderlich)|nicht mehr nötig|не нужн[аоы]|не требуется|не пришлось|(?:muss|müssen|brauche[n]?) (?:\p{L}+ ){0,3}(?:nicht mehr|nichts mehr|nicht) (?:zu )?(?!vergessen)\p{L}+|не надо|не нужно|не придётся)(?!\p{L})"""
        )
    private val newPlan =
        pattern(
            """(?<!\p{L})(?:(?:ich|wir) (?:muss|müssen|will|wollen|werde|sollten)|надо|нужно|я буду)(?!\p{L})"""
        )
    private val dependent =
        pattern("""(?<!\p{L})(?:für|bis|seit|von|ab|am|на|до|с)(?: die| den| zum)?$""")
    private val boundary =
        pattern(
            """(?:[,;](?!\d)\s*|(?<=[!?])\s+|(?<=\.)\s+(?!Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)|\n+|\s+(?=(?:und|и|aber|но|а)\s))(?:(?:und|и|aber|но|а)\s+)?"""
        )
    private val timeChange =
        pattern("""\s+(?=(${later.pattern}|${newPlan.pattern})|${now.pattern})""")
    private val dependentQuestion = pattern("""\s+(?:ob|dass|чтобы)\s+""")
    private val morning = pattern("""(?<!\p{L})(?:heute|gestern|am) morgen(?!\p{L})""")
    private val necessity = pattern("""(?:hab(?:e|en)?|hat) .+ müssen[.!?]?$""")
    private val reported =
        pattern("""^(?:ob|wie|wann|wo|dass|что|чтобы)(?!\p{L})|^(?:\p{L}+\s+){1,3}ли(?!\p{L})""")
    private val conditional = pattern("""^(?:wenn|falls|если)(?!\p{L})""")

    private fun signal(s: String): Boolean? {
        val text = dependentQuestion.split(s.replace(Regex("\\s+"), " "), 2).first()
        val time = morning.replace(text, "heute")
        return when {
            report.containsMatchIn(text) || necessity.containsMatchIn(text) -> false
            intention.containsMatchIn(text) -> true
            past.containsMatchIn(text) -> false
            action.containsMatchIn(text) || later.find(time)?.range?.first == 0 -> true
            observation.containsMatchIn(text) -> false
            later.containsMatchIn(time) -> true
            now.containsMatchIn(text) -> false
            else -> null
        }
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
                    before.lowercase() in listOf("heute", "gestern") &&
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
        val out = mutableMapOf<Boolean, String>()
        for (p in parts) {
            val key = p.future ?: prev ?: selected
            val join = if (key == prev) p.sep else if (key in out) " " else ""
            out[key] = out[key].orEmpty() + join + p.text
            prev = key
        }
        return out[false].orEmpty() to out[true].orEmpty()
    }
}
