import AVFoundation
import Foundation

enum SpeechAPI {
  private static let encoder = JSONEncoder()
  private static let decoder = JSONDecoder()

  struct Token: Decodable { let token: String }
  struct Translation: Decodable { let translation: String }
  struct Transcript: Decodable { let text: String }
  struct Chunk: Encodable {
    let message_type = "input_audio_chunk"
    let audio_base_64: Data
    let sample_rate: Int
    let previous_text: String?
    let commit: Bool
  }
  struct Event: Decodable {
    struct Config: Decodable { let model_id: String? }
    let message_type: String
    let text: String?
    let config: Config?
  }

  static func translate(_ text: String, send: (URLRequest) async throws -> Data = API.send)
    async throws -> String
  {
    guard text.hasRussian, text.utf16.count <= 8000 else { throw JournalError.invalid }
    var request = API.post("translate")
    request.httpBody = try encoder.encode(["text": text])
    let data = try await send(request)
    let value = try decoder.decode(Translation.self, from: data).translation.trimmed
    guard !value.isEmpty else { throw APIError.invalidResponse }
    return value
  }

  static func socketURL(rate: Int, ru: Bool, send: (URLRequest) async throws -> Data = API.send)
    async throws -> URL
  {
    guard [8000, 16000, 22050, 24000, 44100, 48000].contains(rate) else {
      throw APIError.invalidResponse
    }
    var request = API.post("scribe-token")
    request.timeoutInterval = 8
    request.setValue(API.origin, forHTTPHeaderField: "Origin")
    request.setValue("live", forHTTPHeaderField: "X-Imker-Dictation")
    let token = try decoder.decode(Token.self, from: await send(request)).token
    var url = URLComponents(string: "wss://api.elevenlabs.io/v1/speech-to-text/realtime")
    url?.queryItems = [
      URLQueryItem(name: "token", value: token),
      URLQueryItem(name: "model_id", value: "scribe_v3_live"),
      URLQueryItem(name: "language_code", value: ru ? "ru" : "de"),
      URLQueryItem(name: "audio_format", value: "pcm_\(rate)"),
      URLQueryItem(name: "commit_strategy", value: "manual"),
    ]
    guard !token.isEmpty, let result = url?.url else { throw APIError.invalidResponse }
    return result
  }

  static func chunk(_ data: Data, rate: Int, ru: Bool, first: Bool, commit: Bool) throws -> String {
    let cue = ru ? "Осмотр улья на пасеке." : "Durchsicht am Bienenstand."
    let chunk = Chunk(
      audio_base_64: data, sample_rate: rate, previous_text: first ? cue : nil, commit: commit)
    return String(decoding: try encoder.encode(chunk), as: UTF8.self)
  }

  static func batch(_ recording: Data, ru: Bool, send: (URLRequest) async throws -> Data = API.send)
    async throws -> String
  {
    guard !recording.isEmpty, recording.count <= 4_000_000 else { throw APIError.invalidResponse }
    let boundary = UUID().uuidString
    var request = API.post("transcribe", type: "multipart/form-data; boundary=" + boundary)
    let language = ru ? "ru" : "de"
    var bytes = Data(
      "--\(boundary)\r\nContent-Disposition: form-data; name=\"language\"\r\n\r\n\(language)\r\n"
        .utf8)
    bytes.append(
      Data(
        "--\(boundary)\r\nContent-Disposition: form-data; name=\"audio\"; filename=\"note.m4a\"\r\nContent-Type: audio/mp4\r\n\r\n"
          .utf8))
    bytes.append(recording)
    bytes.append(Data("\r\n--\(boundary)--\r\n".utf8))
    request.httpBody = bytes
    let transcript = try decoder.decode(Transcript.self, from: await send(request)).text
      .trimmed
    guard !transcript.isEmpty else { throw APIError.invalidResponse }
    return transcript
  }
}

struct VoiceFrame: Sendable {
  let pcm: Data
  let level: Double

  init?(_ buffer: AVAudioPCMBuffer) {
    guard let channel = buffer.floatChannelData?[0], buffer.frameLength > 0 else { return nil }
    let count = Int(buffer.frameLength)
    var pcmData = Data(count: count * 2)
    var sum: Float = 0
    let stride = buffer.stride
    pcmData.withUnsafeMutableBytes { raw in
      let dst = raw.bindMemory(to: Int16.self)
      for i in 0..<count {
        let value = max(-1, min(1, channel[i * stride]))
        sum += value * value
        dst[i] = Int16(value * 32767).littleEndian
      }
    }
    pcm = pcmData
    level = min(1, max(0, (10 * log10(Double(sum) / Double(count)) + 50) / 38))
  }
}

enum AudioFile {
  // The uncompressed recording stays in memory. An AAC file is needed only for a retry.
  @concurrent static func compress(_ pcm: Data, rate: Int) async throws -> Data {
    guard !pcm.isEmpty, pcm.count.isMultiple(of: 2), rate > 0 else {
      throw APIError.invalidResponse
    }
    let url = FileManager.default.temporaryDirectory.appendingPathComponent(
      UUID().uuidString + ".m4a")
    defer { try? FileManager.default.removeItem(at: url) }
    try autoreleasepool {
      let file = try AVAudioFile(
        forWriting: url,
        settings: [
          AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: Double(rate),
          AVNumberOfChannelsKey: 1, AVEncoderBitRateKey: min(64000, rate * 2),
        ])
      guard let buffer = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: 4096),
        let output = buffer.floatChannelData?[0]
      else { throw APIError.invalidResponse }
      try pcm.withUnsafeBytes { raw in
        let samples = raw.bindMemory(to: Int16.self)
        for start in stride(from: 0, to: samples.count, by: 4096) {
          try Task.checkCancellation()
          let count = min(4096, samples.count - start)
          buffer.frameLength = AVAudioFrameCount(count)
          for i in 0..<count { output[i] = Float(Int16(littleEndian: samples[start + i])) / 32768 }
          try file.write(from: buffer)
        }
      }
    }
    return try Data(contentsOf: url)
  }
}
