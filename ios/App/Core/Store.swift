import Foundation
import Observation

struct Snapshot: Codable {
  var journal = Journal()
  var revision = 0
  var dirty = false
  // Optional keys preserve compatibility with the first iPhone build.
  var uploads: Set<String>?
  var denied: Bool?
}

enum SyncIssue: Equatable {
  case access, offline, storage, large, conflict, unavailable, photos

  init(_ error: Error) {
    switch error {
    case APIError.status(401), APIError.status(403), URLError.userAuthenticationRequired:
      self = .access
    case JournalError.conflict, JournalError.invalid, APIError.status(409), APIError.status(400):
      self = .conflict
    case JournalError.large, APIError.status(413): self = .large
    case JournalError.storage, is CocoaError: self = .storage
    case JournalError.missingPhoto, JournalError.invalidPhoto: self = .photos
    case URLError.notConnectedToInternet, URLError.networkConnectionLost, URLError.dataNotAllowed:
      self = .offline
    default: self = .unavailable
    }
  }
}

@MainActor @Observable final class Store {
  var assignment: (note: Note, original: String)?
  private(set) var generation = 0
  private(set) var albumRevision = 0
  private(set) var albumRevisions: [String: Int] = [:]
  private(set) var state = Snapshot()
  private(set) var failed = false
  private(set) var saved = false
  private(set) var syncing = false
  private(set) var issue: SyncIssue?
  private(set) var drafts: [String: Draft] = [:]
  private(set) var unreadableDrafts = Set<String>()
  private var denied = false
  private var refreshed = false
  private var checkedLocal = false
  var localOffer: Journal?
  var importError: String?
  private var knownAlbums = Set<String>()
  @ObservationIgnored private var lastPersistedBytes: Data?
  let files: JournalFiles
  var account: String? { files.account }
  var journal: Journal { state.journal }
  var ready: Bool { !failed && !denied && (account == nil || saved || refreshed) }
  var pending: Bool { state.dirty || !(state.uploads ?? []).isEmpty }
  var offline: Bool { issue == .offline }
  var hasLocal: Bool { FileManager.default.fileExists(atPath: localFiles.file.path) }
  var localFiles: JournalFiles { JournalFiles(directory: files.directory, account: nil) }
  var hasPrevious: Bool { FileManager.default.fileExists(atPath: files.previous.path) }

  init(account: String?, directory: URL = .applicationSupportDirectory) {
    files = JournalFiles(directory: directory, account: account)
    if account == nil {
      state.journal.hives = (1...8).map { Hive(id: "hive-\($0)", name: String($0)) }
    }
    load()
  }

  private static let encoder: JSONEncoder = {
    let e = JSONEncoder()
    e.outputFormatting = .withoutEscapingSlashes
    return e
  }()
  private static let decoder = JSONDecoder()

  func load() {
    do {
      try files.prepare()
      if FileManager.default.fileExists(atPath: files.file.path) {
        let rawBytes = try Data(contentsOf: files.file)
        var loaded = try Self.decoder.decode(Snapshot.self, from: rawBytes)
        loaded.journal = try loaded.journal.validated()
        guard loaded.revision >= 0 else { throw JournalError.invalid }
        state = loaded
        lastPersistedBytes = rawBytes
        saved = true
        denied = state.denied == true
        if denied { issue = .access }
      }
      failed = false
      loadDrafts()
    } catch { failed = true }
  }

  private func loadDrafts() {
    let noteIDs = Set(journal.notes.map(\.id))
    for hive in journal.hives where drafts[hive.id] == nil {
      do {
        if let draft = try files.readDraft(hive.id) {
          // A crash between journal commit and draft cleanup must not duplicate a note.
          if noteIDs.contains(draft.id) {
            try? files.writeDraft(nil, hive: hive.id)
          } else {
            drafts[hive.id] = draft
          }
        }
        unreadableDrafts.remove(hive.id)
      } catch { unreadableDrafts.insert(hive.id) }
    }
  }

  func setDraft(_ draft: Draft, hive: String) throws {
    guard ready, !unreadableDrafts.contains(hive), journal.hives.contains(where: { $0.id == hive })
    else { throw JournalError.locked }
    let old = drafts[hive]
    guard draft != old else { return }
    // Keep typed text in memory even if iOS runs out of storage.
    drafts[hive] = draft
    try files.writeDraft(draft, hive: hive)
  }

  func stageDraft(_ draft: Draft, hive: String) throws {
    guard ready, !unreadableDrafts.contains(hive), journal.hives.contains(where: { $0.id == hive })
    else { throw JournalError.locked }
    guard draft != drafts[hive] else { return }
    drafts[hive] = draft
  }

  func flushDraft(_ hive: String) throws {
    guard ready, !unreadableDrafts.contains(hive), let draft = drafts[hive] else { return }
    try files.writeDraft(draft, hive: hive)
  }

  func setPhotos(_ photos: [Data], hive: String) throws {
    guard ready, !unreadableDrafts.contains(hive), journal.hives.contains(where: { $0.id == hive })
    else { throw JournalError.locked }
    let old = drafts[hive] ?? Draft()
    var updated = old
    updated.id = Draft().id
    updated.photoCount = photos.count
    if !photos.isEmpty { try files.writeAlbum(photos, id: updated.id) }
    do { try files.writeDraft(updated, hive: hive) } catch {
      files.removeAlbum(updated.id)
      throw error
    }
    drafts[hive] = updated
    if old.photoCount > 0 { files.removeAlbum(old.id) }
  }

  func discardDraft(_ hive: String) throws {
    try files.writeDraft(nil, hive: hive)
    if let old = drafts.removeValue(forKey: hive), old.photoCount > 0 { files.removeAlbum(old.id) }
    unreadableDrafts.remove(hive)
  }

  private func persist(_ snapshot: Snapshot, keepPrevious: Bool = false) throws {
    let bytes: Data
    do {
      bytes = try Self.encoder.encode(snapshot)
      if keepPrevious && saved && account == nil {
        let prev = try lastPersistedBytes ?? Data(contentsOf: files.file)
        try prev.write(
          to: files.previous, options: [.atomic, .completeFileProtection])
      }
      try bytes.write(to: files.file, options: [.atomic, .completeFileProtection])
    } catch { throw JournalError.storage }
    lastPersistedBytes = bytes
    state = snapshot
    saved = true
  }

  func commit(uploads: Set<String> = [], _ edit: (inout Journal) throws -> Void) throws {
    guard ready else { throw JournalError.locked }
    var copy = state
    try edit(&copy.journal)
    if account != nil {
      copy.dirty = true
      copy.uploads = (copy.uploads ?? []).union(uploads)
    }
    try persist(copy, keepPrevious: true)
    generation += 1
  }

  func saveEntry(hive: String, ru: Bool) throws -> String {
    guard let draft = drafts[hive], !draft.empty, !unreadableDrafts.contains(hive),
      journal.visible.contains(where: { $0.id == hive }),
      !journal.notes.contains(where: { $0.id == draft.id })
    else { throw JournalError.changed }
    var note = Note(id: draft.id, hiveId: hive, done: draft.done.trimmed, next: draft.next.trimmed)
    var original = draft.original
    if draft.dictated != true && note.next.isEmpty && !note.done.isEmpty {
      let parts = DictationSplit.split(note.done, selected: .done)
      if !parts.next.isEmpty {
        original = note.done
        note.next = parts.done.isEmpty ? note.done : parts.next
        note.done = parts.done
      }
    }
    if draft.photoCount > 0 {
      guard try files.readAlbum(draft.id).count == draft.photoCount else {
        throw JournalError.missingPhoto
      }
      note.photoCount = draft.photoCount
      if note.next.isEmpty && note.done.isEmpty {
        note.done = ru ? "Фото осмотра" : "Foto der Durchsicht"
      }
    }
    try commit(uploads: draft.photoCount > 0 ? [note.id] : []) {
      $0.notes.insert(note, at: 0)
    }
    drafts[hive] = nil
    try? files.writeDraft(nil, hive: hive)
    assignment = original.map { (note, $0) }
    return note.id
  }

  func revise(_ original: Note, kind: String, done: String? = nil, next: String? = nil) throws {
    guard let i = journal.notes.firstIndex(where: { $0.id == original.id }),
      journal.notes[i] == original,
      original.deleted == (kind == "restore")
    else { throw JournalError.changed }
    guard ["edit", "delete", "restore"].contains(kind) else { throw JournalError.invalid }
    if kind == "edit" {
      guard let done, let next, !done.trimmed.isEmpty || !next.trimmed.isEmpty else {
        throw JournalError.invalid
      }
    }
    try commit { $0.notes[i].change(kind, done: done, next: next) }
  }

  @discardableResult func nameHive(_ title: String, original: Hive? = nil, site: Site? = nil) throws -> String {
    let name = title.trimmed
    guard !name.isEmpty else { throw JournalError.invalid }
    guard !journal.hasName(name, except: original?.id) else { throw JournalError.duplicate }
    if let original {
      if name != original.title { try changeHive(original, kind: "rename", name: name) }
      return original.id
    }
    var hive = Hive(name: name)
    if let site { hive.change("move", site: site) }
    try commit { $0.hives.append(hive) }
    return hive.id
  }

  func changeHive(_ hive: Hive, kind: String, name: String? = nil, site: Site? = nil) throws {
    guard let i = journal.hives.firstIndex(where: { $0.id == hive.id }), journal.hives[i] == hive,
      ["archive", "rename", "move", "restore"].contains(kind),
      kind != "archive" || journal.visible.count > 1
    else { throw JournalError.changed }
    if kind == "rename" && (name?.trimmed ?? "").isEmpty { throw JournalError.invalid }
    if kind == "move" && hive.site == site { return }
    try commit { j in
      j.hives[i].change(kind, name: name, site: site)
      j.hives[i].changes = try Change.checked(j.hives[i].changes, hive: true)
    }
  }

  func removeLocalHive(_ hive: Hive) throws {
    guard account == nil, journal.visible.count > 1, journal.visible.contains(hive) else {
      throw JournalError.changed
    }
    try commit { j in
      j.hives.removeAll { $0.id == hive.id }
      j.notes.removeAll { $0.hiveId == hive.id }
    }
    try? discardDraft(hive.id)
  }

  func makeImport(_ source: Journal) throws -> Journal.Import {
    let base = saved ? journal : Journal(hives: [], notes: [])
    let result = try base.importing(source)
    if account != nil {
      guard try Self.encoder.encode(result.journal).count <= 3_999_000 else { throw JournalError.large }
    }
    return result
  }

  // A verified, unambiguous first account may adopt the local journal once.
  // Never infer ownership from a later login on a shared device.
  func checkLocalJournal() throws {
    guard !checkedLocal, let account, refreshed, ready, issue == nil else { return }
    checkedLocal = true
    let owner = files.directory.appendingPathComponent("local-owner")
    let marker = files.directory.appendingPathComponent("imported-" + account.digest)
    let fm = FileManager.default
    let names = try fm.contentsOfDirectory(atPath: files.directory.path)
    if !fm.fileExists(atPath: owner.path) {
      let other = names.contains { $0.hasPrefix("user_") && $0.hasSuffix(".json") && $0 != files.file.lastPathComponent }
      try Data((other ? "shared" : account).utf8).write(to: owner, options: [.atomic, .completeFileProtection])
    }
    guard hasLocal, !fm.fileExists(atPath: marker.path) else { return }
    let source = try localFiles.backup(localFiles.file)
    guard try String(contentsOf: owner, encoding: .utf8) == account else {
      localOffer = source
      return
    }
    try importLocalOnce(source)
  }

  func importLocalOnce(_ source: Journal) throws {
    guard let account, ready, refreshed else { throw JournalError.locked }
    try addBackup(source, fromLocal: true)
    try Data().write(to: files.directory.appendingPathComponent("imported-" + account.digest),
                     options: [.atomic, .completeFileProtection])
  }

  func addBackup(_ source: Journal, fromLocal: Bool) throws {
    guard ready else { throw JournalError.locked }
    let result = try makeImport(source)
    var uploads = Set<String>()
    do {
      if fromLocal, account != nil {
        for (sourceID, targetID) in result.photoIDs
        where localFiles.hasAlbum(sourceID) && !files.hasAlbum(targetID) {
          try files.writeAlbum(localFiles.readAlbum(sourceID), id: targetID)
          uploads.insert(targetID)
        }
      }
      guard !saved || result.journal != journal || !uploads.isEmpty else { return }
      try commit(uploads: uploads) { $0 = result.journal }
    } catch {
      for id in uploads { files.removeAlbum(id) }
      throw error
    }
    loadDrafts()
    albumRevision += 1
  }

  func sync(
    send: @escaping JournalAPI.Send = { try await API.send($0) }, token: @escaping JournalAPI.Token
  ) async {
    guard let account, !failed, !syncing else { return }
    let api = JournalAPI(account: account, send: send, token: token)
    syncing = true
    defer { syncing = false }
    do {
      while !Task.isCancelled {
        let version = generation
        let sent = state
        let reply: JournalAPI.Reply = try await api.call(
          .init(
            action: "sync", revision: refreshed ? sent.revision : 0,
            journal: sent.dirty ? sent.journal : nil))
        guard version == generation else { continue }
        guard reply.revision >= sent.revision else { throw JournalError.conflict }
        var copy = sent
        if let incoming = reply.journal {
          let remote = try incoming.validated()
          guard reply.revision > 0, !saved || remote.containsAll(of: sent.journal) else {
            throw JournalError.conflict
          }
          copy.journal = remote
        } else if sent.dirty || reply.revision != sent.revision || (!refreshed && sent.revision > 0)
        {
          throw JournalError.conflict
        }
        copy.dirty = false
        copy.denied = nil
        copy.revision = reply.revision
        if reply.journal != nil || sent.denied == true {
          let reloadDrafts = copy.journal.hives != journal.hives
          try persist(copy)
          if reloadDrafts { loadDrafts() }
        }
        denied = false
        refreshed = true
        issue = nil
        try await syncPhotos(api, version: version)
        if generation == version { return }
      }
    } catch {
      if Task.isCancelled { return }
      issue = SyncIssue(error)
      if issue == .access {
        denied = true
        refreshed = false
        if saved {
          var copy = state
          copy.denied = true
          try? persist(copy)
        }
      }
    }
  }

  private func syncPhotos(_ api: JournalAPI, version: Int) async throws {
    var missing = false
    let notes = journal.notes.filter { $0.photoCount != nil && !knownAlbums.contains($0.id) }
    // Upload this device's pending photos before looking for missing remote files.
    for note in notes.sorted(by: {
      state.uploads?.contains($0.id) == true && state.uploads?.contains($1.id) != true
    }) {
      guard generation == version else { return }
      let count = note.photoCount ?? 0
      if state.uploads?.contains(note.id) == true {
        let photos = try files.readAlbum(note.id)
        guard photos.count == count else { throw JournalError.missingPhoto }
        for (slot, bytes) in photos.enumerated() {
          _ = try await api.photo(id: note.id, slot: slot, bytes: bytes)
        }
        var copy = state
        copy.uploads?.remove(note.id)
        try persist(copy)
      } else if !files.hasAlbum(note.id) {
        var photos = [Data]()
        do {
          for slot in 0..<count {
            guard let data = try await api.photo(id: note.id, slot: slot) else {
              throw JournalError.invalidPhoto
            }
            photos.append(data)
          }
        } catch APIError.status(404) {
          missing = true
          continue
        }
        guard generation == version, !files.hasAlbum(note.id) else { return }
        try files.writeAlbum(photos, id: note.id)
        albumRevisions[note.id, default: 0] += 1
      }
      knownAlbums.insert(note.id)
    }
    if missing { throw JournalError.missingPhoto }
  }
}
