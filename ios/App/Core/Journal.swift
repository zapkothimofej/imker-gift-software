import CryptoKit
import Foundation

struct Site: Codable, Equatable {
  enum CodingKeys: String, CodingKey { case name, address, point }
  struct Point: Codable, Equatable { let lat, lng: Double }
  let name, address: String
  let point: Point?

  func encode(to encoder: Encoder) throws {
    var c = encoder.container(keyedBy: CodingKeys.self)
    try c.encode(name, forKey: .name)
    try c.encode(address, forKey: .address)
    try c.encode(point, forKey: .point)
  }
}

struct Change: Codable, Equatable, Identifiable {
  enum CodingKeys: String, CodingKey { case id, at, sequence, kind, done, next, name, site }
  var id = UUID().uuidString
  var at = Stamp.now
  var sequence: Int
  var kind: String
  var done, next, name: String?
  var site: Site?

  func encode(to encoder: Encoder) throws {
    var c = encoder.container(keyedBy: CodingKeys.self)
    try c.encode(id, forKey: .id)
    try c.encode(at, forKey: .at)
    try c.encode(sequence, forKey: .sequence)
    try c.encode(kind, forKey: .kind)
    try c.encodeIfPresent(done, forKey: .done)
    try c.encodeIfPresent(next, forKey: .next)
    try c.encodeIfPresent(name, forKey: .name)
    if kind == "move" { try c.encode(site, forKey: .site) }
  }
}

struct Hive: Codable, Equatable, Identifiable {
  var id = "hive-" + UUID().uuidString.lowercased()
  var name: String
  var changes: [Change]?
  var title: String { changes?.last { $0.kind == "rename" }?.name ?? name }
  var site: Site? { changes?.last { $0.kind == "move" }?.site }
  var archived: Bool {
    changes?.last { ["archive", "restore"].contains($0.kind) }?.kind == "archive"
  }
  mutating func change(_ kind: String, name: String? = nil, site: Site? = nil) {
    let sequence = changes?.last { ($0.kind == "move") == (kind == "move") }?.sequence ?? 0
    changes = (changes ?? []) + [Change(sequence: sequence + 1, kind: kind, name: name, site: site)]
  }
}

struct Note: Codable, Equatable, Identifiable {
  var id =
    "note-\(Int(Date.now.timeIntervalSince1970 * 1000))-"
    + UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased()
  var hiveId, done, next: String
  var createdAt = Stamp.now
  var changes: [Change]?
  var photoCount: Int?
  var date: Date { Stamp.date(createdAt) ?? .distantPast }
  var deleted: Bool { changes?.last { $0.kind != "edit" }?.kind == "delete" }
  var work: String { changes?.last { $0.kind == "edit" }?.done ?? done }
  var plan: String { changes?.last { $0.kind == "edit" }?.next ?? next }
  mutating func change(_ kind: String, done: String? = nil, next: String? = nil) {
    let sequence = changes?.last?.sequence ?? 0
    changes = (changes ?? []) + [Change(sequence: sequence + 1, kind: kind, done: done, next: next)]
  }
}

struct Journal: Codable, Equatable {
  var hives = [Hive(id: "hive-1", name: "1")]
  var notes: [Note] = []
  var visible: [Hive] {
    let active = hives.filter { !$0.archived }
    return active.isEmpty ? Array(hives.prefix(1)) : active
  }
  var activeIDs: Set<String> { Set(visible.map(\.id)) }

  func hasName(_ name: String, except: String? = nil) -> Bool {
    visible.contains { $0.id != except && $0.title.normalizedName == name.normalizedName }
  }

  func display(_ hive: Hive) -> String {
    hasName(hive.title, except: hive.id) ? hive.title + " · " + hive.id.suffix(5) : hive.title
  }

  func entries(_ hive: Hive? = nil, trash: Bool = false) -> [Note] {
    let ids = hive.map { Set([$0.id]) } ?? activeIDs
    return notes.filter { $0.deleted == trash && ids.contains($0.hiveId) }
  }
}

enum Stamp {
  static let iso = Date.ISO8601FormatStyle.iso8601.year().month().day().time(
    includingFractionalSeconds: true
  ).timeZone(separator: .colon)
  static var now: String { Date.now.ISO8601Format(iso) }
  static func date(_ string: String) -> Date? {
    (try? Date(string, strategy: iso)) ?? (try? Date(string, strategy: .iso8601))
      ?? (try? Date(string, strategy: .iso8601.year().month().day()))
  }
}

extension String {
  var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
  var normalizedName: String {
    lowercased().split(whereSeparator: \.isWhitespace).joined(separator: " ")
  }
  var digest: String { SHA256.hash(data: Data(utf8)).map { String(format: "%02x", $0) }.joined() }
  var hasRussian: Bool { range(of: "[а-яА-ЯёЁ]", options: .regularExpression) != nil }
}

extension Note {
  struct Version: Identifiable {
    let id, at, done, next: String
  }
  var history: [Version] {
    let edits = (changes ?? []).filter { $0.kind == "edit" }
    guard !edits.isEmpty else { return [] }
    return edits.dropLast().reversed().map {
      Version(id: $0.id, at: $0.at, done: $0.done ?? "", next: $0.next ?? "")
    } + [Version(id: id, at: createdAt, done: done, next: next)]
  }

  static func sorted(_ notes: [Note]) -> [Note] {
    let dates = notes.map { ($0, $0.date) }
    return dates.sorted { a, b in
      a.1 == b.1 ? a.0.id.utf16.lexicographicallyPrecedes(b.0.id.utf16) : a.1 > b.1
    }.map(\.0)
  }
}
