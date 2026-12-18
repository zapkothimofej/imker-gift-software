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
          SignOutButton(pending: store.pending)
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

struct Privacy: View {
  @Environment(\.words) private var t
  var body: some View {
    List {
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
            "Schreibe uns von deiner Anmeldeadresse, um Konto und Serverdaten löschen zu lassen. Die lokalen Kopien und Sicherungen bleiben erhalten.",
            "Для удаления аккаунта и записей на сервере напишите нам с адреса, который вы используете для входа. Местные копии останутся на устройстве."
          ))
        Link("imkerlogbuch@gmail.com", destination: URL(string: "mailto:imkerlogbuch@gmail.com")!)
      }
    }.navigationTitle(t("Deine Daten", "Ваши данные")).scrollContentBackground(.hidden).background(
      paper)
  }
}
