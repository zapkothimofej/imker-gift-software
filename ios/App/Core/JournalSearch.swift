import Foundation

struct Words: Equatable, Sendable {
  let ru: Bool
  var locale: Locale { Locale(identifier: ru ? "ru_RU" : "de_DE") }
  func callAsFunction(_ german: String, _ russian: String) -> String { ru ? russian : german }
  func hive(_ name: String) -> String {
    name.first?.isLetter == true ? name : self("Volk ", "Улей ") + name
  }

  func date(_ date: Date, today: Date = .now, time: Bool = false) -> String {
    let calendar = Calendar.current
    let todayEntry = calendar.isDate(date, inSameDayAs: today)
    var style = Date.FormatStyle().day().month(.wide).locale(locale)
    if !calendar.isDate(date, equalTo: today, toGranularity: .year) { style = style.year() }
    let base = todayEntry ? self("Heute", "Сегодня") : date.formatted(style)
    return (todayEntry || time)
      ? base + ", " + date.formatted(.dateTime.hour().minute().locale(locale)) : base
  }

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
    let formatter = RelativeDateTimeFormatter()
    formatter.locale = locale
    return formatter.localizedString(from: delta)
  }
}

/// Parse the query once, then match the current text and calendar dates, never old edits.
struct JournalSearch {
  private let text: String
  private let words: [String]
  private let dateParts: [Int]?
  private let namedDate: String?
  private let today: Date

  init(_ query: String, today: Date = .now) {
    self.today = today
    let text = query.trimmed.lowercased()
    self.text = text
    words =
      text.allSatisfy({ $0.isLetter || $0.isWhitespace })
      ? text.split(whereSeparator: \.isWhitespace).map(String.init) : []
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
    if work.contains(text) || plan.contains(text) { return true }
    if !words.isEmpty && words.allSatisfy({ work.contains($0) || plan.contains($0) }) {
      return true
    }
    let date = note.date
    let cal = Calendar.current
    let parts = cal.dateComponents([.year, .month, .day, .hour, .minute], from: date)
    if let p = dateParts {
      return parts.day == p[0] && parts.month == p[1] && (p.count < 3 || parts.year == p[2])
    }
    if cal.isDate(date, inSameDayAs: today) && ["heute", "сегодня"].contains(text) { return true }
    if text.allSatisfy({ $0.isNumber || ".,: ".contains($0) }) {
      return String(
        format: "%02d.%02d.%04d, %02d:%02d", parts.day ?? 0, parts.month ?? 0, parts.year ?? 0,
        parts.hour ?? 0, parts.minute ?? 0
      ).contains(text)
    }
    for ru in [false, true] {
      let style = Date.FormatStyle().day().month(.wide).year().locale(Words(ru: ru).locale)
      let label = date.formatted(style).lowercased()
      if let namedDate {
        if label.replacingOccurrences(of: ". ", with: " ").hasPrefix(namedDate) { return true }
      } else if label.contains(text) {
        return true
      }
    }
    return false
  }
}
