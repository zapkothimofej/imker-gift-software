import ClerkKit
import SwiftUI

struct Colonies: View {
  let hive: Hive
  @Environment(Store.self) private var store
  @Environment(Navigation.self) private var nav
  @Environment(Clerk.self) private var clerk
  @Environment(\.words) private var t
  @Environment(\.dynamicTypeSize) private var size
  @State private var filter = ""
  @State private var sorting = false
  @State private var frames: [Int: CGRect] = [:]
  @GestureState private var target: String?
  @State private var sortError: String?
  var body: some View {
    let visibleHives = store.journal.visible
    let siteNames = Array(Set(visibleHives.compactMap { $0.site?.name })).sorted {
      $0.localizedStandardCompare($1) == .orderedAscending
    }
    ScrollView {
      VStack(alignment: .leading, spacing: 12) {
        HStack {
          Text(t.hives).journalTitle().accessibilityAddTraits(.isHeader)
          Spacer()
          SettingsButtons(onlyGear: true)
        }.frame(minHeight: 44)
        if sorting {
          HStack {
            Text(t("Zum Verschieben am rechten Symbol ziehen", "Перетащите улей за значок справа"))
              .font(.allo(15)).foregroundStyle(muted)
            Spacer()
            Button {
              sorting = false
              frames.removeAll()
            } label: {
              HStack(spacing: 6) {
                Symbol("check", 18)
                Text(t("Fertig", "Готово"))
              }
              .font(.allo(15, 600)).foregroundStyle(darkInk).padding(.horizontal, 18)
              .frame(minHeight: 44).background(honey, in: .rect(cornerRadius: 12))
            }
          }.padding(4).background(beige, in: .rect(cornerRadius: 14))
        } else {
          HStack {
            Button {
              nav.drawer = .name(nil)
            } label: {
              HStack(spacing: 6) {
                Symbol("plus", 19)
                Text(t("Neues Volk", "Новый улей"))
              }
              .font(.allo(16, 600)).padding(.horizontal, 16).frame(minHeight: 44)
              .overlay { RoundedRectangle(cornerRadius: 14).strokeBorder(fieldLine) }
            }
            Spacer()
            if store.account == nil && visibleHives.count > 1 {
              Button {
                filter = ""
                sorting = true
              } label: {
                HStack(spacing: 6) {
                  Symbol("drag", 18)
                  Text(t("Sortieren", "Порядок"))
                }
                .font(.allo(15, 600)).foregroundStyle(muted).padding(.horizontal, 6).frame(
                  minHeight: 44)
              }
            }
          }
        }
        if store.account != nil && visibleHives.count == 1 {
          HiveDetails(id: hive.id, embedded: true).padding(18).card()
        } else {
          if !sorting && !siteNames.isEmpty { filters(siteNames) }
          tiles(visibleHives).coordinateSpace(name: "hive-grid")
        }
        if store.journal.hives.contains(where: \.archived) { Archive().card(radius: 18) }
      }.padding(.horizontal, 22).padding(.top, 18).padding(.bottom, HoneyDock.inset)
    }
    .errorAlert($sortError, t)
    .background(paper).refreshable { await store.refresh(clerk) }
    .onChange(of: nav.selected) {
      if let selected = store.journal.visible.first(where: { $0.id == nav.selected }),
        selected.site?.name != filter
      {
        filter = ""
      }
    }
    .onChange(of: siteNames) { if !siteNames.contains(filter) { filter = "" } }
  }

  private func filters(_ names: [String]) -> some View {
    BookFilter(
      options: [t("Alle", "Все")] + names,
      selected: names.firstIndex(of: filter).map { $0 + 1 } ?? 0
    ) { i in filter = i == 0 ? "" : names[i - 1] }
  }

  @ViewBuilder private func tiles(_ visibleHives: [Hive]) -> some View {
    let rows = filter.isEmpty ? visibleHives : visibleHives.filter { $0.site?.name == filter }
    let displayNames = store.journal.displayNames
    let latestByHive: [String: Note] = {
      var map = [String: Note](minimumCapacity: rows.count)
      for note in store.journal.notes where !note.deleted {
        if map[note.hiveId] == nil { map[note.hiveId] = note }
      }
      return map
    }()
    let cols = size.isAccessibilitySize ? 1 : 2
    if sorting {
      Grid(horizontalSpacing: 10, verticalSpacing: 10) {
        ForEach(Array(stride(from: 0, to: rows.count, by: cols)), id: \.self) { start in
          GridRow {
            ForEach(0..<cols, id: \.self) { offset in
              if start + offset < rows.count {
                let row = rows[start + offset]
                let name = displayNames[row.id] ?? row.title
                tileContent(row, name: name, latest: latestByHive[row.id], active: target == row.id)
                  .onGeometryChange(for: CGRect.self) {
                    $0.frame(in: .named("hive-grid"))
                  } action: {
                    frames[start + offset] = $0
                  }
                  .accessibilityElement(children: .combine)
                  .accessibilityAdjustableAction { direction in
                    let next = start + offset + (direction == .increment ? 1 : -1)
                    if rows.indices.contains(next) { move(row.id, to: rows[next].id) }
                  }
              } else {
                Color.clear.frame(maxWidth: .infinity).frame(height: 1)
              }
            }
          }
        }
      }
    } else {
      let columns = Array(repeating: GridItem(.flexible(), spacing: 10, alignment: .top), count: cols)
      LazyVGrid(columns: columns, spacing: 10) {
        ForEach(rows) { row in
          let name = displayNames[row.id] ?? row.title
          tile(row, name: name, latest: latestByHive[row.id])
        }
      }
    }
  }

  private func tile(_ row: Hive, name: String, latest: Note?) -> some View {
    let active = row.id == hive.id
    return Button {
      nav.selected = row.id
      nav.drawer = .details(row.id)
    } label: {
      tileContent(row, name: name, latest: latest, active: active)
    }.buttonStyle(.plain)
      .accessibilityAddTraits(active ? .isSelected : [])
      .contextMenu {
        Button(t.newEntry, systemImage: "square.and.pencil") { nav.show(.inspection, hive: row.id) }
        Button(t.history, systemImage: "book") { nav.show(.history, hive: row.id) }
      }
  }
  private func destination(_ point: CGPoint) -> String? {
    // Grid positions stay fixed when the hives change places.
    let rows = store.journal.visible
    guard let index = frames.first(where: { $0.value.contains(point) })?.key,
      rows.indices.contains(index)
    else { return nil }
    return rows[index].id
  }

  private func move(_ source: String, to destination: String) {
    guard source != destination, store.account == nil,
      let from = store.journal.hives.firstIndex(where: { $0.id == source }),
      let to = store.journal.hives.firstIndex(where: { $0.id == destination })
    else { return }
    do {
      try store.commit { journal in
        let row = journal.hives.remove(at: from)
        journal.hives.insert(row, at: to)
      }
    } catch { sortError = t.problem(error) }
  }

  private func tileContent(_ row: Hive, name: String, latest: Note?, active: Bool) -> some View {
    return VStack(alignment: .leading, spacing: 2) {
      HStack(spacing: 4) {
        Text(t.hive(name)).font(.allo(name.count > 5 ? 17 : 20, 550)).tracking(
          name.count > 5 ? -0.51 : -0.6
        ).lineLimit(2)
          .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
        Spacer(minLength: 0)
        if sorting {
          Symbol("drag", 20).frame(width: 44, height: 54).contentShape(Rectangle())
            .highPriorityGesture(
              DragGesture(minimumDistance: 3, coordinateSpace: .named("hive-grid"))
                .updating($target) { value, state, _ in state = destination(value.location) }
                .onEnded { value in if let id = destination(value.location) { move(row.id, to: id) }
                }
            )
            .padding(.trailing, -10)
        } else if active {
          Symbol("check", 20)
        }
      }
      if let site = row.site {
        Text(site.name).lineLimit(1).font(.allo(15, 575)).tracking(-0.18).foregroundStyle(leaf)
      }
      Text(t.activity(latest)).font(.allo(15)).tracking(-0.18).foregroundStyle(muted)
    }.frame(maxWidth: .infinity, minHeight: 54, maxHeight: .infinity, alignment: .leading)
      .padding(.horizontal, 16).padding(.vertical, 12).card(selected: active, radius: 16)

  }
}

private struct HiveDetails: View {
  let id: String
  var embedded = false
  @Environment(Navigation.self) private var nav
  @Environment(Store.self) private var store
  @Environment(\.words) private var t
  @State private var error: String?
  private var local: Bool { store.account == nil }
  private var action: String {
    local ? t("Volk löschen", "Удалить улей") : t("Archivieren", "В архив")
  }

  var body: some View {
    Group {
      if let hive = store.journal.hives.first(where: { $0.id == id }) {
        let last = store.journal.latestEntry(for: hive)
        VStack(alignment: .leading, spacing: 16) {
          VStack(alignment: .leading, spacing: 4) {
            HStack {
              Text(t.hive(store.journal.display(hive))).journalHeading(22, weight: 650)
              Spacer()
              if !embedded {
                Button {
                  nav.drawer = nil
                } label: {
                  Symbol("close").frame(width: 44, height: 44)
                }.accessibilityLabel(t.close).padding(.trailing, -8)
              }
            }
            Text(
              (hive.site.map { $0.name + " · " } ?? "")
                + (last == nil
                  ? t.activity(nil) : t("zuletzt ", "Запись ") + t.activity(last).lowercased())
            )
            .foregroundStyle(muted).journalText(16).frame(minHeight: 23.2)
          }
          if let plan = last?.plan, !plan.isEmpty {
            VStack(alignment: .leading, spacing: 3) {
              HStack(spacing: 6) {
                Symbol("next", 16)
                Text(t.next)
              }.journalText(15, 600).foregroundStyle(accent).frame(minHeight: 22)
              Text(plan).journalText(18).frame(minHeight: 26).padding(.bottom, 3).fixedSize(
                horizontal: false, vertical: true)
            }
          }
          HStack(spacing: 8) {
            Button(store.drafts[id]?.empty == false ? t.resume : t.newEntry) { open(.inspection) }
              .buttonStyle(HoneyButton(size: 16))
            Button {
              open(.history)
            } label: {
              Text(t.history).font(.allo(16, 650)).frame(minWidth: 135, minHeight: 54).padding(
                .horizontal, 10
              ).card(radius: 17)
            }
          }
          VStack(spacing: 0) {
            row(
              hive.site.map { t("Standort · ", "Место · ") + $0.name }
                ?? t("Standort hinzufügen", "Указать место"), "pin"
            ) { nav.drawer = .site(hive) }
            if let current = hive.site, let destination = current.destination {
              Divider()
              Link(destination: destination) {
                HStack {
                  Symbol("route", 19).foregroundStyle(accent)
                  Text(t("Route starten", "Проложить маршрут"))
                  Spacer()
                  Symbol("down", 16).rotationEffect(.degrees(-90)).foregroundStyle(muted)
                }
                .frame(maxWidth: .infinity, minHeight: 56, alignment: .leading).padding(
                  .horizontal, 16)
              }
            }
            Divider()
            row(t("Umbenennen", "Переименовать"), "edit") { nav.drawer = .name(hive) }
            if store.journal.visible.count > 1 {
              Divider()
              row(action, local ? "trash" : "bookmark") { nav.drawer = .remove(hive) }
                .foregroundStyle(
                  local ? rust : ink)
            }
          }.card(radius: 18)
        }.foregroundStyle(ink).buttonStyle(.plain).font(.allo(16, 550))
          .errorAlert($error, t)
      } else {
        Text(t("Volk nicht gefunden", "Улей не найден")).onAppear { nav.drawer = nil }
      }
    }
  }

  private func row(_ title: String, _ icon: String, action: @escaping () -> Void) -> some View {
    Button(action: action) {
      HStack {
        Symbol(icon, 19).foregroundStyle(icon == "trash" ? rust : accent)
        Text(title)
        Spacer()
        Symbol("down", 16).rotationEffect(.degrees(-90)).foregroundStyle(muted)
      }.frame(minHeight: 56).padding(.horizontal, 16).contentShape(Rectangle())
    }.buttonStyle(.plain)
  }

  private func open(_ tab: Navigation.Tab) {
    if !embedded { nav.drawer = nil }
    nav.show(tab, hive: id)
  }
}

private struct HiveName: View {
  let original: Hive?
  @Environment(Navigation.self) private var nav
  @Environment(\.words) private var t
  @Environment(Store.self) private var store
  @FocusState private var nameFocused: Bool
  @State private var stand: Site?
  @State private var name = ""
  @State private var error: String?
  var body: some View {
    VStack(alignment: .leading, spacing: 14) {
      DrawerTitle(
        label: original == nil
          ? t("Neues Volk", "Новый улей") : t("Volk umbenennen", "Переименовать улей"))
      Text(t("Nummer oder Name des Volkes", "Номер или название улья")).journalText(18, 600)
      TextField(t("Zum Beispiel 3 oder Obstwiese", "Например, 3 или Сад"), text: $name)
        .font(.allo(19)).padding(.horizontal, 15).frame(minHeight: 60).card(radius: 16).submitLabel(
          .done
        ).onSubmit(save)
        .focused($nameFocused)
        .overlay {
          if nameFocused {
            RoundedRectangle(cornerRadius: 16).strokeBorder(ink, lineWidth: 2).allowsHitTesting(
              false)
          }
        }
        .onChange(of: name) { error = nil }
      if original == nil, !store.journal.knownSites.isEmpty {
        let options = store.journal.knownSites
        Menu {
          Button(t("Ohne Standort", "Без места")) { stand = nil }
          ForEach(Array(options.enumerated()), id: \.offset) { _, site in
            Button(site.selectionLabel(options)) { stand = site }
          }
        } label: {
          HStack {
            Text(stand?.selectionLabel(options) ?? t("Standort (optional)", "Место (необязательно)"))
            Spacer()
            Symbol("down", 17)
          }.padding(.horizontal, 16).frame(minHeight: 50).card(radius: 16)
        }
      }
      if let error { Text(error).foregroundStyle(rust) }
      Button(original == nil ? t("Hinzufügen", "Добавить") : t.save, action: save)
        .buttonStyle(HoneyButton(size: 18)).disabled(name.trimmed.isEmpty)
    }.onAppear { name = original?.title ?? "" }
  }

  private func save() {
    guard !name.trimmed.isEmpty else { return }
    do {
      let id = try store.nameHive(name, original: original, site: stand)
      if original == nil { nav.selected = id }
      nav.drawer = nil
    } catch { self.error = t.problem(error) }
  }
}

struct Archive: View {
  @Environment(\.words) private var t
  @Environment(Store.self) private var store
  @State private var error: String?
  var body: some View {
    let archived = store.journal.hives.filter(\.archived)
    DisclosureGroup(t.archive + " (\(archived.count))") {
      ForEach(archived) { row in
        HStack {
          Text(t.hive(row.title))
          Spacer()
          Button(t("Zurückholen", "Вернуть")) {
            do { try store.changeHive(row, kind: "restore") } catch {
              self.error = t.problem(error)
            }
          }.buttonStyle(.borderless)
        }.frame(minHeight: 44)
      }
    }.padding(12).errorAlert($error, t)
  }
}

enum JournalDrawer {
  case details(String)
  case name(Hive?)
  case remove(Hive)
  case deleteNote(Note)
  case discardEdit, demo
  case site(Hive)

  var key: String {
    switch self {
    case .details: "details"
    case .name: "name"
    case .remove: "remove"
    case .deleteNote: "delete"
    case .discardEdit: "discard"
    case .site: "site"
    case .demo: "demo"
    }
  }
}

struct DrawerTitle: View {
  let label: String
  var size: CGFloat = 24
  var onClose: (() -> Void)? = nil
  @Environment(Navigation.self) private var nav
  @Environment(\.words) private var t
  var body: some View {
    HStack {
      Text(label).journalHeading(size, weight: size == 22 ? 650 : 640).fixedSize(
        horizontal: false, vertical: true
      )
      .accessibilityAddTraits(.isHeader)
      Spacer()
      Button {
        if let onClose { onClose() } else { nav.drawer = nil }
      } label: {
        Symbol("close").frame(width: 44, height: 44)
      }
      .accessibilityLabel(t.close).padding(.trailing, -8)
    }
  }
}

struct DrawerHost: View {
  @Environment(Navigation.self) private var nav
  @Environment(Store.self) private var store
  @Environment(\.words) private var t
  @Environment(\.accessibilityReduceMotion) private var reduce
  @State private var error: String?

  var body: some View {
    GeometryReader { geo in
      ZStack(alignment: .bottom) {
        if let drawer = nav.drawer {
          Color(red: 32 / 255, green: 30 / 255, blue: 24 / 255).opacity(92 / 255)
            .ignoresSafeArea().onTapGesture { nav.drawer = nil }
            .transition(
              .asymmetric(
                insertion: .opacity.animation(.linear(duration: 0.001)),
                removal: .opacity.animation(.linear(duration: 0.001).delay(reduce ? 0.12 : 0.2))))
          Group {
            switch drawer {
            case .site(let hive): SiteEditor(hive: hive)
            default:
              ViewThatFits(in: .vertical) {
                panel(drawer).fixedSize(horizontal: false, vertical: true)
                ScrollView { panel(drawer) }
              }
            }
          }
          .frame(maxWidth: 560)
          .padding(.bottom, geo.safeAreaInsets.bottom)
          .background(paper)
          .clipShape(UnevenRoundedRectangle(topLeadingRadius: 28, topTrailingRadius: 28))

          .accessibilityAction(.escape) { nav.drawer = nil }
          .id(drawer.key)
          .transition(reduce ? .opacity : .move(edge: .bottom))
          .geometryGroup()
          .zIndex(1)
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
      .animation(
        reduce
          ? .journalEase(0.12)
          : .timingCurve(0.32, 0.72, 0, 1, duration: nav.drawer == nil ? 0.2 : 0.25),
        value: nav.drawer?.key
      )
      .ignoresSafeArea(.container, edges: .bottom)
    }
    .errorAlert($error, t)
  }

  private func panel(_ drawer: JournalDrawer) -> some View {
    VStack(alignment: .leading, spacing: 16) {
      switch drawer {
      case .site: EmptyView()
      case .demo: Demo()
      case .details(let id): HiveDetails(id: id).padding(.bottom, 19)
      case .name(let hive): HiveName(original: hive)
      case .remove(let hive):
        let local = store.account == nil
        DrawerTitle(
          label: local ? t("Volk löschen?", "Удалить улей?") : t("Archivieren?", "В архив?"))
        Text(
          local
            ? t(
              "Alle Einträge dieses Volkes und sein Entwurf werden gelöscht. Das lässt sich nicht rückgängig machen.",
              "Все записи этого улья и черновик будут удалены безвозвратно.")
            : t(
              "Alle Einträge bleiben erhalten. Du kannst das Volk jederzeit aus dem Archiv holen.",
              "Все записи сохранятся. Вы сможете вернуть улей из архива."))
        Button(local ? t("Löschen", "Удалить") : t("Archivieren", "В архив")) {
          do {
            if local {
              try store.removeLocalHive(hive)
            } else {
              try store.changeHive(hive, kind: "archive")
            }
            nav.drawer = nil
          } catch { self.error = t.problem(error) }
        }.buttonStyle(HoneyButton(destructive: local))
        cancel
      case .deleteNote(let note):
        VStack(alignment: .leading, spacing: 0) {
          DrawerTitle(label: t("Eintrag löschen?", "Удалить запись?"), size: 22).padding(
            .bottom, 18)
          Text(t.date(note.date)).journalText(18, 650).frame(minHeight: 26)
          let colony = store.journal.hives.first { $0.id == note.hiveId }
          let prefix = colony.map { t("Volk ", "Улей ") + store.journal.display($0) + " · " } ?? ""
          Text(prefix + String((note.work.isEmpty ? note.plan : note.work).prefix(90)))
            .journalText(18).frame(minHeight: 26).padding(.bottom, 6)
          Text(
            t(
              "Du kannst den Eintrag im Papierkorb dieses Volkes wiederherstellen.",
              "Запись можно восстановить из корзины этого улья.")
          )
          .journalText(16).foregroundStyle(muted).lineSpacing(4).frame(minHeight: 47).padding(
            .bottom, 22)
          Button(t("In den Papierkorb", "В корзину")) {
            do {
              try store.revise(note, kind: "delete")
              nav.drawer = nil
            } catch { self.error = t.problem(error) }
          }.buttonStyle(HoneyButton(destructive: true, size: 16)).padding(.bottom, 9)
          cancel
        }.padding(.bottom, 18)
      case .discardEdit:
        DrawerTitle(label: t("Änderungen verwerfen?", "Отменить изменения?"))
        Text(t("Der bisherige Eintrag bleibt im Journal.", "В журнале останется прежняя запись."))
        Button(t("Weiter bearbeiten", "Продолжить редактирование")) { nav.drawer = nil }
          .buttonStyle(HoneyButton(dark: true))
        Button(t("Verwerfen", "Не сохранять")) {
          nav.drawer = nil
          nav.editing = nil
        }
        .foregroundStyle(rust).frame(maxWidth: .infinity, minHeight: 44)
      }
    }.buttonStyle(.plain).font(.allo(16)).padding(.horizontal, 22).padding(.top, 17).padding(
      .bottom, 22)
  }

  private var cancel: some View {
    Button {
      nav.drawer = nil
    } label: {
      Text(t.cancel).font(.allo(16, 650)).frame(maxWidth: .infinity, minHeight: 54).card(radius: 17)
    }
  }
}
