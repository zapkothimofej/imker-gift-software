import SwiftUI

struct Translation: View {
  let texts: [String]
  var willTranslate: () -> Void = {}
  @Environment(\.words) private var t
  @State private var confirm = false
  @State private var loading = false
  @State private var result: [String]?
  @State private var visible = false
  @State private var error: String?
  @State private var task: Task<Void, Never>?

  var body: some View {
    if texts.contains(where: \.hasRussian) {
      VStack(alignment: .leading, spacing: 6) {
        if texts.count > 1 { line.frame(height: 1).padding(.top, 10) }
        Button {
          willTranslate()
          if result != nil { visible.toggle() } else { confirm = true }
        } label: {
          Text(
            loading
              ? t("Übersetze…", "Перевод…")
              : visible
                ? t("Übersetzung ausblenden", "Скрыть перевод")
                : t("Auf Deutsch übersetzen", "На немецкий")
          )
          .font(.allo(15, texts.count > 1 ? 550 : 600))
          .foregroundStyle(texts.count > 1 ? muted : leaf)
          .frame(minHeight: 44)
        }.buttonStyle(.plain).disabled(loading)
        if let result, visible {
          ForEach(result.indices, id: \.self) { i in
            if !result[i].isEmpty {
              VStack(alignment: .leading, spacing: 4) {
                if texts.count > 1 {
                  Text(i == 0 ? "Erledigt" : "Nächste Durchsicht").font(.caption.bold())
                }
                Text(result[i]).font(.allo(16)).textSelection(.enabled).fixedSize(
                  horizontal: false, vertical: true)
              }.frame(maxWidth: .infinity, alignment: .leading).padding(12)
                .background(cream, in: .rect(cornerRadius: 12)).environment(
                  \.locale, Locale(identifier: "de_DE"))
            }
          }
        }
        if let error { Text(error).font(.footnote).foregroundStyle(.red) }
      }
      .alert(t("Ins Deutsche übersetzen?", "Перевести на немецкий?"), isPresented: $confirm) {
        Button(t.cancel, role: .cancel) {}
        if !tooLong { Button(t("Übersetzen", "Перевести"), action: translate) }
      } message: {
        Text(
          tooLong
            ? t("Maximal 8.000 Zeichen pro Feld.", "Максимум 8000 символов в каждом поле.")
            : t(
              "Nur die Felder mit russischem Text werden über Vercel AI Gateway an OpenAI gesendet. Das Original bleibt unverändert.",
              "Только поля с русским текстом будут отправлены в OpenAI через Vercel AI Gateway. Оригинал сохранится без изменений."
            ))
      }
      .onChange(of: texts) { reset() }
      .onDisappear { reset() }
    }
  }

  private var tooLong: Bool { texts.contains { $0.hasRussian && $0.utf16.count > 8000 } }
  private func reset() {
    task?.cancel()
    task = nil
    loading = false
    visible = false
    confirm = false
    result = nil
    error = nil
  }
  private func translate() {
    loading = true
    error = nil
    task = Task {
      do {
        var fields = [String]()
        for field in texts {
          try Task.checkCancellation()
          fields.append(field.hasRussian ? try await SpeechAPI.translate(field) : "")
        }
        try Task.checkCancellation()
        result = fields
        visible = true
      } catch {
        guard !Task.isCancelled else { return }
        if case APIError.status(429) = error {
          self.error = t("Bitte in einer Minute erneut versuchen.", "Повторите через минуту.")
        } else {
          self.error = t(
            "Übersetzung nicht verfügbar. Bitte erneut versuchen.",
            "Перевод недоступен. Попробуйте ещё раз.")
        }
      }
      loading = false
    }
  }
}
