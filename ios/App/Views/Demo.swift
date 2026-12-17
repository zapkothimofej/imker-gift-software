import SwiftUI

struct Demo: View {
  @Environment(\.words) private var t
  @Environment(Navigation.self) private var nav
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.scenePhase) private var phase
  private enum Step { case idle, playing, review, saved }
  @State private var step: Step = .idle
  @State private var count = 0

  private var example: String {
    t(
      "Honigraum aufgesetzt. In einer Woche prüfen, ob die Bienen ihn annehmen.",
      "Поставил магазин. Через неделю проверю, осваивают ли его пчёлы.")
  }

  private var transcript: String {
    switch step {
    case .idle: t("Was hast du heute gemacht?", "Что вы сделали сегодня?")
    case .playing: example.split(separator: " ").prefix(count).joined(separator: " ")
    case .review, .saved: example
    }
  }

  private var action: (String, String) {
    switch step {
    case .idle: ("mic", t("Beispieldiktat starten", "Запустить пример"))
    case .playing: ("next", t("Zum Ergebnis", "К результату"))
    case .review: ("book", t("Im Beispiel speichern", "Сохранить в примере"))
    case .saved: ("repeat", t("Noch einmal abspielen", "Повторить"))
    }
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      DrawerTitle(label: t("So geht eine Durchsicht", "Пример осмотра"), size: 24)
        .padding(.bottom, 14)
      Text(
        t(
          "Wähle dein Volk, sprich deine Beobachtung ein und speichere sie im Journal.",
          "Выберите улей, продиктуйте наблюдения и сохраните их в журнале.")
      )
      .journalText(17).lineSpacing(4).frame(minHeight: 49.3).padding(.bottom, 16)
      VStack(alignment: .leading, spacing: 12) {
        HStack {
          Text(t("Volk 3 · 10. Mai", "Улей 3 · 10 мая")).font(.allo(20, 650)).tracking(-0.6)
          Spacer()
          Image("bee").resizable().frame(width: 28, height: 28).accessibilityHidden(true)
        }.frame(minHeight: 29).padding(.bottom, 2)
        ZStack(alignment: .topLeading) {
          Text(example).hidden().accessibilityHidden(true)
          Text(transcript)
        }.journalText(18).lineSpacing(4).fixedSize(
          horizontal: false, vertical: true)
      }.padding(17).frame(maxWidth: .infinity, minHeight: 174, alignment: .topLeading)
        .overlay { RoundedRectangle(cornerRadius: 20).strokeBorder(line) }.padding(.bottom, 12)
      Button {
        switch step {
        case .idle, .saved:
          count = 1
          step = reduceMotion ? .review : .playing
        case .playing: step = .review
        case .review: step = .saved
        }
      } label: {
        HStack(spacing: 8) {
          Symbol(action.0, 20)
          Text(action.1)
        }
      }.buttonStyle(HoneyButton(size: 16))
      Text(
        step == .saved
          ? t("Beispieleintrag für Volk 3 gespeichert", "Пример сохранён для улья 3")
          : t("Beispiel ohne Mikrofonzugriff", "Пример без доступа к микрофону")
      )
      .journalText(14).foregroundStyle(muted).multilineTextAlignment(.center)
      .frame(maxWidth: .infinity, minHeight: 40.6, alignment: .top).padding(.top, 10).padding(
        .bottom, 14)
      Button(
        nav.settings
          ? t("Zurück zu den Einstellungen", "Вернуться к настройкам") : t("Loslegen", "Начать")
      ) {
        nav.drawer = nil
        if !nav.settings { nav.entryFocusRequest += 1 }
      }.buttonStyle(HoneyButton(dark: true))
    }
    .task(id: step) {
      guard step == .playing else { return }
      let total = example.split(separator: " ").count
      while count < total {
        do { try await Task.sleep(for: .milliseconds(220)) } catch { return }
        guard step == .playing else { return }
        count += 1
      }
      step = .review
    }
    .onChange(of: phase) { if phase != .active && step == .playing { step = .review } }
    .onChange(of: reduceMotion) { if reduceMotion && step == .playing { step = .review } }
  }
}

struct VoiceWave: View {
  let levels: [Double]
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  var body: some View {
    if !reduceMotion {
      HStack(spacing: 29.0 / 8) {
        ForEach(-4...4, id: \.self) { position in
          let strength = levels[abs(position)]
          let amplitude = strength * strength * (1 - 0.85 * pow(Double(position) / 4, 2))
          Capsule().fill(Color(red: 173 / 255, green: 54 / 255, blue: 43 / 255))
            .frame(width: 3, height: 28)
            .animation(.journalEase(0.1)) { $0.scaleEffect(y: 0.1 + 0.9 * amplitude) }
            .animation(.timingCurve(0, 0, 0.58, 1, duration: 0.1)) {
              $0.opacity(0.45 + 0.55 * amplitude)
            }
        }
      }.accessibilityHidden(true)
    }
  }
}
