import Foundation

enum APIError: Error, Equatable {
  case status(Int)
  case invalidResponse
}

enum API {
  static let origin = "https://imker.thimofej.de"
  static func post(_ path: String, type: String = "application/json") -> URLRequest {
    var request = URLRequest(
      url: URL(string: origin + "/api/" + path)!, cachePolicy: .reloadIgnoringLocalCacheData,
      timeoutInterval: 30)
    request.httpMethod = "POST"
    request.httpShouldHandleCookies = false
    request.setValue(type, forHTTPHeaderField: "Content-Type")
    return request
  }
  static func send(_ request: URLRequest) async throws -> Data {
    let (data, response) = try await URLSession.shared.data(for: request)
    guard let http = response as? HTTPURLResponse else { throw APIError.invalidResponse }
    guard http.statusCode == 200 else { throw APIError.status(http.statusCode) }
    return data
  }
}

struct JournalAPI {
  typealias Send = @MainActor (URLRequest) async throws -> Data
  typealias Token = @MainActor () async throws -> String?
  let account: String
  let send: Send
  let token: Token

  init(account: String, send: @escaping Send = { try await API.send($0) }, token: @escaping Token) {
    self.account = account
    self.send = send
    self.token = token
  }

  struct Command: Encodable {
    let action: String
    var revision: Int?
    var journal: Journal?
    var noteId: String?
    var slot: Int?
    var jpeg: String?
  }

  struct Reply: Decodable {
    let revision: Int
    let journal: Journal?
  }

  struct Version: Decodable, Identifiable {
    let revision: Int
    let saved_at: String
    var id: Int { revision }
  }

  @MainActor func call<T: Decodable>(_ command: Command) async throws -> T {
    try Task.checkCancellation()
    var request = API.post("web/journal")
    guard let jwt = try await token(), !jwt.isEmpty else { throw APIError.status(401) }
    request.setValue("Bearer " + jwt, forHTTPHeaderField: "Authorization")
    request.setValue(account, forHTTPHeaderField: "X-Medova-User")
    if command.action == "delete-account-permanently" {
      request.setValue(account, forHTTPHeaderField: "X-Confirm-Account-Deletion")
    }
    request.setValue("1", forHTTPHeaderField: "X-Journal-Sites")
    let encoder = JSONEncoder()
    encoder.outputFormatting = .withoutEscapingSlashes
    let body = try encoder.encode(command)
    guard body.count <= 4_000_000 else { throw JournalError.large }
    request.httpBody = body
    let data = try await send(request)
    try Task.checkCancellation()
    return try JSONDecoder().decode(T.self, from: data)
  }

  @MainActor func versions() async throws -> [Version] {
    struct Result: Decodable { let versions: [Version] }
    let result: Result = try await call(Command(action: "history"))
    return result.versions
  }

  @MainActor func download(_ version: Version) async throws -> Journal {
    struct Result: Decodable { let journal: Journal }
    let result: Result = try await call(Command(action: "download", revision: version.revision))
    return try result.journal.validated()
  }

  @MainActor func photo(id: String, slot: Int, bytes: Data? = nil) async throws -> Data? {
    struct Result: Decodable { let jpeg: Data? }
    let result: Result = try await call(
      Command(action: "photo", noteId: id, slot: slot, jpeg: bytes?.base64EncodedString()))
    return result.jpeg
  }
}
