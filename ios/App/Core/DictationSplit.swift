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

  private static let later = words(
    #"morgen|übermorgen|später|demnächst|kommenden (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|in einem monat|in einem tag|kommende woche|nächstes mal|nächste[nr]? (?:woche|monat|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)"#,
    #"beim nächsten (?:mal|besuch|termin|durchgang)|bei der nächsten (?:durchsicht|kontrolle)"#,
    #"in (?:\d+|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|dreizehn|vierzehn|fünfzehn|sechzehn|siebzehn|achtzehn|neunzehn|zwanzig|einundzwanzig|eine?[rm]?|ein paar) (?:tag(?:en)?|wochen?|monat(?:en)?)"#,
    #"завтра|послезавтра|позже|в следующий раз|при следующем осмотре|на следующей неделе|в следующем месяце"#,
    #"через (?:\d+|один|одну|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять|пару|несколько) (?:день|дня|дней|неделю|недели|недель|месяц|месяца|месяцев)|через (?:сутки|неделю|месяц|день)"#
  )
  private static let now = words(
    #"heute|gerade|soeben|gestern|vorgestern|letzte woche|vor (?:\d+|\p{L}+) (?:tag(?:en)?|wochen?|monat(?:en)?)|diesmal|сегодня|вчера|позавчера|только что|сейчас"#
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
    #"(?:проверил|сделал|осмотрел|дал|подкормил|покормил|кормил|увидел|видел|поставил|снял|добавил|заменил|обработал|откачал|успел|смог|хотел|подготовил|нашёл|нашел|забыл|был|смотрел|взвесил)[аио]?"#
  )
  private static let action = words(
    #"(?:über|nach)?prüfen|kontrollieren|nachsehen|nachschauen|schauen|achten|(?:nach|ein|zu)?füttern|behandeln|aufsetzen|entfernen|geben|wechseln|mitbringen|mitnehmen|schleudern|wiegen|zählen|zeichnen|markieren|abnehmen|ausschneiden|einhängen|ersetzen|erweitern|einlegen|reinigen|nachlegen|austauschen|durchsehen|einengen|auflegen|holen|bestellen|kaufen|machen|einsetzen|umsetzen|bilden"#,
    #"проверить|осмотреть|посмотреть|подкормить|кормить|обработать|поставить|снять|дать|принести|взять|добавить|взвесить|заменить|купить|откачать|сделать|заглянуть|убрать|расширить|открыть|закрыть|вынуть|привезти"#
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
    #"(?:ich|wir) (?:muss|müssen|will|wollen|werde|möcht(?:en?)?|sollten)|надо|нужно|я буду|я хочу"#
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

  private static let counts = "null|ein eins eine einen einem einer один одну|zwei два две|drei три|vier четыре|fünf пять|sechs шесть|sieben семь|acht восемь|neun девять|zehn десять|elf|zwölf|dreizehn|vierzehn|fünfzehn|sechzehn|siebzehn|achtzehn|neunzehn|zwanzig|einundzwanzig".split(separator: "|").map { $0.split(separator: " ") }
  private static let countPattern = #"\d+|null|ein(?:s|e|en)?|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf"#
  private static let amountPattern = #"\d+[.,]\d+|(?:\#(countPattern))(?: komma (?:\#(countPattern)))?|anderthalb|eineinhalb|zweieinhalb|dreieinhalb|viereinhalb|fünfeinhalb|один|два|три|четыре|пять|шесть|семь|восемь|девять|десять"#
  private static let unitPattern = #"milliliter|ml|kilogramme?|kilo|kg|gramm|litern?|килограмм(?:а|ов)?|литр(?:а|ов)?|кг"#
  private static let quantity = regex(#"(?<![\p{L}\d])(\#(amountPattern))\s*(\#(unitPattern))(?!\p{L})"#)
  private static let correction = regex(#"(?<![\p{L}\d.,])(?<!komma )(?:\#(amountPattern))(?: *(?:\#(unitPattern)))?,? (?:nein|ich meine|besser gesagt),? (?=(?:\#(amountPattern)) *(?:\#(unitPattern))(?!\p{L}))"#)
  private static let restarts = counts.enumerated().map { number, words in
    let count = "(?:" + String(number) + "|" + words.joined(separator: "|") + ")"
    return count + "(?:,? +" + count + ")+"
  }.joined(separator: "|")
  private static let repeatedCount = regex(#"(?<![\p{L}\d.,])(?<!komma )(?:\#(restarts))(?= *(?:\#(unitPattern))(?!\p{L}))"#)

  private static func spokenNumber(_ amount: String) -> String {
    let lower = amount.lowercased()
    if lower == "anderthalb" { return "1,5" }
    if lower.hasSuffix("einhalb") {
      let whole = String(lower.dropLast(7))
      return spokenNumber(whole.isEmpty ? "ein" : whole) + ",5"
    }
    return lower.components(separatedBy: " komma ").map { word in
      counts.firstIndex { $0.contains(Substring(word)) }.map(String.init) ?? word
    }.joined(separator: ",")
  }

  private static let nextWeek = regex(#"(?<!\p{L})(nächste woche|на следующей неделе)(?!\p{L}|\s*\(\d)"#)

  private static func compact(_ text: String, _ field: EntryField) -> String {
    if text.contains(". ") {
      return text.components(separatedBy: ". ").map { compact($0, field) }.joined(separator: ". ")
    }
    let prefix = field == .done
      ? #"^(?:(?:heute|сегодня) (?!ist |sind |war |waren |hat |haben |liegt |sitzt |morgen |abend |früh |mittag |утром |вечером )|(?:(?:ich|wir) hab(?:e|en)?|hab(?:e|en)? (?:ich|wir)|hab(?:e|en)?(?= heute )|я) ){1,3}"#
      : #"^(?:(?:dann|bitte|nächste woche(?!\s*\(\d)|nächstes mal|beim nächsten (?:mal|besuch)|bei der nächsten durchsicht|в следующий раз|при следующем осмотре|на следующей неделе(?!\s*\(\d)|(?:ich|wir) (?:möcht(?:en?)?|will|wollen|muss|müssen|werden?)|(?:möcht(?:en?)?|will|wollen|muss|müssen|werden?) (?:ich|wir)|(?:möcht(?:en?)?|will|wollen|muss|müssen|werden?)(?= (?:nächste woche|nächstes mal|beim nächsten mal|morgen|übermorgen|in (?:\d+|\p{L}+) (?:tag|woche|monat)))|(?:я )?(?:хочу|планирую)|надо|нужно)[,:]? ){1,5}"#
    var note = text.replacingOccurrences(of: prefix, with: "", options: [.regularExpression, .caseInsensitive])
      .replacingOccurrences(of: #"((?:vor (?:\d+|\p{L}+) (?:tag(?:en)?|wochen?|monat(?:en)?)|(?:vorgestern|gestern)(?: abend| morgen| früh| mittag)?)) hab(?:e|en)? (?:ich|wir) "#, with: "$1 ", options: [.regularExpression, .caseInsensitive])
      .replacingOccurrences(of: #"(?:^|(?<= und ))(am (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|(?:morgen|übermorgen)(?: früh| abend| mittag)?|in (?:\d+|\p{L}+) (?:tag(?:en)?|wochen?|monat(?:en)?)|nächsten (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)) (?:(?:möcht(?:en?)?|will|wollen|muss|müssen|werden?) (?:ich|wir) |bitte )"#, with: "$1 ", options: [.regularExpression, .caseInsensitive])
      .replacingOccurrences(of: #"^(?:gebe? ich|ich gebe?|geben wir|wir geben) (.+?)(?:\.)?$"#, with: "$1 geben", options: [.regularExpression, .caseInsensitive])
      .replacingOccurrences(of: #"^wird (?:der |die |das )?(.+?) (?:raus|heraus|aus)geschnitten\.?$"#, with: "$1 ausschneiden", options: [.regularExpression, .caseInsensitive])
      .replacingOccurrences(of: #" und (?:dann )?(?:(?:ich|wir) (?:möcht(?:en?)?|will|wollen|muss|müssen|werden?)|(?:möcht(?:en?)?|will|wollen|muss|müssen|werden?) (?:ich|wir)) "#, with: " und ", options: [.regularExpression, .caseInsensitive])
      .replacingOccurrences(of: #"^(?:denen|ihnen|den bienen|meinen bienen) (?:nächste woche|nächstes mal) (?=.+ geben)"#, with: "", options: [.regularExpression, .caseInsensitive])
      .replacingOccurrences(of: #"(?<!\p{L})(?:meinen bienen|den bienen|denen|ihnen) (?=[^.!?]*(?<!\p{L})(?:gegeben|geben)(?!\p{L}))"#, with: "", options: [.regularExpression, .caseInsensitive])
    let source = note as NSString
    for match in quantity.matches(in: note, range: note.fullRange).reversed() {
      let amount = source.substring(with: match.range(at: 1))
      let unit = source.substring(with: match.range(at: 2)).lowercased()
      let number = spokenNumber(amount)
      let symbol = unit.hasPrefix("лит") ? "л" : unit.hasPrefix("к") ? "кг"
        : unit.hasPrefix("m") ? "ml" : unit.hasPrefix("l") ? "l" : unit.hasPrefix("g") ? "g" : "kg"
      note = (note as NSString).replacingCharacters(in: match.range, with: number + " " + symbol)
    }
    guard !note.isEmpty else { return text }
    if note == text {
      return relativeDate.first(in: note)?.range.location == 0 ? text.prefix(1).uppercased() + text.dropFirst() : text
    }
    if let week = nextWeek.first(in: text), !nextWeek.test(note) {
      note = (text as NSString).substring(with: week.range) + " " + note
    }
    if note.hasSuffix(".") { note.removeLast() }
    return note.prefix(1).uppercased() + note.dropFirst()
  }

  static func summarize(_ text: String, selected: EntryField, today: Date = Date()) -> (done: String, next: String) {
    var clean = text.trimmingCharacters(in: .whitespacesAndNewlines)
      .replacingOccurrences(of: #"[, ]+ähm?[, ]+"#, with: " ", options: [.regularExpression, .caseInsensitive])
      .replacingOccurrences(of: correction.pattern, with: "", options: [.regularExpression, .caseInsensitive])
      .replacingOccurrences(of: #" +"#, with: " ", options: [.regularExpression, .caseInsensitive])
      .replacingOccurrences(of: #"^(?:(?:ja also|hallo|hi|ähm?|also|okay|привет|ну)[,!.\s]+|(?:so|так)[,!.]\s*)+"#, with: "", options: [.regularExpression, .caseInsensitive])
      .replacingOccurrences(of: #"(?:[\s,]+(?:so|okay|das war(?:s|[’']s)|всё|все понятно)[.!]*)+$"#, with: "", options: [.regularExpression, .caseInsensitive])
    for match in repeatedCount.matches(in: clean, range: clean.fullRange).reversed() {
      let value = (clean as NSString).substring(with: match.range)
      if let last = value.split(separator: " ").last {
        clean = (clean as NSString).replacingCharacters(in: match.range, with: String(last))
      }
    }
    let parts = split(clean.isEmpty ? text : clean, selected: selected)
    func dated(_ value: String) -> String {
      var result = value
      for match in relativeDate.matches(in: value, range: value.fullRange).reversed() {
        let phrase = (value as NSString).substring(with: match.range)
        result = (result as NSString).replacingCharacters(in: match.range, with: resolveDate(phrase, today))
      }
      return result
    }
    return (dated(compact(parts.done, .done)), dated(compact(parts.next, .next)))
  }

  private static let relativeDate = regex(#"(?<!\p{L})(?:(?<!heute )(?<!gestern )(?<!vorgestern )(?<!am )(?<!jeden )(?<!guten )(?<!frühen )morgen|завтра|übermorgen|послезавтра|gestern|вчера|vorgestern|позавчера|(?:nächsten|kommenden|letzten|(?:nächste|kommende|letzte) woche(?: am)?) (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|(?:nächste|kommende|letzte) woche|на следующей неделе|на прошлой неделе|(?:in|vor) (?:[0-9]{1,3}|[\p{L}]+) (?:tag(?:en)?|wochen?|monat(?:en)?)|через (?:[0-9]{1,3} |[\p{L}]+ )?(?:день|дня|дней|сутки|неделю|недели|недель|месяц|месяца|месяцев))(?!\p{L}|\s*\(\d)"#)
  private static let weekdays = "montag dienstag mittwoch donnerstag freitag samstag sonntag".components(separatedBy: " ")

  private static func resolveDate(_ phrase: String, _ today: Date) -> String {
    let calendar = Calendar(identifier: .gregorian)
    let lower = phrase.lowercased()
    let words = lower.components(separatedBy: " ")
    let unit = words.last!
    let previous = lower.hasPrefix("letzt") || lower.hasPrefix("на прошлой") || lower.hasPrefix("vor ")
    let monday = (previous ? -7 : 7) - (calendar.component(.weekday, from: today) + 5) % 7
    func date(_ offset: Int, _ component: Calendar.Component = .day) -> String {
      let target = calendar.date(byAdding: component, value: offset, to: today)!
      let day = calendar.dateComponents([.day, .month, .year], from: target)
      return String(format: "%02d.%02d.%04d", day.day!, day.month!, day.year!)
    }
    func result(_ date: String) -> String { phrase + " (" + date + ")" }
    if let weekday = weekdays.firstIndex(of: unit) { return result(date(monday + weekday)) }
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
    guard let count = words.count == 2 ? 1 : Int(spokenNumber(words[1])), count > 0 else { return phrase }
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
    var result: [EntryField: String] = [:]
    var previous: EntryField?
    for part in parts {
      let field = part.field ?? previous ?? selected
      let join = field == previous ? part.separator : result[field] == nil ? "" : " "
      result[field, default: ""] += join + part.text
      previous = field
    }
    return (result[.done] ?? "", result[.next] ?? "")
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
