import ClerkKit
import SwiftUI
import UniformTypeIdentifiers

struct BackupFile: FileDocument {
  static let readableContentTypes = [UTType.json]
  let data: Data
  init(data: Data) { self.data = data }
  init(_ journal: Journal) throws {
    let encoder = JSONEncoder()
    encoder.outputFormatting = .withoutEscapingSlashes
    data = try encoder.encode(journal)
  }
  init(configuration: ReadConfiguration) throws {
    guard let contents = configuration.file.regularFileContents else { throw JournalError.invalid }
    data = contents
  }
  func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
    FileWrapper(regularFileWithContents: data)
  }
}

extension View {
  func exportBackup(_ document: Binding<BackupFile?>, error: Binding<String?>, t: Words)
    -> some View
  {
    fileExporter(
      isPresented: Binding(
        get: { document.wrappedValue != nil }, set: { if !$0 { document.wrappedValue = nil } }),
      document: document.wrappedValue, contentType: .json,
      defaultFilename: "paseka-" + String(Stamp.now.prefix(10))
    ) { result in
      if case .failure = result {
        error.wrappedValue = t(
          "Sicherung konnte nicht gespeichert werden.", "Не удалось сохранить резервную копию.")
      }
    }
  }
}

private struct Source: Identifiable {
  let id = UUID()
  let journal: Journal
  var local = false
}

struct BackupForm<Header: View>: View {
  @ViewBuilder let header: () -> Header
  @Environment(\.dismiss) private var dismiss
  @Environment(Store.self) private var store
  @Environment(Clerk.self) private var clerk
  @Environment(\.words) private var t
  @State private var document: BackupFile?
  @State private var choosing = false
  @State private var source: Source?
  @State private var error: String?
  @State private var status: String?
  @State private var versions: [JournalAPI.Version]?
  @State private var loading = false
  @State private var migration = false

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 0) {
        PageTitle(label: t("Konto", "Аккаунт")) { dismiss() }
        header()
        VStack(alignment: .leading, spacing: 0) {
          Text(t("Daten und Sicherungen", "Данные и резервные копии")).font(.allo(22, 650))
            .tracking(-0.7).padding(.top, 17).padding(.bottom, 6)
          Button {
            do { document = try BackupFile(store.journal) } catch { self.error = t.problem(error) }
          } label: {
            BookRow(icon: "download", text: t("Sicherung herunterladen", "Скачать резервную копию"))
          }
          Divider()
          Button {
            choosing = true
          } label: {
            BookRow(icon: "upload", text: t("Sicherungsdatei auswählen", "Выбрать резервную копию"))
          }
          if store.account == nil && store.hasPrevious {
            Button {
              read { source = Source(journal: try store.files.backup(store.files.previous)) }
            } label: {
              BookRow(icon: "book", text: t("Vorheriger Stand", "Предыдущая версия"))
            }
          }
          if let api = store.client(clerk) {
            if store.hasLocal {
              Button {
                read {
                  source = Source(
                    journal: try store.files.backup(store.localFiles.file), local: true)
                }
              } label: {
                BookRow(
                  icon: "book", text: t("Lokales Journal kopieren", "Скопировать местный дневник"))
              }
            }
            Button {
              if versions != nil {
                versions = nil
              } else {
                read { versions = try await api.versions() }
              }
            } label: {
              Label(
                t("Gesicherte Versionen", "Сохранённые версии"),
                systemImage: "clock.badge.checkmark")
            }
            if let versions {
              if versions.isEmpty {
                Text(t("Noch keine gesicherten Versionen.", "Пока нет сохранённых версий."))
                  .foregroundStyle(.secondary)
              }
              ForEach(versions) { version in
                Button {
                  read { source = Source(journal: try await api.download(version)) }
                } label: {
                  HStack {
                    Text("#\(version.revision)").font(.headline)
                    if let date = Stamp.date(version.saved_at) {
                      Text(t.date(date, time: true))
                    } else {
                      Text(version.saved_at)
                    }
                  }
                }
              }
            }
          }
          Divider()
          NavigationLink {
            Privacy()
          } label: {
            BookRow(icon: "person", text: t("Deine Daten im Logbuch", "Ваши данные в дневнике"))
          }
          if loading { ProgressView() }
          if let status { Text(status).foregroundStyle(leaf) }
        }.padding(.horizontal, 17).padding(.bottom, 8).card().padding(.top, 16).disabled(loading)
        Text(
          t(
            "JSON enthält Texte und Standorte im Klartext, keine Fotos oder Entwürfe.",
            "В JSON входят незашифрованные записи и места без фотографий и черновиков.")
        )
        .font(.allo(14)).foregroundStyle(muted).padding(.top, 12)
        Button {
          migration = true
        } label: {
          BookRow(
            icon: "back", text: t("Journal aus Safari übernehmen", "Перенос дневника из Safari"))
        }
      }.padding(.horizontal, 22).padding(.bottom, 24)
    }
    .fileImporter(isPresented: $choosing, allowedContentTypes: [.json]) { result in
      read {
        let url = try result.get()
        let access = url.startAccessingSecurityScopedResource()
        defer { if access { url.stopAccessingSecurityScopedResource() } }
        let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
        guard size <= 5_000_000 else { throw JournalError.large }
        source = Source(journal: try Journal.decodeBackup(Data(contentsOf: url)))
      }
    }
    .sheet(item: $source) { item in
      ImportPreview(source: item) {
        status = t("Auf dem Gerät übernommen.", "Данные добавлены на устройство.")
      }
    }
    .sheet(isPresented: $migration) { Migration() }
    .exportBackup($document, error: $error, t: t)
    .errorAlert($error, t)
  }

  private func read(_ operation: @escaping @MainActor () async throws -> Void) {
    guard !loading else { return }
    status = nil
    loading = true
    Task {
      defer { loading = false }
      do { try await operation() } catch JournalError.large {
        error = t(
          "Die Datei darf höchstens 5 MB groß sein.", "Размер файла не должен превышать 5 МБ.")
      } catch {
        self.error = t(
          "Daten konnten nicht geladen werden. Prüfe die Datei oder die Verbindung.",
          "Не удалось загрузить данные. Проверьте файл или подключение.")
      }
    }
  }
}

private struct ImportPreview: View {
  let source: Source
  let completed: () -> Void
  @Environment(Store.self) private var store
  @Environment(Clerk.self) private var clerk
  @Environment(\.words) private var t
  @Environment(\.dismiss) private var dismiss
  @State private var document: BackupFile?
  @State private var error: String?

  var body: some View {
    NavigationStack {
      List {
        Section {
          LabeledContent(t.hives, value: "\(source.journal.hives.count)")
          LabeledContent(t("Einträge", "Записи"), value: "\(source.journal.notes.count)")
          LabeledContent(
            t("Ziel", "Куда"),
            value: clerk.user?.primaryEmailAddress?.emailAddress
              ?? t("Dieses iPhone", "Этот iPhone"))
        } footer: {
          VStack(alignment: .leading, spacing: 10) {
            Text(
              t(
                "Deine Einträge bleiben erhalten. Identische Daten werden übersprungen. Änderungen werden zusammengeführt. Widersprüchliche Originale bleiben als Kopien erhalten.",
                "Текущие записи сохранятся. Дубликаты пропускаются, изменения объединяются, разные оригиналы сохраняются как копии."
              ))
            if source.journal.notes.contains(where: { $0.photoCount != nil }) {
              Text(
                source.local
                  ? t(
                    "Vorhandene Fotos werden mitkopiert.",
                    "Доступные фотографии тоже будут скопированы.")
                  : t(
                    "Fotos sind nur verfügbar, wenn sie auf diesem Gerät oder im zugehörigen Konto liegen.",
                    "Фотографии доступны только с этого устройства или из соответствующего аккаунта."
                  ))
            }
          }
        }
        Button(t("Übernehmen", "Добавить")) {
          do {
            try store.addBackup(source.journal, fromLocal: source.local)
            completed()
            dismiss()
          } catch { self.error = t.problem(error) }
        }.buttonStyle(HoneyButton()).listRowBackground(Color.clear).listRowInsets(EdgeInsets())
        Button(t("Als JSON sichern", "Сохранить JSON")) {
          do { document = try BackupFile(source.journal) } catch { self.error = t.problem(error) }
        }
      }
      .scrollContentBackground(.hidden).background(paper)
      .navigationTitle(t("Einträge ergänzen?", "Добавить записи?")).navigationBarTitleDisplayMode(
        .inline
      )
      .toolbar { ToolbarItem(placement: .cancellationAction) { Button(t.cancel) { dismiss() } } }
      .exportBackup($document, error: $error, t: t)
      .errorAlert($error, t)
    }
  }
}

private struct Migration: View {
  @Environment(\.words) private var t
  @Environment(\.dismiss) private var dismiss
  var body: some View {
    NavigationStack {
      List {
        Section {
          Text(
            t(
              "Bist du in der Web-App angemeldet? Melde dich auf dem iPhone mit derselben E-Mail-Adresse an. Dein Kontojournal wird samt verfügbaren Fotos geladen.",
              "Уже вошли в веб-приложение? Используйте тот же адрес почты на iPhone. Дневник и доступные фотографии загрузятся автоматически."
            ))
        }
        Section(t("Nur im Browser gespeicherte Daten", "Записи только в браузере")) {
          Text(
            t(
              "Öffne das bisherige Journal auf dem Gerät und in dem Browser, in dem du es benutzt hast. iOS trennt diese Daten von der App.",
              "Откройте прежний дневник на том же устройстве и в том же браузере. iOS хранит эти данные отдельно от приложения."
            ))
          Link(
            t("Lokales Webjournal", "Местный дневник в браузере"),
            destination: URL(string: API.origin + "/app?local=1")!)
          Link(
            t("Bisherige Webadresse", "Старый адрес"),
            destination: URL(string: "https://imker-gift-software.vercel.app/app?local=1")!)
          Text(
            t(
              "Öffne dort Völker → Einstellungen → Konto. Sichere die JSON-Datei in „Dateien“ und öffne sie hier über „Sicherungsdatei auswählen“. Fotos sind nicht enthalten. Verwende für Fotos den Kontoabgleich im ursprünglichen Browser.",
              "В браузере откройте Пасека → Настройки → Аккаунт. Сохраните JSON в «Файлы» и откройте его здесь через «Выбрать резервную копию». Для переноса фото используйте синхронизацию аккаунта в исходном браузере."
            ))
        }
      }
      .navigationTitle(t("Journal übernehmen", "Перенос дневника")).navigationBarTitleDisplayMode(
        .inline
      )
      .toolbar { Button(t.close) { dismiss() } }
    }
  }
}
