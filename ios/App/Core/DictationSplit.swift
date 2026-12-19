import Foundation

enum EntryField: String, Hashable { case done, next }

// Mirrors app/lib/classify-dictation.ts. Both clients run the same bilingual examples
// in Tests/web-compat.mjs and keep the original spelling, punctuation and quantities.
enum DictationSplit {
  private struct Part {
    let separator: String
    let text: String
    var field: EntryField?
  }

  private static func regex(_ pattern: String) -> NSRegularExpression {
    // All patterns are compile-time constants.
    try! NSRegularExpression(pattern: pattern, options: .caseInsensitive)
  }
  private static func words(_ alternatives: String...) -> NSRegularExpression {
    regex(#"(?<!\p{L})(?:"# + alternatives.joined(separator: "|") + #")(?!\p{L})"#)
  }

  private static let ruDay = #"(?:понедельник|вторник|среду|четверг|пятницу|субботу|воскресенье)"#
  private static let ruSmall = #"(?:один|одну|одна|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять|одиннадцать|двенадцать|тринадцать|четырнадцать|пятнадцать|шестнадцать|семнадцать|восемнадцать|девятнадцать|(?:двадцать|тридцать|сорок|пятьдесят|шестьдесят|семьдесят|восемьдесят|девяносто)(?: (?:один|одну|одна|два|две|три|четыре|пять|шесть|семь|восемь|девять))?)"#
  private static let ruInterval = #"(?:(?:[0-9]{1,3}|\#(ruSmall)) (?:день|дня|дней|сутки|неделю|недели|недель|месяц|месяца|месяцев)|день|сутки|неделю|месяц)"#
  private static let ruFuture = #"в (?:следующий|следующую|следующее) \#(ruDay)"#
  private static let ruPast = #"в (?:прошлый|прошлую|прошлое) \#(ruDay)"#

  private static let later = words(
    #"morgen|übermorgen|später|demnächst|kommenden (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|in einem monat|in einem tag|kommende woche|nächstes mal|nächste[nr]? (?:woche|monat|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)"#,
    #"beim nächsten (?:mal|besuch|termin|durchgang)|bei der nächsten (?:durchsicht|kontrolle)"#,
    #"in (?:\d+|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|dreizehn|vierzehn|fünfzehn|sechzehn|siebzehn|achtzehn|neunzehn|zwanzig|einundzwanzig|eine?[rm]?|ein paar) (?:tag(?:en)?|wochen?|monat(?:en)?)"#,
    #"завтра|послезавтра|позже|в следующий раз|при следующем осмотре|на следующей неделе|в следующем месяце"#,
    #"\#(ruFuture)|через \#(ruInterval)|через (?:пару|несколько) (?:день|дня|дней|сутки|неделю|недели|недель|месяц|месяца|месяцев)"#
  )
  private static let now = words(
    #"\#(ruPast)|на прошлой неделе|\#(ruInterval) назад|heute|gerade|soeben|gestern|vorgestern|letzte woche|vor (?:\d+|\p{L}+) (?:tag(?:en)?|wochen?|monat(?:en)?)|diesmal|сегодня|вчера|позавчера|только что|сейчас"#
  )
  private static let intention = words(
    #"muss|müssen|müsste[n]?|möcht(?:en?)?|will|wollen|soll(?:te)?[nt]?|werde[n]? wir|werde|noch zu tun|nicht vergessen|bitte"#,
    #"hab(?:e|en)? (?:ich |wir )?vor|steht noch an|ist noch zu|vornehmen|vorgenommen|geplant"#,
    #"надо|нужно|нужн[аы]|необходимо|не забыть|не забудь|планирую|хочу|буду|будем|предстоит|следует|придётся"#,
    #"проверю|посмотрю|подкормлю|откачаю|добавлю|принесу|поставлю|сниму|дам|заменю|осмотрю|сделаю"#
  )
  private static let past = words(
    #"hab(?:e|en)?|war(?:en)?|wurde[n]?|musste[n]?|wollte[n]?|konnte[n]?|hat(?:te)?|gemacht|gesehen|erledigt|vorbereitet"#,
    #"(?:über|nach)?geprüft|kontrolliert|(?:nach|ein|zu)?gefüttert|gegeben|behandelt|aufgesetzt|abgenommen|entfernt|entdeckt|gezählt|gewogen|gezeichnet|markiert|ausgetauscht|eingestellt|nachgelegt|geschleudert|eingehängt|reingehängt|rausgenommen|herausgenommen|eingesetzt|gewechselt|gefunden|gebrochen|zugesetzt|erweitert|geschwärmt|nachgesehen|geöffnet|geschaut"#,
    #"(?:установил|переставил|поменял|убрал|обнаружил|проверил|посмотрел|сделал|осмотрел|дал|подкормил|покормил|кормил|увидел|видел|поставил|снял|добавил|заменил|обработал|откачал|успел|смог|хотел|подготовил|нашёл|нашел|забыл|был|смотрел|взвесил)[аио]?"#
  )
  private static let action = words(
    #"(?:über|nach)?prüfen|kontrollieren|nachsehen|nachschauen|schauen|achten|(?:nach|ein|zu)?füttern|behandeln|aufsetzen|entfernen|geben|wechseln|mitbringen|mitnehmen|schleudern|wiegen|zählen|zeichnen|markieren|abnehmen|ausschneiden|einhängen|ersetzen|erweitern|einlegen|reinigen|nachlegen|austauschen|durchsehen|einengen|auflegen|holen|bestellen|kaufen|machen|einsetzen|umsetzen|bilden"#,
    #"поменять|проконтролировать|установить|переставить|проверить|осмотреть|посмотреть|подкормить|кормить|обработать|поставить|снять|дать|принести|взять|добавить|взвесить|заменить|купить|откачать|сделать|заглянуть|убрать|расширить|открыть|закрыть|вынуть|привезти"#
  )
  private static let observation = words(
    #"ist|sind|liegt|liegen|legt|sitzt|sitzen|sieht|wirkt|reicht|genug|ausreichend|vorhanden|ruhig|unruhig|weisellos|brutfrei|keine? (?:brut|stifte|eier|königin|futter|schwarmzellen)"#,
    #"есть|нет|видно|хватает|достаточно|хорош(?:ий|ая|ее|о)|спокойн(?:ые|ая|ое)|работает|сеет"#
  )
  private static let report = words(
    #"(?:muss|müsste) .{0,45} (?:gewesen |worden )?sein|kein\p{L}* .{0,40} (?:nötig|erforderlich)|nicht mehr nötig"#,
    #"не нужн[аоы]|не требуется|не пришлось"#,
    #"(?:muss|müssen|brauche[n]?) (?:\p{L}+ ){0,3}(?:nicht mehr|nichts mehr|nicht) (?:zu )?(?!vergessen)\p{L}+"#,
    #"не надо|не нужно|не придётся"#
  )
  private static let newPlan = words(
    #"(?:ich|wir) (?:muss|müssen|will|wollen|werde|möcht(?:en?)?|sollten)|надо|нужно|я буду|я хочу|я планирую|мне надо|мне нужно"#
  )
  private static let dependent = regex(
    #"(?<!\p{L})(?:für|bis|seit|von|ab|am|на|до|с)(?: die| den| zum)?$"#)
  private static let boundary = regex(
    #"(?:[,;](?!\d)\s*|(?<=[!?])\s+|(?<=\.)\s+(?!Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)|\n+|\s+(?=(?:und|и|aber|но|а)\s))(?:(?:und|и|aber|но|а)\s+)?"#
  )
  private static let timeChange = regex(
    #"\s+(?=(\#(later.pattern)|\#(newPlan.pattern))|\#(now.pattern))"#)
  private static let dependentQuestion = regex(#"\s+(?:ob|dass|чтобы)\s+"#)
  private static let morning = regex(#"(?<!\p{L})(?:heute|gestern|vorgestern|am) morgen(?!\p{L})"#)
  private static let necessity = regex(#"(?:hab(?:e|en)?|hat) .+ müssen[.!?]?$"#)
  private static let reported = regex(
    #"^(?:ob|wie|wann|wo|dass|что|чтобы)(?!\p{L})|^(?:\p{L}+\s+){1,3}ли(?!\p{L})"#)
  private static let conditional = regex(#"^(?:wenn|falls|если)(?!\p{L})"#)

  private static func signal(_ phrase: String) -> EntryField? {
    var text = phrase.split(whereSeparator: \.isWhitespace).joined(separator: " ")
    if let question = dependentQuestion.first(in: text) {
      text = (text as NSString).substring(to: question.range.location)
    }
    let time = morning.stringByReplacingMatches(
      in: text, range: text.fullRange, withTemplate: "heute")
    if report.test(text) || necessity.test(text) { return .done }
    if intention.test(text) { return .next }
    if past.test(text) { return .done }
    if action.test(text) || later.first(in: time)?.range.location == 0 { return .next }
    if observation.test(text) { return .done }
    if later.test(time) { return .next }
    if now.test(text) { return .done }
    return nil
  }

  private static func addPhrase(_ text: String, after separator: String, to parts: inout [Part]) {
    let ns = text as NSString
    var separator = separator
    var start = 0
    for hit in timeChange.matches(in: text, range: text.fullRange) {
      let before = ns.substring(with: NSRange(location: start, length: hit.range.location - start))
      let future = hit.range(at: 1).location != NSNotFound
      if dependent.test(before) || dependentQuestion.test(before) { continue }
      if future && ["heute", "gestern", "vorgestern"].contains(before.lowercased())
        && ns.substring(with: hit.range(at: 1)).lowercased() == "morgen"
      {
        continue
      }
      if !future && !action.test(before) && !later.test(before) { continue }
      guard let field = signal(before), field != (future ? .next : .done) else { continue }
      parts.append(Part(separator: separator, text: before, field: field))
      separator = ns.substring(with: hit.range)
      start = NSMaxRange(hit.range)
    }
    let rest = ns.substring(from: start)
    if !rest.isEmpty { parts.append(Part(separator: separator, text: rest, field: signal(rest))) }
  }

  private static let counts = "null ноль|ein eins eine einen einem einer один одну одна|zwei два две|drei три|vier четыре|fünf пять|sechs шесть|sieben семь|acht восемь|neun девять|zehn десять|elf одиннадцать|zwölf двенадцать|dreizehn тринадцать|vierzehn четырнадцать|fünfzehn пятнадцать|sechzehn шестнадцать|siebzehn семнадцать|achtzehn восемнадцать|neunzehn девятнадцать|zwanzig двадцать|einundzwanzig|zweiundzwanzig|dreiundzwanzig|vierundzwanzig|fünfundzwanzig|sechsundzwanzig|siebenundzwanzig|achtundzwanzig|neunundzwanzig|dreißig".split(separator: "|").map { $0.split(separator: " ") }
  private static let countPattern = #"\d+|null|ein(?:s|e|en)?|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|dreizehn|vierzehn|fünfzehn|sechzehn|siebzehn|achtzehn|neunzehn|zwanzig|(?:ein|zwei|drei|vier|fünf|sechs|sieben|acht|neun)undzwanzig|dreißig"#
  private static let ruNumber = #"(?:(?:сто|двести|триста|четыреста|пятьсот|шестьсот|семьсот|восемьсот|девятьсот)(?: \#(ruSmall))?|\#(ruSmall))"#
  private static let amountPattern = #"\d+[.,]\d+|(?:\#(countPattern))(?: komma (?:\#(countPattern)))?|anderthalb|eineinhalb|zweieinhalb|dreieinhalb|viereinhalb|fünfeinhalb|полтора|полторы|(?:ноль|\#(ruNumber)|\d+)(?: с половиной| запятая (?:\#(ruSmall)|\d+))?"#
  private static let unitPattern = #"(?:brut|futter|honig|leer|drohnen)?waben?|rähmchen|zargen?|weiselzellen?|schwarmzellen?|milben?|mittelwand|mittelwände|honigraum|honigräume|uhr|stunden?|minuten?|prozent|grad(?: celsius| fahrenheit)?|рам(?:ка|ки|ку|ок)|маточн(?:ая ячейка|ые ячейки|ых ячеек)|сот(?:а|ы|ов)?|маточни(?:к|ка|ков)|клещ(?:а|ей)?|корпус(?:а|ов)?|час(?:а|ов)?|минут(?:а|ы|у)?|процент(?:а|ов)?|градус(?:а|ов)?(?: цельсия| по цельсию| по фаренгейту)?|milliliter|ml|kilogramme?|kilo|kg|gramm|litern?|(?:килограмм|грамм|миллилитр|литр)(?:а|ов)?|кило|кг|мл|г|л"#
  private static let quantity = regex(#"(?<![\p{L}\d])(\#(amountPattern))\s*(\#(unitPattern))(?!\p{L})"#)
  private static let correction = regex(#"(?<![\p{L}\d.,])(?<!komma )(?<!запятая )(?:\#(amountPattern))(?: *(?:\#(unitPattern)))?,? (?:nein|ich meine|besser gesagt|нет|точнее|вернее|то есть),? (?=(?:\#(amountPattern)) *(?:\#(unitPattern))(?!\p{L}))"#)
  private static let restarts = counts.enumerated().map { number, words in
    let count = "(?:" + String(number) + "|" + words.joined(separator: "|") + ")"
    return count + "(?:,? +" + count + ")+"
  }.joined(separator: "|")
  private static let repeatedCount = regex(#"(?<![\p{L}\d.,])(?<!komma )(?<!запятая )(?:\#(restarts))(?= *(?:\#(unitPattern))(?!\p{L}))"#)

  private static let russianValues: [String: Int] = {
    var values: [String: Int] = [:]
    for (n, group) in counts.enumerated() {
      for word in group { values[String(word)] = n }
    }
    for (i, word) in "двадцать тридцать сорок пятьдесят шестьдесят семьдесят восемьдесят девяносто".split(separator: " ").enumerated() { values[String(word)] = (i + 2) * 10 }
    for (i, word) in "сто двести триста четыреста пятьсот шестьсот семьсот восемьсот девятьсот".split(separator: " ").enumerated() { values[String(word)] = (i + 1) * 100 }
    return values
  }()

  private static func spokenNumber(_ amount: String) -> String {
    let lower = amount.lowercased()
    if lower == "полтора" || lower == "полторы" { return "1,5" }
    if lower.hasSuffix(" с половиной") { return spokenNumber(String(lower.dropLast(" с половиной".count))) + ",5" }
    if lower.contains(" запятая ") { return lower.components(separatedBy: " запятая ").map(spokenNumber).joined(separator: ",") }
    let tokens = lower.components(separatedBy: " ")
    let values = tokens.compactMap { russianValues[$0] }
    if values.count == tokens.count { return String(values.reduce(0, +)) }
    if lower == "anderthalb" { return "1,5" }
    if lower.hasSuffix("einhalb") {
      let whole = String(lower.dropLast(7))
      return spokenNumber(whole.isEmpty ? "ein" : whole) + ",5"
    }
    return lower.components(separatedBy: " komma ").map { word in
      russianValues[word].map(String.init) ?? word
    }.joined(separator: ",")
  }

  private static let nextWeek = regex(#"(?<!\p{L})(nächste woche|на следующей неделе)(?!\p{L}|\s*\(\d)"#)

  private static func unitSymbol(_ unit: String) -> String {
    let lower = unit.lowercased()
    if lower.contains("celsius") || lower.contains("цельси") { return "°C" }
    if lower.contains("fahrenheit") || lower.contains("фаренгейту") { return "°F" }
    if lower.hasPrefix("grad") || lower.hasPrefix("градус") { return "°" }
    if lower.hasPrefix("prozent") || lower.hasPrefix("процент") { return "%" }
    if lower.hasPrefix("кило") { return "кг" }
    if lower.hasPrefix("грамм") { return "г" }
    if lower.hasPrefix("литр") { return "л" }
    if lower.hasPrefix("миллилитр") { return "мл" }
    if lower.hasPrefix("kilo") { return "kg" }
    if lower.hasPrefix("liter") { return "l" }
    if lower == "gramm" { return "g" }
    if lower == "milliliter" { return "ml" }
    return unit
  }

  private static let relativeDateHints = [
    "morgen", "gestern", "woche", "tag", "monat",
    "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag", "sonntag",
    "завтра", "вчера", "недел", "назад", "через", "следующ", "прошл",
  ]

  private static func hasRelativeDateHint(_ text: String) -> Bool {
    guard text.count >= 3 else { return false }
    let lower = text.lowercased()
    for hint in relativeDateHints where lower.contains(hint) { return true }
    return false
  }

  private static let compactDonePrefix = regex(#"^(?:(?:heute|сегодня) (?!ist |sind |war |waren |hat |haben |liegt |sitzt |morgen |abend |früh |mittag |утром |вечером )|(?:(?:ich|wir) hab(?:e|en)?|hab(?:e|en)? (?:ich|wir)|hab(?:e|en)?(?= heute )|я) ){1,3}"#)
  private static let compactNextPrefix = regex(#"^(?:(?:dann|bitte|nächste woche(?!\s*\(\d)|nächstes mal|beim nächsten (?:mal|besuch)|bei der nächsten durchsicht|в следующий раз|при следующем осмотре|на следующей неделе(?!\s*\(\d)|(?:ich|wir) (?:möcht(?:en?)?|will|wollen|muss|müssen|werden?)|(?:möcht(?:en?)?|will|wollen|muss|müssen|werden?) (?:ich|wir)|(?:möcht(?:en?)?|will|wollen|muss|müssen|werden?)(?= (?:nächste woche|nächstes mal|beim nächsten mal|morgen|übermorgen|in (?:\d+|\p{L}+) (?:tag|woche|monat)))|(?:я )?(?:хочу|планирую)|(?:мне |нам )?(?:надо|нужно|необходимо)(?: будет)?)[,:]? ){1,5}"#)
  private static let compactRuPlanRe = regex(#"(?<!\p{L})(завтра|послезавтра|через (?:[а-яё0-9]+ ){0,3}(?:день|дня|дней|сутки|неделю|недели|недель|месяц|месяца|месяцев)|в следующ(?:ий|ую|ее) [а-яё]+)(?:,)? (?:(?:я )?(?:хочу|планирую)|(?:мне |нам )?(?:надо|нужно|необходимо)(?: будет)?) "#)
  private static let compactRuPastRe = regex(#"(?<!\p{L})(вчера|позавчера|назад|в прошл(?:ый|ую|ое) [а-яё]+) я "#)
  private static let compactDePastRe = regex(#"((?:vor (?:\d+|\p{L}+) (?:tag(?:en)?|wochen?|monat(?:en)?)|(?:vorgestern|gestern)(?: abend| morgen| früh| mittag)?)) hab(?:e|en)? (?:ich|wir) "#)
  private static let compactDeFutureRe = regex(#"(?:^|(?<= und ))(am (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|(?:morgen|übermorgen)(?: früh| abend| mittag)?|in (?:\d+|\p{L}+) (?:tag(?:en)?|wochen?|monat(?:en)?)|nächsten (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)) (?:(?:möcht(?:en?)?|will|wollen|muss|müssen|werden?) (?:ich|wir) |bitte )"#)
  private static let compactDeGiveRe = regex(#"^(?:gebe? ich|ich gebe?|geben wir|wir geben) (.+?)(?:\.)?$"#)
  private static let compactDeCutRe = regex(#"^wird (?:der |die |das )?(.+?) (?:raus|heraus|aus)geschnitten\.?$"#)
  private static let compactDeAndModalRe = regex(#" und (?:dann )?(?:(?:ich|wir) (?:möcht(?:en?)?|will|wollen|muss|müssen|werden?)|(?:möcht(?:en?)?|will|wollen|muss|müssen|werden?) (?:ich|wir)) "#)
  private static let compactDeBeesNextRe = regex(#"^(?:denen|ihnen|den bienen|meinen bienen) (?:nächste woche|nächstes mal) (?=.+ geben)"#)
  private static let compactDeBeesRe = regex(#"(?<!\p{L})(?:meinen bienen|den bienen|denen|ihnen) (?=[^.!?]*(?<!\p{L})(?:gegeben|geben)(?!\p{L}))"#)

  private static func replace(_ text: String, _ re: NSRegularExpression, with template: String) -> String {
    re.stringByReplacingMatches(in: text, range: text.fullRange, withTemplate: template)
  }

  private static func compact(_ text: String, _ field: EntryField) -> String {
    if text.contains(". ") {
      return text.components(separatedBy: ". ").map { compact($0, field) }.joined(separator: ". ")
    }
    var note = replace(text, field == .done ? compactDonePrefix : compactNextPrefix, with: "")
    let hasCyr = note.unicodeScalars.contains { $0.value >= 0x0400 && $0.value <= 0x04FF }
    // Russian rules need Cyrillic to match. German rules always run: a German note may contain one Russian word.
    if hasCyr {
      note = replace(note, compactRuPlanRe, with: "$1 ")
      note = replace(note, compactRuPastRe, with: "$1 ")
    }
    note = replace(note, compactDePastRe, with: "$1 ")
    note = replace(note, compactDeFutureRe, with: "$1 ")
    note = replace(note, compactDeGiveRe, with: "$1 geben")
    note = replace(note, compactDeCutRe, with: "$1 ausschneiden")
    note = replace(note, compactDeAndModalRe, with: " und ")
    note = replace(note, compactDeBeesNextRe, with: "")
    if note.localizedCaseInsensitiveContains("geben") {
      note = replace(note, compactDeBeesRe, with: "")
    }
    note = measured(note)
    guard !note.isEmpty else { return text }
    if note == text {
      return hasRelativeDateHint(note) && relativeDate.first(in: note)?.range.location == 0
        ? text.prefix(1).uppercased() + text.dropFirst() : text
    }
    if let week = nextWeek.first(in: text), !nextWeek.test(note) {
      note = (text as NSString).substring(with: week.range) + " " + note
    }
    if note.hasSuffix(".") { note.removeLast() }
    return note.prefix(1).uppercased() + note.dropFirst()
  }

  private static let summarizeFiller = regex(#"[, ]+ähm?[, ]+"#)
  private static let summarizeSpaces = regex(#" +"#)
  private static let summarizeGreeting = regex(#"^(?:(?:ja also|hallo|hi|ähm?|also|okay|привет|здравствуйте|добрый день|ну)[,!.\s]+|(?:so|так)[,!.]\s*)+"#)
  private static let summarizeClosing = regex(#"(?:[\s,]+(?:so|okay|das war(?:s|[’']s)|всё|все понятно)[.!]*)+$"#)

  static func summarize(_ text: String, selected: EntryField, today: Date = Date()) -> (done: String, next: String) {
    var clean = text.trimmingCharacters(in: .whitespacesAndNewlines)
    clean = replace(clean, summarizeFiller, with: " ")
    clean = replace(clean, correction, with: "")
    clean = replace(clean, summarizeSpaces, with: " ")
    clean = replace(clean, summarizeGreeting, with: "")
    clean = replace(clean, summarizeClosing, with: "")
    let repeatMatches = repeatedCount.matches(in: clean, range: clean.fullRange)
    if !repeatMatches.isEmpty {
      let mutable = NSMutableString(string: clean)
      for match in repeatMatches.reversed() {
        let value = mutable.substring(with: match.range)
        if let last = value.split(separator: " ").last {
          mutable.replaceCharacters(in: match.range, with: String(last))
        }
      }
      clean = mutable as String
    }
    let parts = split(clean.isEmpty ? text : clean, selected: selected)
    return (dated(compact(parts.done, .done), today), dated(compact(parts.next, .next), today))
  }

  static func isMeasurement(_ text: String) -> Bool {
    quantity.first(in: text)?.range == text.fullRange
  }

  static func measured(_ text: String) -> String {
    let matches = quantity.matches(in: text, range: text.fullRange)
    guard !matches.isEmpty else { return text }
    let mutable = NSMutableString(string: text)
    for match in matches.reversed() {
      let amount = mutable.substring(with: match.range(at: 1))
      let unit = mutable.substring(with: match.range(at: 2))
      let number = spokenNumber(amount)
      let symbol = unitSymbol(unit)
      mutable.replaceCharacters(in: match.range, with: number + " " + symbol)
    }
    return mutable as String
  }

  static func dated(_ value: String, _ today: Date) -> String {
    guard hasRelativeDateHint(value) else { return value }
    let matches = relativeDate.matches(in: value, range: value.fullRange)
    guard !matches.isEmpty else { return value }
    let mutable = NSMutableString(string: value)
    for match in matches.reversed() {
      let phrase = mutable.substring(with: match.range)
      mutable.replaceCharacters(in: match.range, with: resolveDate(phrase, today))
    }
    return mutable as String
  }

  private static let gregorian = Calendar(identifier: .gregorian)
  private static let relativePhrase = #"(?<!\p{L})(?:(?<!heute )(?<!gestern )(?<!vorgestern )(?<!am )(?<!jeden )(?<!guten )(?<!frühen )morgen|завтра|übermorgen|послезавтра|gestern|вчера|vorgestern|позавчера|(?:nächsten|kommenden|letzten|(?:nächste|kommende|letzte) woche(?: am)?) (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|(?:nächste|kommende|letzte) woche|\#(ruFuture)|\#(ruPast)|на (?:следующей|прошлой) неделе во? \#(ruDay)|на следующей неделе|на прошлой неделе|\#(ruInterval) назад|(?:in|vor) (?:[0-9]{1,3}|[\p{L}]+) (?:tag(?:en)?|wochen?|monat(?:en)?)|через \#(ruInterval))"#
  private static let relativeDate = regex(relativePhrase + #"(?!\p{L}|\s*\(\d)"#)
  private static let reminder = regex(relativePhrase + #" \((\d{2}\.\d{2}\.\d{4})(?:–(\d{2}\.\d{2}\.\d{4}))?\)"#)

  static func visitReminder(_ text: String, anchor: Date, today: Date = .now, ru: Bool) -> String {
    guard hasRelativeDateHint(text) else { return text }
    let source = dated(text, anchor)
    let calendar = gregorian
    if calendar.isDate(anchor, inSameDayAs: today) { return source }
    let hits = reminder.matches(in: source, range: source.fullRange)
    guard !hits.isEmpty else { return source }
    let mutable = NSMutableString(string: source)
    for hit in hits.reversed() {
      let start = mutable.substring(with: hit.range(at: 1))
      var label = start
      if hit.range(at: 2).location != NSNotFound {
        label += "–" + mutable.substring(with: hit.range(at: 2))
      } else {
        for offset in 0...1 {
          let day = calendar.dateComponents([.day, .month, .year], from: calendar.date(byAdding: .day, value: offset, to: today)!)
          if start == String(format: "%02d.%02d.%04d", day.day!, day.month!, day.year!) {
            let when = offset == 0 ? (ru ? "Сегодня" : "Heute") : (ru ? "Завтра" : "Morgen")
            label = when + " (" + start + ")"
          }
        }
      }
      mutable.replaceCharacters(in: hit.range, with: label)
    }
    return mutable as String
  }

  private static let weekdays = "montag dienstag mittwoch donnerstag freitag samstag sonntag понедельник вторник среду четверг пятницу субботу воскресенье".components(separatedBy: " ")

  private static func resolveDate(_ phrase: String, _ today: Date) -> String {
    let calendar = gregorian
    let lower = phrase.lowercased()
    let ago = lower.hasSuffix(" назад")
    var words = lower.components(separatedBy: " ")
    if ago { words.removeLast(); words.insert("vor", at: 0) }
    let unit = words.last!
    let previous = ago || lower.hasPrefix("в прошл") || lower.hasPrefix("letzt") || lower.hasPrefix("на прошлой") || lower.hasPrefix("vor ")
    let monday = (previous ? -7 : 7) - (calendar.component(.weekday, from: today) + 5) % 7
    func date(_ offset: Int, _ component: Calendar.Component = .day) -> String {
      let target = calendar.date(byAdding: component, value: offset, to: today)!
      let day = calendar.dateComponents([.day, .month, .year], from: target)
      return String(format: "%02d.%02d.%04d", day.day!, day.month!, day.year!)
    }
    func result(_ date: String) -> String { phrase + " (" + date + ")" }
    if let weekday = weekdays.firstIndex(of: unit) { return result(date(monday + weekday % 7)) }
    if ["nächste", "kommende", "letzte", "на"].contains(words[0]) {
      return result(date(monday) + "–" + date(monday + 6))
    }
    if words.count == 1 {
      switch lower {
      case "übermorgen", "послезавтра": return result(date(2))
      case "vorgestern", "позавчера": return result(date(-2))
      case "gestern", "вчера": return result(date(-1))
      default: return result(date(1))
      }
    }
    guard let count = words.count == 2 ? 1 : Int(spokenNumber(words.dropFirst().dropLast().joined(separator: " "))), count > 0 else { return phrase }
    let amount = previous ? -count : count
    if unit.hasPrefix("monat") || unit.hasPrefix("месяц") { return result(date(amount, .month)) }
    return result(date(amount * (unit.hasPrefix("woche") || unit.hasPrefix("недел") ? 7 : 1)))
  }

  static func split(_ text: String, selected: EntryField) -> (done: String, next: String) {
    var parts: [Part] = []
    let ns = text as NSString
    var start = 0
    var separator = ""
    for match in boundary.matches(in: text, range: text.fullRange) {
      let phrase = ns.substring(
        with: NSRange(location: start, length: match.range.location - start))
      addPhrase(phrase.trimmed, after: separator, to: &parts)
      separator = ns.substring(with: match.range)
      start = NSMaxRange(match.range)
    }
    addPhrase(ns.substring(from: start).trimmed, after: separator, to: &parts)
    for i in parts.indices.dropFirst() where parts[i].separator.contains(",") {
      if reported.test(parts[i].text) { parts[i].field = parts[i - 1].field }
      if conditional.test(parts[i - 1].text) { parts[i - 1].field = parts[i].field }
    }
    // A shared verb can finish a list, e.g. "Brut und Futter prüfen".
    for i in parts.indices.dropLast().reversed() where parts[i].field == nil {
      if ["und", "и"].contains(parts[i + 1].separator.trimmed.lowercased()),
        let end = parts[i].text.last, !".!?".contains(end)
      {
        parts[i].field = parts[i + 1].field
      }
    }
    var doneText = ""
    var nextText = ""
    var previous: EntryField?
    for part in parts {
      let field = part.field ?? previous ?? selected
      if field == .done {
        let join = field == previous ? part.separator : doneText.isEmpty ? "" : " "
        doneText += join + part.text
      } else {
        let join = field == previous ? part.separator : nextText.isEmpty ? "" : " "
        nextText += join + part.text
      }
      previous = field
    }
    return (doneText, nextText)
  }
}

extension String {
  fileprivate var fullRange: NSRange { NSRange(location: 0, length: utf16.count) }
}
extension NSRegularExpression {
  fileprivate func first(in string: String) -> NSTextCheckingResult? {
    firstMatch(in: string, range: string.fullRange)
  }
  fileprivate func test(_ string: String) -> Bool { first(in: string) != nil }
}

extension Draft {
  mutating func appendTranscript(_ transcript: String, selected: EntryField) {
    dictated = true
    let parts = DictationSplit.summarize(transcript, selected: selected)
    if original != nil || (next.isEmpty && (!parts.next.isEmpty || parts.done != transcript)) {
      original = [original ?? done, transcript].filter { !$0.isEmpty }.joined(separator: " ")
    }
    if !parts.done.isEmpty {
      done = [done, parts.done].filter { !$0.isEmpty }.joined(separator: " ")
    }
    if !parts.next.isEmpty {
      next = [next, parts.next].filter { !$0.isEmpty }.joined(separator: " ")
    }
  }
}
