import ClerkKit
import SwiftUI

struct History: View {
  let hive: Hive
  @Environment(Store.self) private var store
  @Environment(Navigation.self) private var nav
  @Environment(Clerk.self) private var clerk
  @Environment(\.words) private var t
  @Environment(\.verticalSizeClass) private var verticalSize
  @Environment(\.accessibilityReduceMotion) private var reduce
  @State private var error: String?
  @State private var saved: String?
  @State private var searchOpen = false
  @FocusState private var focused: Bool
  @State private var limit = 30

  private var trash: [Note] { store.journal.entries(hive, trash: true) }
  private var viewingTrash: Bool { nav.trash && !trash.isEmpty }

  var body: some View {
    @Bindable var nav = nav
    NavigationStack {
      VStack(spacing: 0) {
        if verticalSize != .compact { ContextHeader(hive: hive) }
        ScrollViewReader { reader in
          ScrollView {
            LazyVStack(alignment: .leading, spacing: 12) {
              if !searchOpen && verticalSize == .compact {
                ContextHeader(hive: hive).padding(.horizontal, -22)
              }
              tools.padding(.bottom, -3).id("tools")
              entries
            }.padding(.horizontal, 22).padding(.bottom, nav.typing ? 4 : HoneyDock.inset)
          }
          .scrollDismissesKeyboard(.interactively).refreshable { await store.refresh(clerk) }
          .onChange(of: hive.id) {
            reader.scrollTo("tools", anchor: .top)
            limit = 30
          }
          .onChange(of: nav.savedID) {
            if nav.savedID != nil && nav.editing == nil && nav.query.isEmpty {
              reader.scrollTo("tools", anchor: .top)
            }
          }
        }
      }
      .background(paper)
      .toolbar(.hidden, for: .navigationBar)
      .onChange(of: focused) { nav.typing = focused }
      .onChange(of: nav.settings) { if nav.settings { focused = false } }
      .onDisappear { nav.typing = false }
      .onChange(of: nav.query) {
        limit = 30
        nav.savedID = nil
      }
      .onChange(of: nav.tab) { if nav.tab != .history { searchOpen = false } }
      .onChange(of: nav.allHives) {
        limit = 30
        nav.savedID = nil
      }
      .onChange(of: nav.trash) {
        limit = 30
        nav.savedID = nil
      }
      .onChange(of: trash.isEmpty) { if trash.isEmpty { nav.trash = false } }
      .task(id: nav.savedID) {
        withAnimation(.journalEase(reduce ? 0.12 : 0.18)) { saved = nav.savedID }
        guard saved != nil else { return }
        do { try await Task.sleep(for: .seconds(4)) } catch { return }
        saved = nil
      }
      .errorAlert($error, t)
    }
  }

  private var tools: some View {
    @Bindable var nav = nav
    return VStack(alignment: .leading, spacing: 10) {
      if !focused || verticalSize != .compact {
        HStack {
          Text(viewingTrash ? t.trash : t.history).font(.allo(26, 640)).tracking(-1.118)
            .baselineOffset(1)
            .accessibilityAddTraits(.isHeader)
          Spacer()
          if !viewingTrash && !searchOpen && trash.isEmpty { searchButton }
        }.frame(minHeight: 44).padding(.top, 1)
      }
      if viewingTrash {
        Button {
          nav.resetSearch()
        } label: {
          HStack {
            Symbol("back", 18)
            Text(t("Zurück zu den Einträgen", "Назад к записям"))
          }
          .font(.allo(15, 600)).foregroundStyle(muted).frame(minHeight: 44)
        }
      } else {
        if searchOpen || !trash.isEmpty {
          HStack(spacing: 8) {
            if searchOpen {
              HStack(spacing: 8) {
                Symbol("search", 18)
                TextField(
                  t("Text oder Datum", "Текст или дата"), text: $nav.query,
                  prompt: Text(t("Text oder Datum", "Текст или дата")).foregroundStyle(muted)
                ).foregroundStyle(ink)
                  .accessibilityLabel(t("Einträge durchsuchen", "Поиск по записям"))
                  .focused($focused).submitLabel(.search).onSubmit { focused = false }
                Button {
                  if nav.query.isEmpty {
                    focused = false
                    searchOpen = false
                    nav.resetSearch()
                  } else {
                    nav.query = ""
                    focused = true
                  }
                } label: {
                  Symbol("close", 20).frame(width: 44, height: 44)
                }
                .accessibilityLabel(
                  nav.query.isEmpty
                    ? t("Suche schließen", "Закрыть поиск") : t("Suche leeren", "Очистить поиск"))
              }.padding(.leading, 13).frame(minHeight: 46).foregroundStyle(muted).card(radius: 16)
                .overlay {
                  if focused {
                    RoundedRectangle(cornerRadius: 16).stroke(ochre, lineWidth: 2).allowsHitTesting(
                      false)
                  }
                }
            } else {
              searchButton
              Spacer()
            }
            if !trash.isEmpty {
              Button {
                searchOpen = false
                focused = false
                nav.resetSearch()
                nav.trash = true
              } label: {
                HStack(spacing: 6) {
                  Symbol("trash", 18)
                  Text(t.trash + " (\(trash.count))")
                }
                .font(.allo(15, 600)).foregroundStyle(muted).frame(minHeight: 44).fixedSize()
              }
            }
          }
        }
        if searchOpen && store.journal.visible.count > 1 {
          BookFilter(
            options: [t("Dieses Volk", "Этот улей"), t("Alle Völker", "Все ульи")],
            selected: nav.allHives ? 1 : 0
          ) { nav.allHives = $0 == 1 }
        }
      }
    }
  }

  private var searchButton: some View {
    Button {
      searchOpen = true
      focused = true
    } label: {
      Symbol("search").frame(width: 44, height: 44).contentShape(Rectangle())
    }
    .accessibilityLabel(t("Einträge durchsuchen", "Поиск по записям"))
  }

  private var allHiveNames: [String: String] {
    let rows = store.journal.visible
    let counts = Dictionary(grouping: rows, by: { $0.title.normalizedName })
    return Dictionary(
      uniqueKeysWithValues: rows.map { hive in
        let title =
          counts[hive.title.normalizedName]?.count == 1 ? hive.title : store.journal.display(hive)
        return (hive.id, t("Volk ", "Улей ") + title)
      })
  }

  @ViewBuilder private var entries: some View {
    let source = viewingTrash ? trash : store.journal.entries(nav.allHives ? nil : hive)
    let query = nav.query.trimmed.isEmpty ? nil : JournalSearch(nav.query)
    let matching =
      query.map { search in source.filter { $0.id == nav.savedID || search.matches($0) } } ?? source
    let names = nav.allHives ? allHiveNames : [:]
    if source.isEmpty && !nav.allHives && nav.query.isEmpty {
      VStack(spacing: 0) {
        Symbol("book", 32).foregroundStyle(accent).frame(width: 72, height: 72).background(
          cream, in: .circle
        )
        .padding(.bottom, 18)
        Text(
          trash.isEmpty
            ? t("Noch keine Einträge", "Записей пока нет")
            : t("Alle Einträge im Papierkorb", "Все записи в корзине")
        )
        .journalHeading().padding(.bottom, 8)
        Text(
          trash.isEmpty
            ? t(
              "Halte die erste Durchsicht dieses Volkes fest.", "Добавьте первый осмотр этого улья."
            )
            : t(
              "Im Papierkorb kannst du sie wiederherstellen.",
              "Откройте корзину, чтобы вернуть запись.")
        )
        .font(.allo(16)).lineSpacing(4).foregroundStyle(muted).frame(maxWidth: 250, minHeight: 46)
        .padding(.bottom, 22)
        Button(store.drafts[hive.id]?.empty == false ? t.resume : t.newEntry) {
          nav.show(.inspection)
        }
        .buttonStyle(HoneyButton(size: 16)).frame(maxWidth: 220)
      }.multilineTextAlignment(.center).frame(maxWidth: .infinity)
    } else if matching.isEmpty {
      VStack(spacing: 16) {
        Text(t("Keine passenden Einträge.", "Нет подходящих записей.")).font(.allo(18))
          .foregroundStyle(muted)
        Button {
          nav.query = ""
          focused = true
        } label: {
          Text(t("Suche zurücksetzen", "Сбросить поиск")).font(.allo(17, 650))
            .frame(maxWidth: 220, minHeight: 54).card(radius: 17)
        }
      }.frame(maxWidth: .infinity).padding(.top, 64)
    } else if !searchOpen && !viewingTrash && !nav.allHives && nav.query.isEmpty,
      let draft = store.drafts[hive.id], !draft.empty
    {
      Button {
        nav.show(.inspection)
      } label: {
        HStack(spacing: 12) {
          VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 6) {
              Symbol("edit", 16)
              Text(t.resume)
            }.font(.allo(15, 600)).foregroundStyle(accent)
            Text(
              [draft.done, draft.next].first(where: { !$0.trimmed.isEmpty })
                ?? t("Foto der Durchsicht", "Фото осмотра")
            )
            .font(.allo(18)).lineLimit(1).foregroundStyle(ink)
          }.frame(maxWidth: .infinity, alignment: .leading)
          Symbol("down", 20).rotationEffect(.degrees(-90)).foregroundStyle(ochre)
        }.padding(.leading, 18).padding(.trailing, 14).padding(.vertical, 12).background(
          cream, in: .rect(cornerRadius: 18))
      }.accessibilityLabel(t.resume)
    }
    ForEach(matching.prefix(limit)) { row in
      EntryCard(
        note: row, title: nav.allHives ? names[row.hiveId] : nil, saved: saved == row.id,
        outside: row.id == nav.savedID && query?.matches(row) == false,
        edit: {
          guard let colony = store.journal.hives.first(where: { $0.id == row.hiveId }) else {
            error = t("Volk nicht gefunden", "Улей не найден")
            return
          }
          focused = false
          nav.editing = (colony, row)
        },
        remove: {
          focused = false
          nav.drawer = .deleteNote(row)
        })
    }
    if matching.count > limit {
      Button(t("Mehr anzeigen", "Показать ещё")) { limit += 30 }
        .frame(maxWidth: .infinity, minHeight: 48).card()
    }
  }
}

private struct EntryCard: View {
  @Environment(\.accessibilityReduceMotion) private var reduce
  let note: Note
  let title: String?
  let saved: Bool
  let outside: Bool
  let edit: () -> Void
  let remove: () -> Void
  @Environment(Store.self) private var store
  @Environment(\.words) private var t
  @State private var error: String?
  @State private var versions = false

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if let title { Text(title).font(.allo(15, 600)).foregroundStyle(ochre) }
      HStack(spacing: 2) {
        ViewThatFits(in: .horizontal) {
          HStack(spacing: 8) {
            dateLabel
            savedLabel
          }
          VStack(alignment: .leading, spacing: 4) {
            dateLabel
            savedLabel
          }
        }
        Spacer()
        if !note.deleted {
          Button(action: edit) {
            Symbol("edit", 20).frame(width: 36, height: 36).background(paper, in: .circle).frame(
              width: 44, height: 44)
          }
          .accessibilityLabel(t("Bearbeiten", "Изменить"))
          Button(action: remove) {
            Symbol("trash", 18).foregroundStyle(rust).frame(width: 36, height: 36).background(
              paper, in: .circle
            ).frame(width: 44, height: 44)
          }
          .accessibilityLabel(t("Löschen", "Удалить"))
        }
      }.padding(.trailing, -11).frame(minHeight: 44).padding(.bottom, 1)
      if outside {
        Label(
          t(
            "Gespeichert. Der Eintrag passt nicht mehr zur Suche.",
            "Сохранено. Запись больше не соответствует запросу."),
          systemImage: "checkmark.circle.fill"
        )
        .font(.allo(14, 550)).foregroundStyle(leaf)
      }
      if !note.work.isEmpty {
        if !note.plan.isEmpty {
          HStack(spacing: 6) {
            Symbol("check", 16)
            Text(t.done)
          }
          .journalText(15, 600).baselineOffset(1).foregroundStyle(leaf).frame(minHeight: 21.75)
          .padding(.bottom, 2.5)
        }
        Text(note.work).journalText(18).lineSpacing(4).frame(minHeight: 25)
          .textSelection(.enabled).fixedSize(horizontal: false, vertical: true)
      }
      if note.photoCount != nil {
        Photos(id: note.id, journal: true).padding(.top, 9).padding(.bottom, 4)
      }
      if !note.plan.isEmpty {
        VStack(alignment: .leading, spacing: 4) {
          HStack(spacing: 6) {
            Symbol("next", 16)
            Text(t.next)
          }.journalText(15, 600).foregroundStyle(accent).frame(minHeight: 21.75)
          Text(note.plan).journalText(18).lineSpacing(4).frame(minHeight: 25)
            .textSelection(
              .enabled
            ).fixedSize(
              horizontal: false, vertical: true)
        }.padding(.vertical, 12).padding(.horizontal, 14).frame(
          maxWidth: .infinity, alignment: .leading
        )
        .background(honey.opacity(0.16), in: .rect(cornerRadius: 14)).padding(.top, 12)
      }
      Translation(texts: [note.work, note.plan])
      if let assignment = store.assignment, assignment.note == note, !note.deleted {
        Button {
          do {
            try store.revise(note, kind: "edit", done: assignment.original, next: "")
            store.assignment = nil
          } catch { self.error = t.problem(error) }
        } label: {
          Label(
            note.plan.isEmpty ? t("Originaltext wiederherstellen", "Вернуть исходный текст")
              : t("Zuordnung rückgängig machen", "Отменить распределение"),
            systemImage: "arrow.uturn.backward"
          )
          .font(.allo(15, 550)).frame(minHeight: 44)
        }.foregroundStyle(muted)
      }
      if note.deleted {
        line.frame(height: 1).padding(.top, 10)
        Button {
          restore(nil)
        } label: {
          Text(t("Wiederherstellen", "Восстановить")).font(.allo(15, 550))
            .foregroundStyle(leaf).frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .contentShape(Rectangle())
        }
      } else if !note.history.isEmpty {
        line.frame(height: 1).padding(.top, 10)
        Button {
          versions.toggle()
        } label: {
          HStack {
            Text(t("Frühere Versionen", "Предыдущие версии") + " (\(note.history.count))")
            Spacer()
            Symbol("down", 18).rotationEffect(.degrees(versions ? 180 : 0))
          }.journalText(15, 550).foregroundStyle(muted).frame(minHeight: 48)
            .contentShape(
              Rectangle())
        }.accessibilityValue(versions ? t("Geöffnet", "Развёрнуто") : t("Geschlossen", "Свёрнуто"))
        if versions {
          ForEach(note.history) { version in
            VStack(alignment: .leading, spacing: 3) {
              if let date = Stamp.date(version.at) {
                Text(t.date(date, time: true)).journalText(15, 650)
              }
              if !version.done.isEmpty { versionLine(t.done, version.done) }
              if !version.next.isEmpty { versionLine(t.next, version.next) }
              Button(t("Diese Version wiederherstellen", "Вернуть эту версию")) { restore(version) }
                .font(.allo(15, 550)).foregroundStyle(leaf).frame(minHeight: 44)
            }.frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 14).padding(
              .top, 12
            )
            .padding(.bottom, 4).background(paper, in: .rect(cornerRadius: 14)).padding(.bottom, 8)
          }
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, 19).padding(.top, 8).padding(.bottom, note.history.isEmpty ? 17 : 5)
    .card()
    .errorAlert($error, t)
  }

  private func versionLine(_ title: String, _ value: String) -> some View {
    Text("\(Text(title + " · ").foregroundStyle(muted))\(value)").font(.allo(16)).lineSpacing(4)
      .textSelection(.enabled)
  }

  private var dateLabel: some View {
    Text(t.date(note.date)).font(.allo(17, 650)).tracking(-0.45).baselineOffset(-1)
  }

  @ViewBuilder private var savedLabel: some View {
    if saved && !outside && !note.deleted {
      HStack(spacing: 4) {
        Symbol("check", 15)
        Text(
          store.pending
            ? t("Auf dem iPhone gespeichert", "Сохранено на iPhone") : t("Gespeichert", "Сохранено")
        )
      }.journalText(16, 600).foregroundStyle(leaf)
        .transition(reduce ? .opacity : .scale(scale: 0.95).combined(with: .opacity))
    }
  }

  private func restore(_ version: Note.Version?) {
    do {
      try store.revise(
        note, kind: version == nil ? "restore" : "edit", done: version?.done, next: version?.next)
      versions = false
    } catch { self.error = t.problem(error) }
  }
}
