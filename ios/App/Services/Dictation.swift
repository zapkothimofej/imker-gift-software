import AVFoundation
import SwiftUI

@MainActor @Observable final class Dictation {
  enum Phase { case waiting, recording, transcribing }
  enum Link { case connecting, live, batch }
  private(set) var phase: Phase?
  private(set) var field: EntryField?
  private(set) var connection = Link.connecting
  private(set) var seconds = 0
  private(set) var levels = [Double](repeating: 0, count: 5)
  private(set) var preview = ""
  var message: String?
  var busy: Bool { phase != nil }

  @ObservationIgnored private var clip = Data()
  @ObservationIgnored private var rate = 0
  @ObservationIgnored private var completion: ((String) -> Void)?
  @ObservationIgnored private var engine: AVAudioEngine?
  @ObservationIgnored private var stream: AsyncStream<VoiceFrame>.Continuation?
  @ObservationIgnored private var reader: Task<Void, Never>?
  @ObservationIgnored private var timer: Task<Void, Never>?
  @ObservationIgnored private var session: LiveScribe?
  @ObservationIgnored private var work: Task<Void, Never>?
  @ObservationIgnored private var ru = false
  @ObservationIgnored private var t = Words(ru: false)

  func start(field: EntryField, ru: Bool, words: Words, completion: @escaping (String) -> Void) {
    guard !busy else { return }
    self.field = field
    self.ru = ru
    self.completion = completion
    t = words
    message = nil
    seconds = 0
    levels = Array(repeating: 0, count: 5)
    phase = .waiting
    connection = .connecting
    work = Task {
      let allowed = await AVAudioApplication.requestRecordPermission()
      guard !Task.isCancelled else { return }
      guard allowed else {
        message = t(
          "Kein Mikrofonzugriff. Erlaube ihn in den Einstellungen oder tippe deinen Text ein.",
          "Нет доступа к микрофону. Разрешите его в настройках или введите текст.")
        finish("")
        return
      }
      do { try record() } catch {
        message = t(
          "Aufnahme nicht möglich. Prüfe das Mikrofon oder tippe deinen Text ein.",
          "Не удалось начать запись. Проверьте микрофон или введите текст.")
        finish("")
      }
    }
  }

  private func record() throws {
    let audio = AVAudioSession.sharedInstance()
    try audio.setCategory(.record, mode: .measurement, options: [.allowBluetoothHFP])
    try audio.setActive(true)
    let engine = AVAudioEngine()
    let node = engine.inputNode
    let format = node.outputFormat(forBus: 0)
    guard format.sampleRate > 0, format.channelCount > 0, format.commonFormat == .pcmFormatFloat32
    else { throw APIError.invalidResponse }
    let frames = AsyncStream<VoiceFrame>.makeStream()
    try Self.attach(node, format: format, frames: frames.continuation)
    self.engine = engine
    stream = frames.continuation
    engine.prepare()
    try engine.start()
    rate = Int(format.sampleRate)
    let live = LiveScribe(rate: rate, ru: ru) { [weak self] update in
      switch update {
      case .preview(let value): self?.preview = value
      case .fallback: self?.connection = .batch
      case .live: self?.connection = .live
      }
    }
    session = live
    live.start()
    phase = .recording
    reader = Task { [weak self] in
      for await frame in frames.stream {
        guard let self, !Task.isCancelled else { break }
        self.clip.append(frame.pcm)
        live.append(frame.pcm)
        self.levels = [frame.level] + self.levels.prefix(4)
      }
    }
    let instant = ContinuousClock.now
    timer = Task { [weak self] in
      while !Task.isCancelled {
        do { try await Task.sleep(for: .milliseconds(250)) } catch { break }
        guard let self else { return }
        let elapsed = Int(instant.duration(to: .now).components.seconds)
        if elapsed != self.seconds { self.seconds = elapsed }
        if elapsed >= 180 || !engine.isRunning {
          self.stop()
          return
        }
      }
    }
  }

  // The audio render callback must never inherit main-actor isolation.
  nonisolated private static func attach(
    _ node: AVAudioInputNode, format: AVAudioFormat, frames: AsyncStream<VoiceFrame>.Continuation
  ) throws {
    let size = AVAudioFrameCount(format.sampleRate / 10)
    if #available(iOS 27, *) {
      try node.installAudioTap(onBus: 0, bufferSize: size, format: format) { buffer, _ in
        if let frame = VoiceFrame(AVAudioPCMBuffer(copying: buffer)) { frames.yield(frame) }
      }
    } else {
      node.installTap(onBus: 0, bufferSize: size, format: format) { @Sendable buffer, _ in
        if let frame = VoiceFrame(buffer) { frames.yield(frame) }
      }
    }
  }

  func stop() {
    guard phase == .recording else { return }
    phase = .transcribing
    releaseMicrophone()
    work = Task {
      await reader?.value
      guard !Task.isCancelled else { return }
      let final = await session?.stop()
      guard !Task.isCancelled else { return }
      if let final, !final.isEmpty {
        finish(final)
        return
      }
      do {
        let audio = try await AudioFile.compress(clip, rate: rate)
        try Task.checkCancellation()
        let text = try await SpeechAPI.batch(audio, ru: ru)
        guard !Task.isCancelled else { return }
        finish(text)
      } catch {
        guard !Task.isCancelled else { return }
        if !preview.isEmpty {
          message = t(
            "Nur teilweise erkannt. Bitte prüfe den Text.",
            "Запись распознана не полностью. Проверьте текст.")
        } else if case APIError.status(429) = error {
          message = t(
            "Zu viele Aufnahmen. Versuche es in einer Minute erneut.",
            "Слишком много записей. Попробуйте через минуту.")
        } else {
          message = t(
            "Sprache nicht erkannt. Prüfe die Verbindung oder tippe deinen Text ein.",
            "Не удалось распознать речь. Проверьте соединение или введите текст.")
        }
        finish(preview)
      }
    }
  }

  func cancel() {
    guard busy else { return }
    work?.cancel()
    finish(preview)
  }

  private func releaseMicrophone() {
    timer?.cancel()
    timer = nil
    if let engine {
      engine.stop()
      engine.inputNode.removeTap(onBus: 0)
    }
    stream?.finish()
    stream = nil
    self.engine = nil
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }

  private func finish(_ transcript: String) {
    releaseMicrophone()
    reader?.cancel()
    reader = nil
    session?.cancel()
    session = nil
    clip = Data()
    if !transcript.isEmpty { completion?(transcript) }
    preview = ""
    completion = nil
    phase = nil
    field = nil
    work = nil
  }
}
