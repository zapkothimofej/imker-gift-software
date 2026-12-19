import ClerkKit
import Network
import SwiftUI

@MainActor @Observable final class Navigation {
  enum Tab: Int, Hashable { case inspection, history, hives }
  var tab: Tab = .inspection
  var travel = 0.0
  var editing: (hive: Hive, note: Note)?
  var drawer: JournalDrawer?
  var settings = false
  var account = false
  var busy = false
  var typing = false
  var entryFocusRequest = 0
  var savedID: String?
  var query = ""
  var allHives = false
  var trash = false
  var selected: String {
    didSet {
      guard selected != oldValue else { return }
      UserDefaults.standard.set(selected, forKey: key)
      resetSearch()
    }
  }
  let key: String

  init(user: String?) {
    key = "selected-" + (user ?? "local").digest
    selected = UserDefaults.standard.string(forKey: key) ?? ""
  }

  func resetSearch() {
    query = ""
    trash = false
    allHives = false
    savedID = nil
  }

  func show(_ destination: Tab, hive: String? = nil, saved: String? = nil) {
    if let hive { selected = hive }
    if destination != tab || hive != nil { resetSearch() }
    savedID = saved
    tab = destination
  }
}

struct Root: View {
  @Environment(Clerk.self) private var clerk
  @AppStorage("ru") private var ru = false
  @State private var callbackError: String?
  private var t: Words { Words(ru: ru) }

  var body: some View {
    Group {
      if let user = clerk.user,
        clerk.session?.status != .active
          || user.primaryEmailAddress?.verification?.status != .verified
      {
        VStack(spacing: 18) {
          Text(
            t(
              "Bitte bestätige deine E-Mail-Adresse, um dein Journal zu öffnen.",
              "Подтвердите адрес электронной почты, чтобы открыть дневник."))
          SignOutButton(pending: false)
        }.padding()
      } else {
        JournalSession(user: clerk.user?.id).id(clerk.user?.id)
      }
    }
    .environment(\.locale, t.locale)
    .environment(\.words, t)
    .tint(ochre)
    .onOpenURL { url in
      Task {
        do { _ = try await clerk.handle(url) } catch {
          callbackError = t(
            "Anmeldung fehlgeschlagen. Versuche es mit deiner E-Mail-Adresse.",
            "Не удалось войти. Попробуйте войти по электронной почте.")
        }
      }
    }
    .errorAlert($callbackError, t)
  }
}

private struct JournalSession: View {
  let user: String?
  @State private var store: Store?
  var body: some View {
    Group {
      if let store {
        GeometryReader { viewport in
          Home(store: store)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .environment(\.journalWidth, viewport.size.width)
        }
      } else {
        LoadingBee()
      }
    }.task { if store == nil { store = Store(account: user) } }
  }
}

extension Store {
  func client(_ clerk: Clerk) -> JournalAPI? {
    guard let account else { return nil }
    return JournalAPI(account: account) {
      guard clerk.user?.id == account else { return nil }
      return try await clerk.auth.getToken()
    }
  }

  func refresh(_ clerk: Clerk) async {
    guard let client = client(clerk) else { return }
    await sync(token: client.token)
    guard !Task.isCancelled, clerk.user?.id == account else { return }
    do { try checkLocalJournal() } catch { importError = String(describing: error) }
  }
}

struct Home: View {
  @Environment(Clerk.self) private var clerk
  @Environment(\.scenePhase) private var phase
  @Environment(\.words) private var t
  @Environment(\.accessibilityReduceMotion) private var reduce
  @State private var nav: Navigation
  let store: Store

  init(store: Store) {
    self.store = store
    _nav = State(initialValue: Navigation(user: store.account))
  }

  var body: some View {
    ZStack {
      if store.ready,
        let hive = store.journal.visible.first(where: { $0.id == nav.selected })
          ?? store.journal.visible.first
      {
        ZStack(alignment: .bottom) {
          Group {
            switch nav.tab {
            case .inspection:
              Inspection(hive: hive).id(hive.id).padding(.bottom, nav.typing ? 0 : HoneyDock.inset)
            case .history: History(hive: hive)
            case .hives: Colonies(hive: hive)
            }
          }.frame(maxWidth: 840, maxHeight: .infinity)
          if !nav.typing { HoneyDock().disabled(nav.busy) }
        }
        .allowsHitTesting(nav.editing == nil)
        .accessibilityHidden(nav.editing != nil)
        .overlay {
          ZStack {
            if let item = nav.editing {
              paper.ignoresSafeArea().transition(
                .asymmetric(
                  insertion: .opacity.animation(.linear(duration: 0.001)), removal: .identity))
              EditEntry(hive: item.hive, note: item.note)
                .background(paper.ignoresSafeArea())
                .transition(
                  .asymmetric(
                    insertion: reduce ? .opacity : .opacity.combined(with: .offset(y: 14)),
                    removal: .identity))
            }
          }
          .animation(
            reduce ? .journalEase(0.12) : .timingCurve(0.32, 0.72, 0, 1, duration: 0.28),
            value: nav.editing?.note.id)
        }
        .font(.allo(16))
        .buttonStyle(.plain)
        .onChange(of: hive.id, initial: true) { nav.selected = hive.id }
        .allowsHitTesting(!nav.settings && nav.drawer == nil)
        .accessibilityHidden(nav.settings || nav.drawer != nil)
        .overlay {
          if nav.settings {
            Settings(openAccount: nav.account).allowsHitTesting(nav.drawer == nil)
              .accessibilityHidden(nav.drawer != nil)
          }
        }
        .overlay { DrawerHost() }
        .sensoryFeedback(.success, trigger: nav.savedID) { _, value in value != nil }
      } else {
        Recovery()
      }
    }
    .alert(t("Lokales Journal kopieren?", "Скопировать местный дневник?"),
      isPresented: Binding(get: { store.ready && store.localOffer != nil },
                           set: { if !$0 { store.localOffer = nil } }),
      presenting: store.localOffer
    ) { source in
      Button(t("Einmalig kopieren", "Скопировать один раз")) {
        do { try store.importLocalOnce(source) } catch { store.importError = t.problem(error) }
      }
      Button(t("Nicht kopieren", "Не копировать"), role: .cancel) {}
    } message: { _ in
      Text(t("Einträge und Fotos kopieren nach ", "Скопировать записи и фото в ")
        + (clerk.user?.primaryEmailAddress?.emailAddress ?? ""))
    }
    .errorAlert(Binding(get: { store.importError == nil ? nil : t("Übernahme fehlgeschlagen. Versuche es unter Konto erneut.", "Повторите перенос в разделе аккаунта.") },
                        set: { store.importError = $0 }), t)
    .environment(nav)
    .environment(store)
    .foregroundStyle(ink)
    .background(paper.ignoresSafeArea())
    .task(id: phase) {
      // Launch can begin inactive. Tie this task to the scene lifetime instead of
      // checking a captured launch-time phase inside a long-lived polling loop.
      guard store.account != nil, phase == .active else { return }
      while !Task.isCancelled {
        await store.refresh(clerk)
        do {
          try await Task.sleep(for: .seconds(store.pending ? 10 : store.issue == nil ? 15 : 30))
        } catch { break }
      }
    }
    .task(id: phase) {
      guard store.account != nil, phase == .active else { return }
      let monitor = NWPathMonitor()
      let events = AsyncStream<Bool> { stream in
        monitor.pathUpdateHandler = { path in stream.yield(path.status == .satisfied) }
        monitor.start(queue: DispatchQueue(label: "Imker.Connectivity"))
      }
      defer { monitor.cancel() }
      var previous: Bool?
      for await online in events {
        if online && previous == false { await store.refresh(clerk) }
        previous = online
      }
    }
    .onChange(of: store.generation) { Task { await store.refresh(clerk) } }
  }
}

struct ContextHeader: View {
  @Environment(\.words) var t
  @Environment(Navigation.self) var nav
  @Environment(Store.self) var store
  let hive: Hive
  var body: some View {
    let displayNames = store.journal.displayNames
    let currentDisplay = displayNames[hive.id] ?? hive.title
    HStack(spacing: 10) {
      Menu {
        Picker(
          t("Ausgewähltes Volk", "Выбранный улей"),
          selection: Binding(get: { hive.id }, set: { nav.selected = $0 })
        ) {
          ForEach(store.journal.visible) { row in
            Text(
              t.hive(displayNames[row.id] ?? row.title)
                + (row.site.map { " · " + $0.name } ?? "")
            ).tag(row.id)
          }
        }
      } label: {
        HStack(spacing: 12) {
          VStack(alignment: .leading, spacing: 2) {
            Text(t("Volk ", "Улей ") + currentDisplay)
              .font(.allo(28, 690)).tracking(-1.12).lineLimit(3).multilineTextAlignment(.leading)
              .frame(minHeight: 32)
            if let site = hive.site {
              Text(site.name).font(.allo(15, 450)).foregroundStyle(muted).lineLimit(2)
            }
          }
          Symbol("down", 16)
        }.frame(minHeight: 44)
      }.buttonStyle(.plain).accessibilityLabel(t("Ausgewähltes Volk", "Выбранный улей"))
        .accessibilityValue(currentDisplay)
      Spacer(minLength: 0)
      SettingsButtons()
    }
    .padding(.horizontal, 22).padding(.top, 18)
    .disabled(nav.busy)
  }
}

struct SettingsButtons: View {
  @Environment(\.words) var t
  @Environment(Navigation.self) var nav
  @Environment(Store.self) var store
  var onlyGear = false
  var body: some View {
    HStack(spacing: 8) {
      if !onlyGear, store.account != nil {
        Button {
          nav.account = true
          nav.settings = true
        } label: {
          Symbol(
            store.issue != nil ? "offline" : store.pending || store.syncing ? "repeat" : "cloud", 20
          )
          .foregroundStyle(store.issue == nil ? leaf : rust).frame(width: 44, height: 44)
          .background((store.issue == nil ? leaf : rust).opacity(0.11), in: .circle)
        }.accessibilityLabel(
          t.account + " · "
            + (store.syncing || store.pending && store.issue == nil
              ? t("Abgleich läuft", "Синхронизация") : t.syncStatus(store.issue)))
      }
      Button {
        nav.account = false
        nav.settings = true
      } label: {
        Symbol("settings").foregroundStyle(onlyGear ? muted : ink).frame(width: 44, height: 44)
          .contentShape(Rectangle())
      }.accessibilityLabel(t.settings)
    }
  }
}

struct HoneyDock: View {
  static let inset: CGFloat = 94
  // Start the transition once the incoming screen has been laid out.
  @State private var displayed: Navigation.Tab?
  private var active: Navigation.Tab { displayed ?? nav.tab }
  @Environment(\.words) var t
  @Environment(Navigation.self) var nav
  @Environment(\.accessibilityReduceMotion) var reduce
  var body: some View {
    GeometryReader { geo in
      let slot = (geo.size.width - 18) / 4.1
      ZStack(alignment: .leading) {
        Capsule().fill(honey).frame(width: slot * 2.1, height: 48)
          .offset(x: CGFloat(active.rawValue) * (slot + 3))
        item(.inspection, t.inspection, "edit", slot)
        item(.history, t.history, "book", slot)
        item(.hives, t.hives, "hive", slot)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(6)
      .background {
        Capsule()
          .fill(surface)
          .shadow(color: darkInk.opacity(0.04), radius: 3, y: 3)
          .shadow(color: darkInk.opacity(0.05), radius: 9, y: 8)
      }
      .overlay { Capsule().strokeBorder(line) }
      .animation(
        reduce || nav.travel == 0 ? nil : .timingCurve(0.36, 0.03, 0.24, 1, duration: nav.travel),
        value: active)
    }
    .task(id: nav.tab) {
      // Let the page commit before starting the dock clock. An interrupted
      // switch cancels this task, so it cannot replay an older destination.
      if displayed != nil && !reduce { await Task.yield() }
      guard !Task.isCancelled else { return }
      displayed = nav.tab
    }
    .frame(maxWidth: 420).frame(height: 60)
    .padding(.horizontal, 16).padding(.top, 16).padding(.bottom, 18)
  }
  private func item(_ tab: Navigation.Tab, _ name: String, _ icon: String, _ slot: CGFloat)
    -> some View
  {
    let current = active == tab
    let index = CGFloat(tab.rawValue)
    let shift: CGFloat = current ? 0.55 : tab.rawValue > active.rawValue ? 1.1 : 0
    return ZStack {
      DockLabel(icon: icon, name: name, current: current, slot: slot)
        .animation(nil) { $0.foregroundStyle(current ? darkInk : muted) }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
      Button {
        nav.travel = abs(nav.tab.rawValue - tab.rawValue) == 2 ? 0.245 : 0.205
        nav.show(tab)
      } label: {
        Color.clear.frame(width: slot * (current ? 2.1 : 1), height: 48).contentShape(Capsule())
      }.buttonStyle(.plain).accessibilityLabel(name).accessibilityAddTraits(
        current ? .isSelected : [])
    }
    .frame(width: slot, height: 48)
    .offset(x: index * (slot + 3) + slot * shift)
  }
}

// Keep the label attached to its icon throughout the change in tab width.
private struct DockLabel: View {
  let icon: String
  let name: String
  let current: Bool
  let slot: CGFloat
  @Environment(\.accessibilityReduceMotion) private var reduce
  @Environment(Navigation.self) var nav
  @State private var width: CGFloat = 0

  var body: some View {
    HStack(spacing: 6) {
      Symbol(icon)
      Text(name).font(.allo(15, 690)).lineLimit(1).minimumScaleFactor(0.65)
        .onGeometryChange(for: CGFloat.self) {
          $0.size.width
        } action: {
          width = $0
        }
        .animation(
          reduce || nav.travel == 0
            ? nil
            : current
              ? .timingCurve(0, 0, 0.58, 1, duration: 0.125).delay(0.065)
              : .timingCurve(0, 0, 0.58, 1, duration: 0.085)
        ) { label in
          label.opacity(current ? 1 : 0)
        }
    }
    .frame(width: slot * 2.1 - 8)
    .geometryGroup()
    .offset(x: current ? 0 : (width + 6) / 2)
  }
}

struct LoadingBee: View {
  @Environment(\.words) private var t
  @Environment(\.accessibilityReduceMotion) private var reduce
  @State private var up = false

  var body: some View {
    Image("bee").resizable().frame(width: 48, height: 48)
      .rotationEffect(.degrees(reduce ? 0 : up ? 5 : -5))
      .offset(x: reduce ? 0 : up ? 4 : -4, y: up ? -7 : 0)
      .animation(
        up ? .timingCurve(0.42, 0, 0.58, 1, duration: 1.4).repeatForever(autoreverses: true) : nil,
        value: up
      )
      .onChange(of: reduce, initial: true) { up = !reduce }
      .accessibilityLabel(t("Logbuch wird geladen …", "Загрузка…"))
  }
}
