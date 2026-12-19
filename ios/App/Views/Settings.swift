import ClerkKit
import ClerkKitUI
import SwiftUI

struct PageTitle: View {
  let label: String
  let back: () -> Void
  @Environment(\.words) private var t
  var body: some View {
    HStack(spacing: 0) {
      Button(action: back) {
        Symbol("back", 24).frame(width: 44, height: 44).contentShape(Rectangle())
      }
      .accessibilityLabel(t("Zurück", "Назад"))
      Text(label).journalTitle(settings: true).frame(maxWidth: .infinity)
        .multilineTextAlignment(.center).accessibilityAddTraits(.isHeader)
      Color.clear.frame(width: 44, height: 1)
    }.padding(.top, 18).padding(.bottom, 24)
  }
}

struct Settings: View {
  @Environment(Navigation.self) private var nav
  @Environment(\.words) private var t
  @AppStorage("ru") private var ru = false
  @AppStorage("speech.ru") private var speech = false
  @State private var path: [String]

  init(openAccount: Bool) { _path = State(initialValue: openAccount ? ["account"] : []) }

  var body: some View {
    NavigationStack(path: $path) {
      ScrollView {
        VStack(alignment: .leading, spacing: 0) {
          PageTitle(label: t.settings) { nav.settings = false }
          NavigationLink(value: "account") {
            HStack(spacing: 12) {
              Symbol("person", 24)
              VStack(alignment: .leading, spacing: 3) {
                Text(t("Konto", "Аккаунт")).font(.allo(18, 600))
                Text(t("Daten und Sicherungen", "Данные и резервные копии")).font(.allo(15, 450))
                  .foregroundStyle(muted)
              }
              Spacer(minLength: 0)
              Symbol("next", 20).foregroundStyle(muted)
            }.padding(.horizontal, 17).frame(minHeight: 78).card()
          }
          section(t("Allgemein", "Общие"))
          VStack(spacing: 0) {
            language(t("Sprache / Язык", "Язык / Sprache"), selection: $ru)
            Divider()
            language(t("Diktiersprache", "Язык диктовки"), selection: $speech)
          }.padding(.horizontal, 17).padding(.vertical, 1).card()
          section(t("Hilfe", "Помощь"))
          VStack(spacing: 0) {
            NavigationLink {
              Privacy()
            } label: {
              BookRow(icon: "person", text: t("Deine Daten im Logbuch", "Ваши данные в дневнике"))
            }
            Divider()
            Button {
              nav.drawer = .demo
            } label: {
              BookRow(icon: "play", text: t("Durchsicht ausprobieren", "Пример осмотра"))
            }
          }.padding(.horizontal, 17).padding(.vertical, 1).card()
        }.padding(.horizontal, 22).padding(.bottom, 32)
      }.background(paper).toolbar(.hidden, for: .navigationBar)
        .navigationDestination(for: String.self) { _ in Account() }
    }.buttonStyle(.plain).foregroundStyle(ink).font(.allo(16))
  }

  private func section(_ text: String) -> some View {
    Text(text).journalHeading(21).padding(.leading, 14).padding(.top, 24).padding(
      .bottom, 8)
  }
  private func language(_ title: String, selection: Binding<Bool>) -> some View {
    Menu {
      Picker(title, selection: selection) {
        Text("Deutsch").tag(false)
        Text("Русский").tag(true)
      }
    } label: {
      HStack(spacing: 8) {
        Text(title).journalText(17, 525).multilineTextAlignment(.leading)
        Spacer(minLength: 0)
        Text(selection.wrappedValue ? "Русский" : "Deutsch").font(.allo(17, 525)).foregroundStyle(
          muted)
        Symbol("down", 17).foregroundStyle(muted)
      }.frame(minHeight: 56).contentShape(Rectangle())
    }
  }
}

struct BookRow: View {
  let icon: String
  let text: String
  var body: some View {
    HStack(spacing: 12) {
      Symbol(icon, 19).foregroundStyle(accent)
      Text(text).font(.allo(17, 525)).multilineTextAlignment(.leading)
      Spacer(minLength: 0)
    }.frame(maxWidth: .infinity, minHeight: 50).contentShape(Rectangle())
  }
}

struct SyncLabel: View {
  @Environment(\.words) var t
  @Environment(Store.self) var store
  var body: some View {
    let waiting = store.syncing || store.pending && store.issue == nil
    Label(
      waiting ? t("Abgleich läuft …", "Синхронизация …") : t.syncStatus(store.issue),
      systemImage: waiting
        ? "arrow.triangle.2.circlepath"
        : store.issue == nil ? "checkmark.icloud" : "exclamationmark.icloud"
    )
    .journalText(15).foregroundStyle(waiting || store.issue != nil ? ochre : leaf)
  }
}

struct Account: View {
  @Environment(\.words) private var t
  @Environment(Store.self) private var store
  @Environment(Clerk.self) private var clerk
  @AppStorage("dictation.elevenlabs") private var accepted = false
  @State private var login = false
  var body: some View {
    BackupForm {
      VStack(alignment: .leading, spacing: 8) {
        Text(store.account == nil ? t("Lokales Journal", "Локальный дневник") : t.account).font(
          .allo(22, 650)
        ).tracking(-0.7)
        if store.account == nil {
          Text(
            t(
              "Beim ersten Anmelden werden Einträge und Fotos bei eindeutiger Zuordnung ins Konto kopiert. Das Original bleibt auf diesem iPhone.",
              "При первом входе записи и фото копируются в аккаунт, если он однозначно определён. Оригинал остаётся на iPhone."
            )
          ).foregroundStyle(muted).lineSpacing(4)
          Button {
            login = true
          } label: {
            HStack(spacing: 12) {
              Text(t("Anmelden", "Войти"))
              Symbol("next", 18)
            }
          }.buttonStyle(HoneyButton(size: 18, height: 48)).padding(.top, 9)
        } else {
          Text(clerk.user?.primaryEmailAddress?.emailAddress ?? "").textSelection(.enabled)
          SyncLabel()
          Button {
            Task { await store.refresh(clerk) }
          } label: {
            Label(
              t("Jetzt synchronisieren", "Синхронизировать"),
              systemImage: "arrow.triangle.2.circlepath")
          }.disabled(store.syncing)
          #if DEBUG
            if let api = store.client(clerk) {
              PremiumTest(api: api).id(api.account)
            }
          #endif
          SignOutButton(pending: store.pending)
          DeleteAccount().id(store.account)
        }
        if accepted {
          Button(t("Diktierzustimmung widerrufen", "Отозвать согласие на диктовку")) { accepted = false }
        }
      }.frame(maxWidth: .infinity, alignment: .leading).padding(17).card()
    }
    .toolbar(.hidden, for: .navigationBar)
    .scrollContentBackground(.hidden).background(paper)
    .sheet(isPresented: $login) { AuthView().environment(clerk) }
  }
}

struct SignOutButton: View {
  let pending: Bool
  @Environment(Clerk.self) private var clerk
  @Environment(\.words) private var t
  @State private var confirm = false
  @State private var busy = false
  @State private var error: String?
  var body: some View {
    Button(role: .destructive) {
      if pending { confirm = true } else { logout() }
    } label: {
      Label(t("Abmelden", "Выйти"), systemImage: "rectangle.portrait.and.arrow.right")
    }.disabled(busy)
      .confirmationDialog(
        t("Jetzt abmelden?", "Выйти сейчас?"), isPresented: $confirm, titleVisibility: .visible
      ) {
        Button(t("Trotzdem abmelden", "Всё равно выйти"), role: .destructive) { logout() }
        Button(t.cancel, role: .cancel) {}
      } message: {
        Text(
          t(
            "Ungesendete Änderungen bleiben auf diesem iPhone. Sie werden bei der nächsten Anmeldung mit demselben Konto abgeglichen.",
            "Неотправленные изменения останутся на этом iPhone до следующего входа в тот же аккаунт."
          ))
      }
      .errorAlert($error, t)
  }

  private func logout() {
    busy = true
    Task {
      defer { busy = false }
      do { try await clerk.auth.signOut() } catch {
        self.error = t(
          "Abmeldung fehlgeschlagen. Prüfe deine Verbindung.",
          "Не удалось выйти. Проверьте подключение.")
      }
    }
  }
}

struct Recovery: View {
  @Environment(Store.self) private var store
  @Environment(\.words) private var t
  @Environment(Clerk.self) private var clerk
  @State private var original: BackupFile?
  @State private var message: String?
  var body: some View {
    ScrollView {
      VStack(spacing: 20) {
        Image("apiary").resizable().scaledToFit().frame(width: 145).accessibilityHidden(true)
        if store.failed || store.issue != nil {
          Text(t("Journal konnte nicht geöffnet werden", "Не удалось открыть дневник")).font(
            .title2.bold())
          Text(
            store.failed
              ? t(
                "Zum Schutz der Originaldaten ist das Speichern deaktiviert.",
                "Запись отключена для защиты исходных данных.") : t.syncStatus(store.issue))
          if store.failed {
            Button(t("Originaldatei sichern", "Сохранить исходный файл")) {
              do { original = BackupFile(data: try Data(contentsOf: store.files.file)) } catch {
                message = t("Datei nicht lesbar.", "Не удалось прочитать файл.")
              }
            }
          }
          Button(t("Erneut versuchen", "Повторить")) {
            if store.failed { store.load() }
            Task { await store.refresh(clerk) }
          }.buttonStyle(HoneyButton()).disabled(store.syncing)
          if store.account != nil { SignOutButton(pending: store.pending) }
        } else {
          LoadingBee()
        }
      }.padding(28).multilineTextAlignment(.center)
    }.exportBackup($original, error: $message, t: t).errorAlert($message, t)
  }
}

private struct DeleteAccount: View {
  @Environment(Clerk.self) private var clerk
  @Environment(Store.self) private var store
  @Environment(\.words) private var t
  @State private var confirm = false
  @State private var busy = false
  @State private var problem: String?
  private struct Result: Decodable { let deleted: Bool }

  var body: some View {
    Button(t("Konto löschen", "Удалить аккаунт"), role: .destructive) { confirm = true }
      .disabled(busy || store.syncing)
      .alert(t("Konto endgültig löschen?", "Удалить аккаунт навсегда?"), isPresented: $confirm) {
        Button(t.cancel, role: .cancel) {}
        Button(t("Endgültig löschen", "Удалить навсегда"), role: .destructive) {
          guard let api = store.client(clerk) else { return }
          busy = true
          Task {
            defer { busy = false }
            do {
              let result: Result = try await api.call(.init(action: "delete-account-permanently"))
              guard result.deleted else { throw APIError.invalidResponse }
            } catch {
              problem = t("Löschung nicht bestätigt. Prüfe deine Verbindung.", "Удаление не подтверждено. Проверьте соединение.")
              return
            }
            if clerk.user?.id == api.account {
              do { try await clerk.auth.signOut() } catch {
                problem = t("Konto gelöscht. Bitte melde dich ab.", "Аккаунт удалён. Выйдите из приложения.")
              }
            }
          }
        }
      } message: {
        Text(t("Dein Konto, Journal, Fotos, Sicherungen und Zuchtdaten auf dem Server werden unwiderruflich gelöscht. Lokale Kopien und Exporte bleiben auf deinen Geräten. Sichere wichtige Daten vorher.",
               "Аккаунт, дневник, фото, резервные копии и данные селекции на сервере будут удалены навсегда. Локальные копии и экспорт останутся на устройствах. Сохраните важные данные заранее."))
      }.errorAlert($problem, t)
  }
}

struct Privacy: View {
  @Environment(\.words) private var t
  var body: some View {
    List {
      Link(t("Datenschutzerklärung", "Политика конфиденциальности"), destination: URL(string: "https://imker.thimofej.de/daten")!)
      Section(t("Journal und Konto", "Дневник и аккаунт")) {
        Text(
          t(
            "Einträge, Fotos und Entwürfe liegen auf diesem iPhone. Die Anmeldung läuft über Clerk. Angemeldete Journale werden über Vercel mit Supabase abgeglichen. Bis zu 20 Journalstände bleiben dort erhalten. Entwürfe bleiben lokal, auch nach der Abmeldung.",
            "Записи, фотографии и черновики хранятся на iPhone. Входом управляет Clerk. Дневник аккаунта синхронизируется через Vercel с Supabase. На сервере сохраняется до 20 версий. Черновики остаются на устройстве даже после выхода."
          ))
        Text(
          t(
            "Auch nach dem Abmelden bleibt die Kontokopie auf dem Gerät. Sie wird beim nächsten Anmelden mit demselben Konto wieder geöffnet. Eine JSON-Sicherung enthält Text und Standortverläufe im Klartext, aber keine Bilddateien.",
            "После выхода копия остаётся на устройстве и открывается при следующем входе в тот же аккаунт. Файл JSON содержит незашифрованные записи и историю местоположений без изображений."
          ))
      }
      Section(t("Standorte", "Места пасеки")) {
        Text(
          t(
            "Die App fragt GPS nur auf deinen Wunsch ab. Die Adresseingabe ab drei Zeichen, Karten und Routen nutzen Apple Karten. Standorte und frühere Zuordnungen bleiben im Journal.",
            "GPS используется только по запросу. Адреса от трёх символов, карты и маршруты обрабатываются в Картах Apple. История перемещений сохраняется в дневнике."
          ))
      }
      Section(t("Diktat und Übersetzung", "Диктовка и перевод")) {
        Text(
          t(
            "Über die Mikrofontaste geht Ton zur Texterkennung an ElevenLabs. Nur der Text kommt ins Journal. Die Übersetzung sendet erst nach deiner Bestätigung russischen Text über Vercel AI Gateway an OpenAI. Die deutsche Ansicht wird nicht gespeichert.",
            "При нажатии на микрофон звук передаётся в ElevenLabs для распознавания речи. В дневник попадает только текст. Для перевода русский текст отправляется через Vercel AI Gateway в OpenAI только после подтверждения. Перевод не сохраняется."
          ))
      }
      Section(t("Konto löschen lassen", "Удаление аккаунта")) {
        Text(
          t(
            "Wähle Einstellungen → Konto → Konto löschen. Bei Problemen erreichst du uns per E-Mail. Die lokalen Kopien und Sicherungen bleiben erhalten.",
            "Выберите Настройки → Аккаунт → Удалить аккаунт. Если нужна помощь, напишите нам. Местные копии останутся на устройстве."
          ))
        Link("imkerlogbuch@gmail.com", destination: URL(string: "mailto:imkerlogbuch@gmail.com")!)
      }
    }.navigationTitle(t("Deine Daten", "Ваши данные")).scrollContentBackground(.hidden).background(
      paper)
  }
}

#if DEBUG
  import RevenueCat

  private struct PremiumTest: View {
    private struct Status: Decodable {
      let key, customer: String
      let active: Bool
      let cancelled: Bool?
    }

    let api: JournalAPI
    @Environment(\.words) private var t
    @State private var plans: [RevenueCat.Package] = []
    @State private var message = ""
    @State private var busy = false
    @State private var loaded = false
    @MainActor private static var inFlight = false

    var body: some View {
      VStack(alignment: .leading, spacing: 10) {
        Button {
          run()
        } label: {
          if busy {
            ProgressView()
          } else {
            Text(loaded ? t("Testabo aktualisieren", "Обновить статус подписки")
              : t("Premium testen · kostenlos", "Проверить Premium бесплатно"))
          }
        }
        if !message.isEmpty { Text(message).foregroundStyle(muted) }
        if loaded {
          Text(t("Testmodus · keine Abbuchung", "Тестовый режим · без списаний"))
          ForEach(plans, id: \.identifier) { plan in
            let duration = plan.packageType == .annual ? t("Jahr", "год") : t("Monat", "месяц")
            Button(plan.storeProduct.localizedPriceString + " / " + duration) { run(plan) }
              .buttonStyle(HoneyButton(size: 18, height: 48))
          }
          Button(t("Käufe wiederherstellen", "Восстановить покупки")) { run(restore: true) }
        }
      }.disabled(busy).padding(.vertical, 6)
    }

    private func status() async throws -> Status {
      var request = API.post("premium/test")
      guard let jwt = try await api.token() else { throw APIError.status(401) }
      request.setValue("Bearer " + jwt, forHTTPHeaderField: "Authorization")
      request.setValue(api.account, forHTTPHeaderField: "X-Medova-User")
      let data = try await api.send(request)
      return try JSONDecoder().decode(Status.self, from: data)
    }

    private func run(_ plan: RevenueCat.Package? = nil, restore: Bool = false) {
      guard !Self.inFlight else { return }
      Self.inFlight = true
      busy = true
      message = ""
      plans = []
      Task { @MainActor in
        defer { busy = false; Self.inFlight = false }
        do {
          var state = try await status()
          guard state.key.hasPrefix("test_") else { throw APIError.invalidResponse }
          if !Purchases.isConfigured {
            Purchases.configure(withAPIKey: state.key, appUserID: state.customer)
          }
          let sdk = Purchases.shared
          if sdk.appUserID != state.customer { _ = try await sdk.logIn(state.customer) }
          guard sdk.appUserID == state.customer, try await api.token() != nil
          else { throw APIError.status(401) }
          if restore {
            _ = try await sdk.restorePurchases()
            state = try await status()
          } else if let plan, !state.active {
            let purchase = try await sdk.purchase(package: plan)
            if purchase.userCancelled {
              message = t("Kauf abgebrochen.", "Покупка отменена.")
              return
            }
            state = try await status()
          }
          loaded = true
          if state.active {
            message = state.cancelled == true
              ? t("Gekündigt, bis zum Ablauf aktiv.", "Отменено, действует до конца срока.")
              : t("Premium im Test aktiv.", "Пробная подписка активна.")
          } else if plan != nil {
            message = t("Noch nicht bestätigt. Bitte aktualisieren.", "Пока не подтверждено. Обновите статус.")
          } else {
            guard let offer = try await sdk.offerings().current,
              let month = offer.monthly, let year = offer.annual,
              month.storeProduct.productIdentifier == "premium_monthly",
              year.storeProduct.productIdentifier == "premium_annual"
            else { throw APIError.invalidResponse }
            plans = [year, month]
            message = t("Kein aktives Testabo.", "Нет активной пробной подписки.")
          }
        } catch {
          message = t("Testshop nicht erreichbar. Erneut versuchen.", "Тестовый магазин недоступен. Повторите попытку.")
        }
      }
    }
  }
#endif
