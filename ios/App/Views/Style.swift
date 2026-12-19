import SwiftUI

extension EnvironmentValues {
  @Entry var journalWidth: CGFloat = 402
  @Entry var words = Words(ru: false)
}

extension Color {
  fileprivate static func journal(_ light: Int, _ dark: Int) -> Color {
    Color(
      uiColor: UIColor { traits in
        let value = traits.userInterfaceStyle == .dark ? dark : light
        return UIColor(
          red: CGFloat(value >> 16) / 255, green: CGFloat((value >> 8) & 255) / 255,
          blue: CGFloat(value & 255) / 255, alpha: 1)
      })
  }
}
let paper = Color.journal(0xfaf7ef, 0x191612)
let ink = Color.journal(0x392616, 0xfff3de)
let line = Color.journal(0xe5dfd1, 0x504639)
let surface = Color.journal(0xfffefa, 0x302a23)
let cream = Color.journal(0xfff0c9, 0x493516)
let ochre = Color.journal(0xa44c0b, 0xffbf70)
let leaf = Color.journal(0x3e6444, 0xa7d6a5)
let honey = Color(red: 1, green: 0.754, blue: 0.266)
let darkInk = Color.journal(0x392616, 0x392616)
let muted = Color.journal(0x6a6154, 0xc9bcaa)
let accent = Color.journal(0x945b05, 0xffbf70)
let rust = Color.journal(0xad362b, 0xff998c)
let beige = Color.journal(0xeeeae0, 0x373029)
let fieldLine = Color.journal(0xd5c6ad, 0x87755e)
let inactive = Color.journal(0xe9e8e2, 0x39342d)
// The web journal inherits -0.012em from its 16px body. Form controls
// reset tracking, while headings use em units relative to their own size.
enum JournalType {
  static let bodySpacing: CGFloat = -0.012 * 16
}

private struct JournalTitle: ViewModifier {
  @Environment(\.journalWidth) private var width
  let settings: Bool
  func body(content: Content) -> some View {
    let size = settings ? min(30, max(22, width * 0.068)) : min(36, max(28, width * 0.085))
    content.font(.allo(size, 640)).tracking(-0.043 * size).frame(minHeight: 1.14 * size)
  }
}

extension View {
  func journalTitle(settings: Bool = false) -> some View {
    modifier(JournalTitle(settings: settings))
  }
  func journalHeading(_ size: CGFloat = 24, weight: Int = 640) -> some View {
    font(.allo(size, weight)).tracking(-0.035 * size).frame(minHeight: 1.2 * size)
  }
  func journalText(_ size: CGFloat, _ weight: Int = 400) -> some View {
    font(.allo(size, weight)).tracking(JournalType.bodySpacing)
  }
}

extension Font {
  private struct AlloKey: Hashable {
    let halfPoints: Int
    let weight: Int
    let tabular: Bool
    let category: UIContentSizeCategory
  }
  @MainActor private static var alloCache: [AlloKey: Font] = [:]

  @MainActor static func allo(_ size: CGFloat, _ weight: Int = 400, tabular: Bool = false) -> Font {
    let category = UITraitCollection.current.preferredContentSizeCategory
    let key = AlloKey(
      halfPoints: Int((size * 2).rounded()), weight: weight, tabular: tabular, category: category)
    if let cached = alloCache[key] { return cached }
    var descriptor = UIFontDescriptor(fontAttributes: [
      .name: "AlloVariable-Regular",
      UIFontDescriptor.AttributeName(rawValue: kCTFontVariationAttribute as String): [
        0x7767_6874: weight, 0x524F_4E44: 50, 0x6F70_737A: min(32, size),
      ],
    ])
    if tabular {
      descriptor = descriptor.addingAttributes([
        .featureSettings: [
          [
            UIFontDescriptor.FeatureKey.type: kNumberSpacingType,
            UIFontDescriptor.FeatureKey.selector: kMonospacedNumbersSelector,
          ]
        ]
      ])
    }
    let font = Font(
      UIFontMetrics.default.scaledFont(for: UIFont(descriptor: descriptor, size: size)))
    if alloCache.count > 256 { alloCache.removeAll(keepingCapacity: true) }
    alloCache[key] = font
    return font
  }
}
struct Symbol: View {
  let name: String
  var size: CGFloat
  nonisolated init(_ name: String, _ size: CGFloat = 22) {
    self.name = name
    self.size = size
  }
  var body: some View {
    Image("web-" + name).renderingMode(.template).resizable().frame(width: size, height: size)
      .accessibilityHidden(true)
  }
}

extension Animation {
  static func journalEase(_ duration: Double) -> Animation {
    .timingCurve(0.23, 1, 0.32, 1, duration: duration)
  }
}

struct HoneyButton: ButtonStyle {
  var destructive = false
  var dark = false
  var size: CGFloat = 17
  var height: CGFloat = 54
  @Environment(\.isEnabled) private var enabled
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  func makeBody(configuration: Configuration) -> some View {
    configuration.label.font(.allo(size, 650))
      .frame(maxWidth: .infinity, minHeight: height)
      .foregroundStyle(enabled ? (destructive ? Color.white : dark ? surface : darkInk) : muted)
      .background(
        enabled
          ? (destructive
            ? Color(red: 173 / 255, green: 54 / 255, blue: 43 / 255) : dark ? ink : honey)
          : inactive, in: .rect(cornerRadius: 17)
      )
      .animation(
        reduceMotion ? nil : .timingCurve(0.25, 0.1, 0.25, 1, duration: 0.18), value: enabled
      )
      .animation(.journalEase(0.12)) { button in
        button.opacity(configuration.isPressed && reduceMotion ? 0.85 : 1)
          .scaleEffect(configuration.isPressed && !reduceMotion ? 0.97 : 1)
      }
  }
}

extension View {
  func card(selected: Bool = false, radius: CGFloat = 20) -> some View {
    background(selected ? cream : surface, in: .rect(cornerRadius: radius))
      .overlay {
        RoundedRectangle(cornerRadius: radius).strokeBorder(
          selected ? honey : line, lineWidth: 1
        ).allowsHitTesting(false)
      }
  }
  func errorAlert(_ message: Binding<String?>, _ words: Words) -> some View {
    alert(
      words("Hinweis", "Внимание"),
      isPresented: Binding(
        get: { message.wrappedValue != nil }, set: { if !$0 { message.wrappedValue = nil } })
    ) {
      Button("OK") { message.wrappedValue = nil }
    } message: {
      Text(message.wrappedValue ?? "")
    }
  }
}

extension Words {
  var close: String { self("Schließen", "Закрыть") }
  var cancel: String { self("Abbrechen", "Отмена") }
  var save: String { self("Speichern", "Сохранить") }
  var done: String { self("Erledigt", "Сделано") }
  var next: String { self("Nächste Durchsicht", "Следующий осмотр") }
  var trash: String { self("Papierkorb", "Корзина") }
  var settings: String { self("Einstellungen", "Настройки") }
  var archive: String { self("Archiv", "Архив") }
  var history: String { self("Journal", "Журнал") }
  var inspection: String { self("Durchsicht", "Осмотр") }
  var hives: String { self("Völker", "Пасека") }
  var account: String { self("Mein Konto", "Мой аккаунт") }
  var newEntry: String { self("Neuer Eintrag", "Новая запись") }
  var resume: String { self("Entwurf fortsetzen", "Продолжить черновик") }

  func problem(_ error: Error) -> String {
    switch error {
    case JournalError.changed:
      self(
        "Der Eintrag oder das Volk wurde inzwischen geändert. Öffne die aktuelle Fassung.",
        "Запись или улей изменились. Откройте актуальную версию.")
    case JournalError.duplicate:
      self("Dieses Volk gibt es bereits.", "Улей с таким названием уже есть.")
    case JournalError.invalid:
      self("Die Daten sind unvollständig oder ungültig.", "Данные неполные или недействительны.")
    case JournalError.large:
      self(
        "Das Journal ist zu groß. Sichere deine Daten.",
        "Дневник слишком большой. Сохраните резервную копию.")
    case JournalError.missingPhoto, JournalError.invalidPhoto:
      self(
        "Foto konnte nicht geladen werden. Bitte wähle es erneut aus.",
        "Не удалось загрузить фото. Выберите его ещё раз.")
    case JournalError.locked:
      self(
        "Zum Schutz der Daten ist das Schreiben deaktiviert.", "Запись отключена для защиты данных."
      )
    default:
      self(
        "Speichern fehlgeschlagen. Prüfe den freien Speicher und versuche es erneut.",
        "Не удалось сохранить. Проверьте свободное место и повторите попытку.")
    }
  }

  func syncStatus(_ issue: SyncIssue?) -> String {
    switch issue {
    case .access: self("Melde dich für den Abgleich erneut an.", "Войдите снова для синхронизации.")
    case .storage: self("Zu wenig Speicher auf dem Gerät.", "На устройстве недостаточно места.")
    case .offline:
      self(
        "Offline. Der Abgleich wird bei Verbindung fortgesetzt.",
        "Нет сети. Синхронизация продолжится при подключении.")
    case .large:
      self(
        "Das Journal ist größer als 4 MB. Bitte sichere deine Daten.",
        "Дневник больше 4 МБ. Создайте резервную копию.")
    case .conflict:
      self(
        "Die Daten stimmen nicht überein. Sichere zuerst dein Journal.",
        "Версии расходятся. Сначала сохраните резервную копию.")
    case .photos:
      self(
        "Einige Fotos fehlen noch. Der Abgleich wird wiederholt.",
        "Не все фотографии загружены. Повторим синхронизацию.")
    case .unavailable:
      self(
        "Konto nicht erreichbar. Bitte versuche es erneut.",
        "Аккаунт недоступен. Повторите попытку.")
    case nil: self("Synchronisiert", "Синхронизировано")
    }
  }
}

struct BookFilter: View {
  let options: [String]
  let selected: Int
  let change: (Int) -> Void
  var body: some View {
    ViewThatFits(in: .horizontal) {
      choices
      ScrollView(.horizontal, showsIndicators: false) {
        choices.fixedSize(horizontal: true, vertical: false)
      }
    }
    .padding(4).background(beige, in: .rect(cornerRadius: 17))
  }
  private var choices: some View {
    HStack(spacing: 2) {
      ForEach(options.indices, id: \.self) { i in
        Button {
          change(i)
        } label: {
          Text(options[i]).font(.allo(15, 600)).lineLimit(1).fixedSize(
            horizontal: true, vertical: false
          )
          .foregroundStyle(selected == i ? ink : muted)
          .padding(.horizontal, 10).frame(maxWidth: .infinity, minHeight: 44)
          .background(selected == i ? surface : Color.clear, in: .rect(cornerRadius: 13))
        }.accessibilityAddTraits(i == selected ? .isSelected : [])
      }
    }
  }
}
