import Foundation

enum JournalError: Error, Equatable {
  case invalid, conflict, changed, duplicate, large, locked, storage, missingPhoto, invalidPhoto
}

private func valid(_ text: String, empty: Bool = false) -> Bool {
  !text.utf8.contains(0) && (empty || !text.trimmed.isEmpty)
}

extension Change {
  // Same tie-break as journal-sync.ts, including simultaneous archive / restore.
  static func precedes(_ a: Self, _ b: Self) -> Bool {
    if a.sequence != b.sequence { return a.sequence < b.sequence }
    let left = a.kind == "delete" || a.kind == "archive"
    let right = b.kind == "delete" || b.kind == "archive"
    if left != right { return right }
    return a.id.utf16.lexicographicallyPrecedes(b.id.utf16)
  }

  static func checked(_ input: [Self]?, hive: Bool) throws -> [Self]? {
    guard let input, !input.isEmpty else { return nil }
    var seen = Set<String>()
    for change in input {
      guard valid(change.id), seen.insert(change.id).inserted, Stamp.date(change.at) != nil,
        (1...input.count).contains(change.sequence)
      else { throw JournalError.invalid }
      switch (hive, change.kind) {
      case (true, "rename"):
        guard let name = change.name, valid(name) else { throw JournalError.invalid }
      case (true, "move"):
        if let site = change.site {
          guard valid(site.name), site.name.utf16.count <= 100,
            valid(site.address, empty: true), site.address.utf16.count <= 500
          else { throw JournalError.invalid }
          if let point = site.point {
            guard abs(point.lat) <= 90, abs(point.lng) <= 180 else { throw JournalError.invalid }
          }
        }
      case (false, "edit"):
        guard let done = change.done, let next = change.next,
          valid(done, empty: true), valid(next, empty: true),
          !done.trimmed.isEmpty || !next.trimmed.isEmpty
        else { throw JournalError.invalid }
      case (true, "archive"), (false, "delete"), (_, "restore"): break
      default: throw JournalError.invalid
      }
    }
    return input.sorted(by: precedes)
  }

  static func union(_ left: [Self]?, _ right: [Self]?) throws -> [Self]? {
    guard let left else { return right }
    guard let right else { return left }
    var map = Dictionary(uniqueKeysWithValues: left.map { ($0.id, $0) })
    for edit in right {
      if let old = map[edit.id], old != edit { throw JournalError.conflict }
      map[edit.id] = edit
    }
    return map.values.sorted(by: precedes)
  }
}

extension Journal {
  /// Validate both untrusted backups and network responses before exposing them to the UI.
  func validated() throws -> Self {
    guard !hives.isEmpty else { throw JournalError.invalid }
    var result = self
    var ids = Set<String>(minimumCapacity: hives.count)
    for i in hives.indices {
      let hive = hives[i]
      guard valid(hive.id), valid(hive.name), ids.insert(hive.id).inserted else {
        throw JournalError.invalid
      }
      result.hives[i].changes = try Change.checked(hive.changes, hive: true)
    }
    var noteIDs = Set<String>(minimumCapacity: notes.count)
    for i in notes.indices {
      let note = notes[i]
      guard valid(note.id), noteIDs.insert(note.id).inserted, ids.contains(note.hiveId),
        valid(note.done, empty: true), valid(note.next, empty: true),
        Stamp.date(note.createdAt) != nil
      else { throw JournalError.invalid }
      if let count = note.photoCount {
        guard (1...3).contains(count), note.id.utf16.count <= 100,
          note.id.wholeMatch(of: /note-[0-9]+-[a-f0-9]+/) != nil
        else { throw JournalError.invalid }
      }
      result.notes[i].changes = try Change.checked(note.changes, hive: false)
    }
    result.notes = Note.sorted(result.notes)
    return result
  }

  private static let backupDecoder = JSONDecoder()

  static func decodeBackup(_ data: Data) throws -> Journal {
    guard data.count <= 5_000_000 else { throw JournalError.large }
    return try backupDecoder.decode(Self.self, from: data).validated()
  }

  /// A sync response must include every original, edit and attachment already saved.
  func containsAll(of saved: Journal) -> Bool {
    let hiveIndex = Dictionary(uniqueKeysWithValues: hives.map { ($0.id, $0) })
    let noteIndex = Dictionary(uniqueKeysWithValues: notes.map { ($0.id, $0) })
    for hive in saved.hives {
      guard let remote = hiveIndex[hive.id], remote.name == hive.name else { return false }
      if remote.changes == hive.changes { continue }
      guard (try? Change.union(remote.changes, hive.changes)) == remote.changes else { return false }
    }
    for note in saved.notes {
      guard let remote = noteIndex[note.id], remote.sameOriginal(as: note),
        note.photoCount == nil || remote.photoCount == note.photoCount
      else { return false }
      if remote.changes == note.changes { continue }
      guard (try? Change.union(remote.changes, note.changes)) == remote.changes else { return false }
    }
    return true
  }

  struct Import {
    var journal: Journal
    var photoIDs: [String: String]
  }

  /// Imports are additive. A conflicting immutable original gets a stable new ID,
  /// so importing the same backup twice never creates another copy.
  func importing(_ source: Journal) throws -> Import {
    let incoming = try source.validated()
    var target = self
    var hiveIndex = Dictionary(uniqueKeysWithValues: hives.enumerated().map { ($1.id, $0) })
    var noteIndex = Dictionary(uniqueKeysWithValues: notes.enumerated().map { ($1.id, $0) })
    var mapped = [String: String]()
    var photos = [String: String]()
    for row in incoming.hives {
      var candidate = row
      var copy = 0
      while let i = hiveIndex[candidate.id] {
        let old = target.hives[i]
        do {
          guard old.name == candidate.name else { throw JournalError.conflict }
          target.hives[i].changes = try Change.union(old.changes, candidate.changes)
          break
        } catch JournalError.conflict {
          copy += 1
          candidate.id = row.id + "-copy-\(copy)"
        }
      }
      if hiveIndex[candidate.id] == nil {
        hiveIndex[candidate.id] = target.hives.count
        target.hives.append(candidate)
      }
      mapped[row.id] = candidate.id
    }
    for row in incoming.notes {
      var candidate = row
      guard let hive = mapped[row.hiveId] else { throw JournalError.invalid }
      candidate.hiveId = hive
      var copy = 0
      while let i = noteIndex[candidate.id] {
        let old = target.notes[i]
        do {
          guard old.sameOriginal(as: candidate),
            old.photoCount == nil || candidate.photoCount == nil
              || old.photoCount == candidate.photoCount
          else { throw JournalError.conflict }
          target.notes[i].changes = try Change.union(old.changes, candidate.changes)
          target.notes[i].photoCount = old.photoCount ?? candidate.photoCount
          break
        } catch JournalError.conflict {
          copy += 1
          let suffix = row.id + "-copy-\(copy)"
          candidate.id = row.photoCount == nil ? suffix : "note-0-" + suffix.digest
        }
      }
      if noteIndex[candidate.id] == nil {
        noteIndex[candidate.id] = target.notes.count
        target.notes.append(candidate)
      }
      if row.photoCount != nil { photos[row.id] = candidate.id }
    }
    return Import(journal: try target.validated(), photoIDs: photos)
  }
}

extension Note {
  fileprivate func sameOriginal(as other: Note) -> Bool {
    id == other.id && hiveId == other.hiveId && createdAt == other.createdAt && done == other.done
      && next == other.next
  }
}

// A missing "site" in a damaged backup must not become an explicit unassignment.
extension Change {
  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    id = try c.decode(String.self, forKey: .id)
    at = try c.decode(String.self, forKey: .at)
    sequence = try c.decode(Int.self, forKey: .sequence)
    kind = try c.decode(String.self, forKey: .kind)
    if kind == "move" { site = try c.decode(Site?.self, forKey: .site) }
    if kind == "rename" { name = try c.decode(String.self, forKey: .name) }
    if kind == "edit" {
      done = try c.decode(String.self, forKey: .done)
      next = try c.decode(String.self, forKey: .next)
    }
  }
}

extension Site {
  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    name = try c.decode(String.self, forKey: .name)
    address = try c.decode(String.self, forKey: .address)
    point = try c.decode(Point?.self, forKey: .point)
  }
}
