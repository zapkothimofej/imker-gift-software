import Foundation

@main struct JournalChecks {
  static let token: JournalAPI.Token = { "test" }
  static let jpeg = Data([255, 216, 255, 1, 2, 255, 217])
  static func encoded(_ string: String) -> Data { Data(string.utf8) }
  static func echo(_ request: URLRequest, revision: Int) throws -> Data {
    var body = try JSONSerialization.jsonObject(with: request.httpBody!) as! [String: Any]
    body["revision"] = revision
    return try JSONSerialization.data(withJSONObject: body)
  }

  @MainActor static func main() async throws {
    if CommandLine.arguments.contains("--search") {
      let rows = try JSONDecoder().decode(
        [[String]].self, from: FileHandle.standardInput.readDataToEndOfFile())
      let today = Calendar.current.date(from: DateComponents(year: 2026, month: 12, day: 18, hour: 12))!
      let results = rows.map { row in
        let note = Note(hiveId: "h", done: row[3], next: row[4], createdAt: row[2])
        return JournalSearch(row[1], today: today).matches(note)
      }
      FileHandle.standardOutput.write(try JSONEncoder().encode(results))
      return
    }
    if CommandLine.arguments.contains("--receive") {
      let pair = try JSONDecoder().decode(
        [Journal].self, from: FileHandle.standardInput.readDataToEndOfFile())
      let received = try pair[0].validated()
      precondition(received.containsAll(of: pair[1]))
      FileHandle.standardOutput.write(try JSONEncoder().encode(received))
      return
    }
    if CommandLine.arguments.contains("--split") {
      struct Sample: Decodable { let text, selected: String; let summarize: Bool? }
      let samples = try JSONDecoder().decode(
        [Sample].self, from: FileHandle.standardInput.readDataToEndOfFile())
      let result = samples.map { sample in
        let selected = EntryField(rawValue: sample.selected)!
        let today = Calendar(identifier: .gregorian).date(from: DateComponents(year: 2026, month: 12, day: 18))!
        let output = sample.summarize == true
          ? DictationSplit.summarize(sample.text, selected: selected, today: today)
          : DictationSplit.split(sample.text, selected: selected)
        return ["done": output.done, "next": output.next]
      }
      FileHandle.standardOutput.write(try JSONEncoder().encode(result))
      return
    }
    let saved = Note(hiveId: "h", done: "Drei Kilogramm Zucker", next: "Завтра проверить корм", createdAt: "2026-12-18T12:00:00Z")
    let tomorrow = Calendar.current.date(byAdding: .day, value: 1, to: saved.date)!
    precondition(JournalSearch("3 kg").matches(saved))
    precondition(!JournalSearch("3 kg").matches(Note(hiveId: "h", done: "13 kg", next: "")))
    precondition(JournalSearch("heute", today: tomorrow).matches(saved))
    precondition(!JournalSearch("завтра", today: tomorrow).matches(saved))
    precondition(DictationSplit.visitReminder(saved.plan, anchor: saved.date, today: tomorrow, ru: true) == "Сегодня (19.12.2026) проверить корм")
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: folder) }
    let incoming = try Journal.decodeBackup(FileHandle.standardInput.readDataToEndOfFile())
    precondition(incoming.hives[0].title == "Garten 1" && incoming.notes[0].work == "Brut gesehen")
    let local = Store(account: nil, directory: folder)
    precondition(local.journal.hives.map(\.id) == (1...8).map { "hive-\($0)" })
    let fresh = Store(account: "user_fresh", directory: folder)
    precondition(!fresh.failed && fresh.journal.hives.count == 1)
    try local.addBackup(incoming, fromLocal: false)
    try local.changeHive(local.journal.hives[0], kind: "move")
    try local.revise(local.journal.notes[0], kind: "edit", done: "Королева", next: "")
    let previous = try local.files.backup(local.files.previous)
    precondition(previous.notes.first?.work == "Brut gesehen")
    try local.setPhotos([jpeg], hive: "h")
    let again = Store(account: nil, directory: folder)
    precondition(again.drafts["h"]?.photoCount == 1)
    _ = try again.saveEntry(hive: "h", ru: false)
    precondition(again.drafts["h"] == nil && again.journal.notes.first?.photoCount == 1)
    let output = try JSONEncoder().encode(again.journal)
    let original = again.journal.notes[0]
    try again.revise(original, kind: "delete")
    precondition(again.journal.entries(trash: true).count == 1)
    do {
      try again.revise(original, kind: "edit", done: "stale", next: "")
      fatalError("stale edit")
    } catch JournalError.changed {}
    try again.revise(again.journal.notes[0], kind: "restore")
    precondition(again.journal.entries().count == 2)
    do {
      try again.nameHive("  GaRTen   1 ")
      fatalError("duplicate")
    } catch JournalError.duplicate {}
    var conflict = incoming
    conflict.hives[0].name = "Another original"
    conflict.notes[0].done = "Other"
    try again.addBackup(conflict, fromLocal: false)
    let afterCopy = again.journal
    try again.addBackup(conflict, fromLocal: false)
    precondition(
      afterCopy == again.journal && afterCopy.notes.count == 3 && afterCopy.hives.count == 2)
    precondition(afterCopy.notes.contains(where: { $0.hiveId == "h-copy-1" }))
    var bad = afterCopy
    bad.notes[0].hiveId = "missing"
    do {
      try again.addBackup(bad, fromLocal: false)
      fatalError("invalid accepted")
    } catch JournalError.invalid {}
    precondition(again.journal == afterCopy)
    let entry = Store(account: nil, directory: folder.appendingPathComponent("typing"))
    let example = "Königin markiert und in einem Monat durchsehen"
    try entry.setDraft(Draft(done: example), hive: "hive-1")
    _ = try entry.saveEntry(hive: "hive-1", ru: false)
    let split = entry.journal.notes[0]
    precondition(split.work == "Königin markiert" && split.plan == "in einem Monat durchsehen")
    precondition(JournalSearch("Monat Königin").matches(split))
    precondition(entry.assignment?.original == example)
    try entry.revise(split, kind: "edit", done: example, next: "")
    precondition(entry.journal.notes[0].work == example && entry.journal.notes[0].plan.isEmpty)
    try colonyLifecycle(folder.appendingPathComponent("colonies"))
    try await guestTransfer(folder.appendingPathComponent("guest"))
    try await synchronization(folder)
    try await photos(folder)
    try await failures(folder)
    FileHandle.standardOutput.write(output)
  }

  @MainActor static func colonyLifecycle(_ folder: URL) throws {
    let store = Store(account: nil, directory: folder)
    let id = try store.nameHive("  Obstgarten  ")
    func colony() -> Hive { store.journal.hives.first { $0.id == id }! }
    precondition(colony().title == "Obstgarten")
    do {
      try store.nameHive("Obstgarten")
      fatalError("duplicate hive")
    } catch JournalError.duplicate {}
    try store.nameHive("Weide", original: colony())
    let site = Site(name: "Lindenweg", address: "Garten 2", point: .init(lat: 51, lng: 8))
    try store.changeHive(colony(), kind: "move", site: site)
    try store.changeHive(colony(), kind: "archive")
    precondition(!store.journal.activeIDs.contains(id))
    try store.changeHive(colony(), kind: "restore")
    precondition(store.journal.activeIDs.contains(id) && colony().site == site)
    try store.setDraft(Draft(done: "Brut"), hive: id)
    try store.setDraft(Draft(done: "Futter"), hive: "hive-1")
    try store.setPhotos([jpeg, jpeg, jpeg], hive: id)
    let reopened = Store(account: nil, directory: folder)
    precondition(reopened.drafts[id]?.photoCount == 3 && reopened.drafts["hive-1"]?.done == "Futter")
    try reopened.setPhotos([jpeg], hive: id)
    _ = try reopened.saveEntry(hive: id, ru: false)
    let target = reopened.journal.hives.first { $0.id == id }!
    precondition(target.title == "Weide" && target.site == site)
    let backup = try Journal.decodeBackup(JSONEncoder().encode(reopened.journal))
    try reopened.removeLocalHive(target)
    precondition(reopened.journal.notes.isEmpty && reopened.drafts["hive-1"]?.done == "Futter")
    let previous = try reopened.files.backup(reopened.files.previous)
    precondition(previous == backup)
    try reopened.addBackup(backup, fromLocal: false)
    try reopened.addBackup(backup, fromLocal: false)
    precondition(reopened.journal.notes.count == 1 && reopened.journal.hives.count == 9)
  }

  @MainActor static func guestTransfer(_ folder: URL) async throws {
    let local = Store(account: nil, directory: folder)
    try local.setPhotos([jpeg], hive: "hive-1")
    let id = try local.saveEntry(hive: "hive-1", ru: false)
    try local.setDraft(Draft(done: "Privat"), hive: "hive-1")
    let first = Store(account: "user_first", directory: folder)
    try first.checkLocalJournal()
    precondition(first.journal.notes.isEmpty)
    await first.sync(send: { _ in encoded(#"{"revision":0}"#) }, token: token)
    try first.checkLocalJournal()
    precondition(first.journal.notes.first?.id == id && first.pending)
    precondition(first.files.hasAlbum(id) && first.drafts.isEmpty && local.files.hasAlbum(id))
    let other = Store(account: "user_second", directory: folder)
    await other.sync(send: { _ in encoded(#"{"revision":0}"#) }, token: token)
    try other.checkLocalJournal()
    precondition(other.localOffer != nil && other.journal.notes.isEmpty && !other.files.hasAlbum(id))
    try other.importLocalOnce(other.localOffer!)
    precondition(other.journal.notes.count == 1 && other.files.hasAlbum(id))
    let again = Store(account: "user_second", directory: folder)
    await again.sync(send: { echoRequest in try echo(echoRequest, revision: 1) }, token: token)
    try again.checkLocalJournal()
    precondition(again.localOffer == nil && again.journal.notes.count == 1)
  }

  @MainActor static func synchronization(_ folder: URL) async throws {
    let store = Store(account: "user_test", directory: folder)
    precondition(!store.ready)
    await store.sync(
      send: { request in
        precondition(request.value(forHTTPHeaderField: "x-medova-user") == "user_test")
        precondition(request.value(forHTTPHeaderField: "x-journal-sites") == "1")
        let body = try JSONSerialization.jsonObject(with: request.httpBody!) as! [String: Any]
        precondition(body["journal"] == nil)
        return encoded(
          #"{"revision":3,"journal":{"hives":[{"id":"h","name":"Wiese"}],"notes":[]}}"#)
      }, token: token)
    precondition(store.ready && store.journal.hives[0].title == "Wiese")
    try store.setDraft(Draft(done: "Brut", next: "Futter"), hive: "h")
    _ = try store.saveEntry(hive: "h", ru: false)
    await store.sync(send: { _ in throw URLError(.notConnectedToInternet) }, token: token)
    precondition(store.offline && store.state.dirty)
    let recovered = Store(account: "user_test", directory: folder)
    precondition(recovered.state.dirty && recovered.journal.notes[0].date != .distantPast)
    var calls = 0
    await recovered.sync(
      send: { request in
        calls += 1
        if calls == 1 {
          try recovered.revise(recovered.journal.notes[0], kind: "edit", done: "Ruhig", next: "")
        }
        return try echo(request, revision: 4)
      }, token: token)
    precondition(calls == 2 && !recovered.pending && recovered.journal.notes[0].work == "Ruhig")
    await recovered.sync(
      send: { _ in
        encoded(#"{"revision":5,"journal":{"hives":[{"id":"h","name":"Wiese"}],"notes":[]}}"#)
      }, token: token)
    precondition(
      recovered.issue == .conflict && recovered.state.revision == 4
        && recovered.journal.notes.count == 1)
    await recovered.sync(send: { _ in encoded(#"{"revision":2}"#) }, token: token)
    precondition(recovered.issue == .conflict)
    await recovered.sync(send: { _ in throw APIError.status(403) }, token: token)
    precondition(!recovered.ready && recovered.issue == .access)
    let locked = Store(account: "user_test", directory: folder)
    precondition(!locked.ready && locked.issue == .access)
    await locked.sync(send: { _ in throw URLError(.notConnectedToInternet) }, token: token)
    precondition(!locked.ready)
    await locked.sync(
      send: { _ in
        try JSONSerialization.data(withJSONObject: [
          "revision": 4,
          "journal": JSONSerialization.jsonObject(with: JSONEncoder().encode(recovered.journal)),
        ])
      }, token: token)
    precondition(locked.ready && locked.journal.notes[0].work == "Ruhig")
  }

  @MainActor static func photos(_ folder: URL) async throws {
    let store = Store(account: "user_photos", directory: folder)
    await store.sync(send: { _ in encoded(#"{"revision":0}"#) }, token: token)
    precondition(store.ready && !store.pending)
    try store.setPhotos([jpeg, jpeg], hive: "hive-1")
    let id = try store.saveEntry(hive: "hive-1", ru: true)
    var calls = 0
    await store.sync(
      send: { request in
        calls += 1
        if calls == 1 { return try echo(request, revision: 1) }
        if calls == 2 { return encoded("{}") }
        throw URLError(.networkConnectionLost)
      }, token: token)
    precondition(!store.state.dirty && store.pending && store.offline && calls == 3)
    let recovered = Store(account: "user_photos", directory: folder)
    let data = try JSONSerialization.data(withJSONObject: [
      "revision": 1,
      "journal": JSONSerialization.jsonObject(with: JSONEncoder().encode(store.journal)),
    ])
    var slots = [Int]()
    await recovered.sync(
      send: { request in
        let body = try JSONSerialization.jsonObject(with: request.httpBody!) as! [String: Any]
        if body["action"] as? String == "sync" { return data }
        precondition(
          body["noteId"] as? String == id && body["jpeg"] as? String == jpeg.base64EncodedString())
        slots.append(body["slot"] as! Int)
        return encoded("{}")
      }, token: token)
    precondition(!recovered.pending && slots == [0, 1])
    let another = Store(account: "user_other", directory: folder)
    precondition(!another.files.hasAlbum(id))
    await another.sync(
      send: { request in
        let body = try JSONSerialization.jsonObject(with: request.httpBody!) as! [String: Any]
        if body["action"] as? String == "sync" { return data }
        throw APIError.status(404)
      }, token: token)
    precondition(another.issue == .photos && !another.files.hasAlbum(id))
    await another.sync(
      send: { request in
        let body = try JSONSerialization.jsonObject(with: request.httpBody!) as! [String: Any]
        if body["action"] as? String == "sync" { return encoded(#"{"revision":1}"#) }
        return try JSONSerialization.data(withJSONObject: ["jpeg": jpeg.base64EncodedString()])
      }, token: token)
    let images = try another.files.readAlbum(id)
    precondition(images == [jpeg, jpeg] && another.issue == nil)
  }

  @MainActor static func failures(_ folder: URL) async throws {
    let broken = folder.appendingPathComponent("user_corrupt.json")
    try encoded("{").write(to: broken)
    let store = Store(account: "user_corrupt", directory: folder)
    precondition(!store.ready && store.failed)
    do {
      try store.nameHive("Rejected")
      fatalError("damaged file overwritten")
    } catch JournalError.locked {}
    let bytes = try Data(contentsOf: broken)
    precondition(bytes == encoded("{"))
  }
}
