import Foundation

private enum DateCaches {
  static let deLocale = Locale(identifier: "de_DE")
  static let ruLocale = Locale(identifier: "ru_RU")
  static let deDayStyle = Date.FormatStyle().day().month(.wide).locale(deLocale)
  static let ruDayStyle = Date.FormatStyle().day().month(.wide).locale(ruLocale)
  static let deFullStyle = Date.FormatStyle().day().month(.wide).year().locale(deLocale)
  static let ruFullStyle = Date.FormatStyle().day().month(.wide).year().locale(ruLocale)
  static let deClockStyle = Date.FormatStyle.dateTime.hour().minute().locale(deLocale)
  static let ruClockStyle = Date.FormatStyle.dateTime.hour().minute().locale(ruLocale)
  struct MonthTemplate: Sendable {
    let beforeDay: String
    let betweenDayAndYear: String
    let afterYear: String
    func format(day: Int, year: Int) -> String {
      "\(beforeDay)\(day)\(betweenDayAndYear)\(year)\(afterYear)"
    }
  }
  private static func buildTemplates(_ style: Date.FormatStyle) -> [MonthTemplate] {
    var cal = Calendar(identifier: .gregorian)
    cal.timeZone = TimeZone(secondsFromGMT: 0)!
    // Format in the same zone the sample was built in, or UTC+12 devices see day 3 and lose every month.
    var style = style
    style.timeZone = cal.timeZone
    return (1...12).map { month in
      let sample = cal.date(from: DateComponents(year: 2000, month: month, day: 2, hour: 12))!
      let formatted = sample.formatted(style).lowercased()
      guard let dayRange = formatted.range(of: "2"),
        let yearRange = formatted.range(of: "2000", range: dayRange.upperBound..<formatted.endIndex)
      else {
        return MonthTemplate(beforeDay: "", betweenDayAndYear: " ", afterYear: "")
      }
      return MonthTemplate(
        beforeDay: String(formatted[..<dayRange.lowerBound]),
        betweenDayAndYear: String(formatted[dayRange.upperBound..<yearRange.lowerBound]),
        afterYear: String(formatted[yearRange.upperBound...])
      )
    }
  }
  static let deFullTemplates: [MonthTemplate] = buildTemplates(deFullStyle)
  static let ruFullTemplates: [MonthTemplate] = buildTemplates(ruFullStyle)
  @MainActor static let deRelative: RelativeDateTimeFormatter = {
    let f = RelativeDateTimeFormatter()
    f.locale = deLocale
    return f
  }()
  @MainActor static let ruRelative: RelativeDateTimeFormatter = {
    let f = RelativeDateTimeFormatter()
    f.locale = ruLocale
    return f
  }()
}

struct Words: Equatable, Sendable {
  let ru: Bool
  var locale: Locale { ru ? DateCaches.ruLocale : DateCaches.deLocale }
  func callAsFunction(_ german: String, _ russian: String) -> String { ru ? russian : german }
  func hive(_ name: String) -> String {
    name.first?.isLetter == true ? name : self("Volk ", "Улей ") + name
  }

  func date(_ date: Date, today: Date = .now, time: Bool = false) -> String {
    let calendar = Calendar.current
    let todayEntry = calendar.isDate(date, inSameDayAs: today)
    let base: String
    if todayEntry {
      base = self("Heute", "Сегодня")
    } else if calendar.isDate(date, equalTo: today, toGranularity: .year) {
      base = date.formatted(ru ? DateCaches.ruDayStyle : DateCaches.deDayStyle)
    } else {
      base = date.formatted(ru ? DateCaches.ruFullStyle : DateCaches.deFullStyle)
    }
    return (todayEntry || time)
      ? base + ", " + date.formatted(ru ? DateCaches.ruClockStyle : DateCaches.deClockStyle) : base
  }

  @MainActor
  func activity(_ note: Note?, today: Date = .now) -> String {
    guard let note else { return self("Noch kein Eintrag", "Пока нет записей") }
    let calendar = Calendar.current
    let start = calendar.startOfDay(for: note.date)
    let end = calendar.startOfDay(for: today)
    let days = calendar.dateComponents([.day], from: start, to: end).day ?? 0
    if days <= 0 { return self("Heute", "Сегодня") }
    if days == 1 { return self("Gestern", "Вчера") }
    let months = calendar.dateComponents([.month], from: start, to: end).month ?? 0
    var delta = DateComponents()
    if days < 14 {
      delta.day = -days
    } else if months < 2 {
      delta.weekOfMonth = -(days / 7)
    } else if months < 12 {
      delta.month = -months
    } else {
      delta.year = -(months / 12)
    }
    return (ru ? DateCaches.ruRelative : DateCaches.deRelative).localizedString(from: delta)
  }
}

/// Parse the query once, then match the current text and calendar dates, never old edits.
struct JournalSearch {
  private let text: String
  private let foldedText: String
  private let words: [String]
  private let measure: String?
  private let needsYoFold: Bool
  private let needsDatedInDetails: Bool
  private let exactRegex: NSRegularExpression?
  private let reference: String?
  private let isToday: Bool
  private static func normalized(_ value: String) -> String {
    DictationSplit.measured(value.contains("ё") ? value.replacingOccurrences(of: "ё", with: "е") : value)
  }
  private let dateParts: [Int]?
  private let namedDate: String?
  private let isNumericQuery: Bool
  private let today: Date
  private let calendar: Calendar

  init(_ query: String, today: Date = .now) {
    self.today = today
    self.calendar = Calendar.current
    let text = query.trimmed.lowercased()
    self.text = text
    let folded = text.contains("ё") ? text.replacingOccurrences(of: "ё", with: "е") : text
    self.foldedText = folded
    isToday = ["heute", "сегодня"].contains(text)
    let resolved = DictationSplit.dated(text, today)
    if isToday {
      let day = Calendar(identifier: .gregorian).dateComponents([.day, .month, .year], from: today)
      reference = String(format: "%02d.%02d.%04d", day.day!, day.month!, day.year!)
    } else {
      reference = resolved.hasPrefix(text + " (") ? String(resolved.dropFirst(text.count + 2).dropLast()) : nil
    }
    let normalized = Self.normalized(text)
    if DictationSplit.isMeasurement(text) {
      let pattern = #"(?<![\d.,])"# + NSRegularExpression.escapedPattern(for: normalized) + #"(?![\p{L}\d])"#
      exactRegex = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive])
    } else {
      exactRegex = nil
    }
    let hasDigit = text.contains(where: \.isNumber)
    needsYoFold = text.contains("е") || text.contains("ё")
    needsDatedInDetails = hasDigit
    measure = normalized != folded || hasDigit ? normalized : nil
    let splitWords =
      text.allSatisfy({ $0.isLetter || $0.isWhitespace })
      ? text.split(whereSeparator: \.isWhitespace).map(String.init) : []
    words = splitWords.count > 1 ? splitWords : []
    isNumericQuery = text.allSatisfy({ $0.isNumber || ".,: ".contains($0) })
    if text.wholeMatch(of: /[0-9]{1,2}\.[0-9]{1,2}(?:\.(?:[0-9]{4})?)?/) != nil {
      dateParts = text.split(separator: ".").compactMap { Int($0) }
    } else {
      dateParts = nil
    }
    if let match = text.wholeMatch(of: /([0-9]{1,2})\.?\s+(\p{L}.*)/), let day = Int(match.1) {
      namedDate = "\(day) \(match.2)"
    } else {
      namedDate = nil
    }
  }

  func matches(_ note: Note) -> Bool {
    guard !text.isEmpty else { return true }
    let work = note.work.lowercased()
    let plan = note.plan.lowercased()
    if let exactRegex {
      let norm = Self.normalized(work + "\0" + plan)
      return exactRegex.firstMatch(in: norm, range: NSRange(norm.startIndex..., in: norm)) != nil
    }
    if let reference {
      if DictationSplit.dated(work + "\0" + plan, note.date).contains(reference) { return true }
      if !isToday { return false }
    }
    if work.contains(text) || plan.contains(text) { return true }
    if !words.isEmpty && words.allSatisfy({ work.contains($0) || plan.contains($0) }) {
      return true
    }
    if needsYoFold {
      // Fold both sides: "мёд" must find "мед" and "мед" must find "мёд", like the web search.
      let w = work.contains("ё") ? work.replacingOccurrences(of: "ё", with: "е") : work
      let p = plan.contains("ё") ? plan.replacingOccurrences(of: "ё", with: "е") : plan
      if w.contains(foldedText) || p.contains(foldedText) { return true }
    }
    let date = note.date
    if let measure {
      let combined = work + "\0" + plan
      let expanded = needsDatedInDetails ? DictationSplit.dated(combined, date) : combined
      if Self.normalized(expanded).contains(measure) { return true }
    }
    let cal = calendar
    let parts = cal.dateComponents([.year, .month, .day, .hour, .minute], from: date)
    if let p = dateParts {
      return parts.day == p[0] && parts.month == p[1] && (p.count < 3 || parts.year == p[2])
    }
    if isToday && cal.isDate(date, inSameDayAs: today) { return true }
    if isNumericQuery {
      return String(
        format: "%02d.%02d.%04d, %02d:%02d", parts.day ?? 0, parts.month ?? 0, parts.year ?? 0,
        parts.hour ?? 0, parts.minute ?? 0
      ).contains(text)
    }
    if let day = parts.day, let month = parts.month, let year = parts.year, (1...12).contains(month) {
      let deLabel = DateCaches.deFullTemplates[month - 1].format(day: day, year: year)
      if let namedDate {
        if deLabel.replacingOccurrences(of: ". ", with: " ").hasPrefix(namedDate) { return true }
      } else if deLabel.contains(text) {
        return true
      }
      let ruLabel = DateCaches.ruFullTemplates[month - 1].format(day: day, year: year)
      if let namedDate {
        if ruLabel.replacingOccurrences(of: ". ", with: " ").hasPrefix(namedDate) { return true }
      } else if ruLabel.contains(text) {
        return true
      }
    }
    return false
  }
}
