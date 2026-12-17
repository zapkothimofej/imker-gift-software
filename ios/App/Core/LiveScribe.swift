import Foundation

@MainActor protocol SpeechSocket: AnyObject {
  func sendText(_ text: String) async throws
  func nextEvent() async throws -> Data
  func close()
}

extension URLSessionWebSocketTask: SpeechSocket {
  func sendText(_ text: String) async throws { try await send(.string(text)) }
  func nextEvent() async throws -> Data {
    switch try await receive() {
    case .string(let text): return Data(text.utf8)
    case .data(let data): return data
    @unknown default: throw APIError.invalidResponse
    }
  }
  func close() { cancel(with: .normalClosure, reason: nil) }
}

/// The tap feeds one ordered stream, including the first syllables spoken before
/// the one-use token arrives. A network failure never stops local capture.
@MainActor final class LiveScribe {
  enum Update: Equatable {
    case live, fallback
    case preview(String)
  }
  typealias Connection = @MainActor () async throws -> any SpeechSocket
  private let rate: Int
  private let ru: Bool
  private let update: (Update) -> Void
  private let frames = AsyncStream<Data>.makeStream(bufferingPolicy: .bufferingOldest(200))
  private var job: Task<String?, Never>?
  private var writer: Task<Void, Never>?
  private var timeout: Task<Void, Never>?
  private var socket: (any SpeechSocket)?
  private var stopping = false
  private var committed = false
  private var finished = false
  private var accepted = ""
  private var previewTask: Task<Void, Never>?
  private var hypothesis = ""
  private var displayed = ""

  init(rate: Int, ru: Bool, update: @escaping (Update) -> Void) {
    self.rate = rate
    self.ru = ru
    self.update = update
  }

  func start(connect: Connection? = nil) {
    guard job == nil else { return }
    deadline(.milliseconds(8500))
    job = Task {
      defer { cleanup() }
      do {
        let connection: any SpeechSocket
        if let connect {
          connection = try await connect()
        } else {
          let url = try await SpeechAPI.socketURL(rate: rate, ru: ru)
          try Task.checkCancellation()
          let live = URLSession.shared.webSocketTask(with: url)
          live.resume()
          connection = live
        }
        socket = connection
        while !Task.isCancelled {
          let bytes = try await connection.nextEvent()
          try Task.checkCancellation()
          let event = try JSONDecoder().decode(SpeechAPI.Event.self, from: bytes)
          switch event.message_type {
          case "session_started":
            guard writer == nil,
              event.config?.model_id == nil || event.config?.model_id == "scribe_v3_live"
            else {
              throw APIError.invalidResponse
            }
            if !stopping { timeout?.cancel() }
            update(.live)
            writer = Task { await write(to: connection) }
          case "partial_transcript":
            partial(event.text ?? "")
          case "committed_transcript":
            let final = event.text?.trimmed ?? ""
            if final.isEmpty {
              if committed { throw APIError.invalidResponse }
              continue
            }
            previewTask?.cancel()
            hypothesis = ""
            displayed = ""
            accepted = [accepted, final].filter { !$0.isEmpty }.joined(separator: " ")
            update(.preview(accepted))
            if committed { return accepted }
          default:
            if event.message_type.contains("error")
              || ["quota_exceeded", "rate_limited"].contains(event.message_type)
            {
              throw APIError.invalidResponse
            }
          }
        }
      } catch {
        if !Task.isCancelled { update(.fallback) }
      }
      return nil
    }
  }

  func append(_ pcm: Data) {
    guard !finished && !stopping else { return }
    if case .dropped = frames.continuation.yield(pcm) { fail() }
  }

  func stop() async -> String? {
    if !finished && !stopping {
      stopping = true
      frames.continuation.finish()
      deadline(.seconds(6))
    }
    return await job?.value
  }

  func cancel() {
    job?.cancel()
    cleanup()
  }

  private func write(to connection: any SpeechSocket) async {
    var first = true
    do {
      for await frame in frames.stream {
        try Task.checkCancellation()
        try await connection.sendText(
          SpeechAPI.chunk(frame, rate: rate, ru: ru, first: first, commit: false))
        first = false
      }
      try Task.checkCancellation()
      committed = true
      let silence = Data(count: rate / 10 * 2)
      try await connection.sendText(
        SpeechAPI.chunk(silence, rate: rate, ru: ru, first: first, commit: true))
    } catch { if !Task.isCancelled { fail() } }
  }

  private func partial(_ text: String) {
    var words = text.split(whereSeparator: \.isWhitespace)
    if words.last?.hasSuffix("-") == true { words.removeLast() }
    guard !words.isEmpty else { return }
    let old = hypothesis.split(whereSeparator: \.isWhitespace)
    let common = zip(old, words).prefix { $0 == $1 }.count
    hypothesis = words.joined(separator: " ")
    publish(words.prefix(common).joined(separator: " "))
    previewTask?.cancel()
    previewTask = Task { [weak self] in
      do { try await Task.sleep(for: .milliseconds(600)) } catch { return }
      guard let self else { return }
      publish(hypothesis)
    }
  }

  private func publish(_ value: String) {
    guard !value.isEmpty, value != displayed, value.count >= displayed.count else { return }
    displayed = value
    update(.preview([accepted, value].filter { !$0.isEmpty }.joined(separator: " ")))
  }

  private func deadline(_ duration: Duration) {
    timeout?.cancel()
    timeout = Task { [weak self] in
      do { try await Task.sleep(for: duration) } catch { return }
      self?.fail()
    }
  }
  private func fail() {
    guard !finished else { return }
    update(.fallback)
    cancel()
  }
  private func cleanup() {
    finished = true
    frames.continuation.finish()
    timeout?.cancel()
    previewTask?.cancel()
    writer?.cancel()
    socket?.close()
    socket = nil
  }
}
