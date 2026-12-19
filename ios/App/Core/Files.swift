import Foundation

struct Draft: Codable, Equatable {
  var done = ""
  var next = ""
  // Use the final note ID for the associated album, never a user-provided path.
  var id = Note(hiveId: "", done: "", next: "").id
  var original: String?
  var dictated: Bool?
  var photoCount = 0
  var empty: Bool { done.trimmed.isEmpty && next.trimmed.isEmpty && photoCount == 0 }
}

struct JournalFiles {
  private static let jsonDecoder = JSONDecoder()
  private static let jsonEncoder = JSONEncoder()
  private static let plistDecoder = PropertyListDecoder()
  private static let plistEncoder = PropertyListEncoder()

  let directory: URL
  let account: String?
  var file: URL { directory.appendingPathComponent((account ?? "local") + ".json") }
  var previous: URL { directory.appendingPathComponent("previous-local.json") }
  private var media: URL {
    directory.appendingPathComponent("Media-" + (account ?? "local").digest, isDirectory: true)
  }
  private var drafts: URL {
    directory.appendingPathComponent("Drafts-" + (account ?? "local").digest, isDirectory: true)
  }

  func prepare() throws {
    if let account, account.wholeMatch(of: /user_[A-Za-z0-9_-]+/) == nil {
      throw JournalError.invalid
    }
    for folder in [directory, media, drafts] {
      try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    }
  }

  func backup(_ url: URL) throws -> Journal {
    try Self.jsonDecoder.decode(Snapshot.self, from: Data(contentsOf: url)).journal.validated()
  }

  private func albumURL(_ id: String) -> URL { media.appendingPathComponent(id.digest + ".plist") }
  func hasAlbum(_ id: String) -> Bool { FileManager.default.fileExists(atPath: albumURL(id).path) }

  func readAlbum(_ id: String) throws -> [Data] {
    let data = try Data(contentsOf: albumURL(id))
    let photos = try Self.plistDecoder.decode([Data].self, from: data)
    try validate(photos)
    return photos
  }

  private func validate(_ photos: [Data]) throws {
    guard (1...3).contains(photos.count),
      photos.allSatisfy({
        $0.count <= 1_500_000 && $0.starts(with: [0xff, 0xd8, 0xff])
          && $0.suffix(2).elementsEqual([0xff, 0xd9])
      })
    else { throw JournalError.invalidPhoto }
  }

  func writeAlbum(_ photos: [Data], id: String) throws {
    try validate(photos)
    let bytes = try Self.plistEncoder.encode(photos)
    try bytes.write(to: albumURL(id), options: [.atomic, .completeFileProtection])
  }

  func removeAlbum(_ id: String) { try? FileManager.default.removeItem(at: albumURL(id)) }

  private func draftURL(_ hive: String) -> URL {
    drafts.appendingPathComponent(hive.digest + ".json")
  }

  func readDraft(_ hive: String) throws -> Draft? {
    let url = draftURL(hive)
    guard FileManager.default.fileExists(atPath: url.path) else { return nil }
    let draft = try Self.jsonDecoder.decode(Draft.self, from: Data(contentsOf: url))
    guard draft.id.wholeMatch(of: /note-[0-9]+-[a-f0-9]+/) != nil,
      (0...3).contains(draft.photoCount)
    else { throw JournalError.invalid }
    return draft
  }

  func writeDraft(_ draft: Draft?, hive: String) throws {
    let url = draftURL(hive)
    guard let draft else {
      if FileManager.default.fileExists(atPath: url.path) {
        try FileManager.default.removeItem(at: url)
      }
      return
    }
    try Self.jsonEncoder.encode(draft).write(to: url, options: [.atomic, .completeFileProtection])
  }
}
