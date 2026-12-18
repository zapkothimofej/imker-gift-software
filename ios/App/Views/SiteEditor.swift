import CoreLocation
import MapKit
import SwiftUI

extension Site {
  func selectionLabel(_ options: [Site]) -> String {
    guard options.filter({ $0.name == name }).count > 1 else { return name }
    return [name, address, point?.label ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")
  }
}

extension Journal {
  var knownSites: [Site] {
    var sites = [Site]()
    for row in visible {
      if let site = row.site, !sites.contains(site) { sites.append(site) }
    }
    return sites
  }
}

extension Site {
  var destination: URL? {
    let target = point.map { "\($0.lat),\($0.lng)" } ?? address.trimmed
    guard !target.isEmpty else { return nil }
    var url = URLComponents(string: "https://maps.apple.com/")
    url?.queryItems = [URLQueryItem(name: "daddr", value: target)]
    return url?.url
  }
}

extension Site.Point {
  fileprivate init(_ coordinate: CLLocationCoordinate2D) {
    self.init(lat: coordinate.latitude, lng: coordinate.longitude)
  }
  fileprivate var coordinate: CLLocationCoordinate2D { .init(latitude: lat, longitude: lng) }
  fileprivate var label: String { String(format: "%.5f, %.5f", lat, lng) }
}

@MainActor @Observable
private final class Locator: NSObject, @preconcurrency CLLocationManagerDelegate {
  private var manager: CLLocationManager?
  private var timeout: Task<Void, Never>?
  var result: Site.Point?
  var accuracy: Int?
  var failed = false
  var busy: Bool { manager != nil }

  func locate() {
    cancel()
    let location = CLLocationManager()
    manager = location
    location.desiredAccuracy = kCLLocationAccuracyBest
    location.delegate = self
    // Setting the delegate delivers the initial authorization status.
  }

  func cancel() {
    timeout?.cancel()
    manager?.delegate = nil
    manager?.stopUpdatingLocation()
    manager = nil
    failed = false
    result = nil
    accuracy = nil
  }

  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    guard self.manager === manager else { return }
    switch manager.authorizationStatus {
    case .notDetermined: manager.requestWhenInUseAuthorization()
    case .authorizedAlways, .authorizedWhenInUse:
      manager.requestLocation()
      timeout?.cancel()
      timeout = Task { [weak self] in
        do { try await Task.sleep(for: .seconds(15)) } catch { return }
        self?.cancel()
        self?.failed = true
      }
    default:
      cancel()
      failed = true
    }
  }

  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard self.manager === manager else { return }
    cancel()
    guard let last = locations.last, last.horizontalAccuracy >= 0,
      CLLocationCoordinate2DIsValid(last.coordinate)
    else {
      failed = true
      return
    }
    accuracy = Int(ceil(last.horizontalAccuracy))
    if last.horizontalAccuracy <= 50 { result = Site.Point(last.coordinate) }
  }

  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    guard self.manager === manager else { return }
    cancel()
    failed = true
  }
}

struct SiteEditor: View {
  let hive: Hive
  @Environment(Store.self) private var store
  @Environment(\.words) private var t
  @Environment(Navigation.self) private var nav
  @State private var locator = Locator()
  @State private var name: String
  @State private var address: String
  @State private var point: Site.Point?
  @State private var camera: MapCameraPosition
  private enum Page { case overview, edit, position, select, more }
  @State private var page: Page
  @State private var previous: Site.Point?
  @Environment(\.openURL) private var openURL
  @State private var query = ""
  @State private var suggestions: [Site] = []
  @State private var searchFailed = false
  @State private var confirm = false
  @State private var confirmGroup = false
  private var group: [Hive] {
    store.journal.visible.filter { hive.site != nil && $0.site == hive.site }
  }
  private var draft: Site { Site(name: name.trimmed, address: address.trimmed, point: point) }
  @State private var error: String?
  private enum Input { case name, address }
  @FocusState private var focused: Input?

  init(hive: Hive) {
    self.hive = hive
    _page = State(initialValue: hive.site == nil ? .edit : .overview)
    _name = State(initialValue: hive.site?.name ?? "")
    _address = State(initialValue: hive.site?.address ?? "")
    _point = State(initialValue: hive.site?.point)
    _camera = State(initialValue: Self.position(hive.site?.point))
  }

  private static func position(_ point: Site.Point?) -> MapCameraPosition {
    let center = point?.coordinate ?? CLLocationCoordinate2D(latitude: 51, longitude: 10)
    let size: Double = point == nil ? 950_000 : 600
    return .region(
      MKCoordinateRegion(center: center, latitudinalMeters: size, longitudinalMeters: size))
  }

  private var known: [Site] { store.journal.knownSites }
  @State private var measured: Int?
  @ViewBuilder private var choices: some View {
    ForEach(Array(known.enumerated()), id: \.offset) { _, site in
      Button(site.selectionLabel(known)) {
        name = site.name
        choose(site)
      }.frame(minHeight: 44)
    }
  }

  @State private var contentHeight: CGFloat?
  @State private var expanded = false

  private var heading: String {
    switch page {
    case .overview: t("Standort · Volk ", "Место · Улей ") + store.journal.display(hive)
    case .edit:
      hive.site == nil
        ? t("Standort hinzufügen", "Указать место") : t("Stand bearbeiten", "Изменить место")
    case .position: t("Position", "Позиция")
    case .select: t("Stand wechseln", "Сменить место")
    case .more: t("Weitere Optionen", "Другие действия")
    }
  }

  private func back() {
    reset()
    if page == .position {
      point = previous
      measured = nil
      page = .edit
    } else if page != .overview, let site = hive.site {
      name = site.name
      choose(site)
      page = .overview
    } else {
      nav.drawer = nil
    }
  }

  private func position() {
    focused = nil
    reset()
    previous = point
    camera = Self.position(point)
    page = .position
  }

  @ViewBuilder private var overview: some View {
    if let site = hive.site {
      VStack(spacing: 16) {
        HStack {
          VStack(alignment: .leading, spacing: 4) {
            Text(site.name).journalText(30, 650)
            if !site.address.isEmpty { Text(site.address).journalText(16).foregroundStyle(muted) }
          }
          Spacer()
          Button {
            page = .edit
          } label: {
            HStack(spacing: 6) {
              Symbol("edit", 18)
              Text(t("Bearbeiten", "Изменить")).journalText(16)
            }
            .foregroundStyle(muted).frame(minHeight: 44)
          }
        }
        if let point {
          Map(initialPosition: Self.position(point), interactionModes: []) {
            Annotation("", coordinate: point.coordinate) { dot }
          }.allowsHitTesting(false).frame(height: 220).clipShape(.rect(cornerRadius: 16))
            .overlay {
              Button(action: position) { Color.clear.contentShape(Rectangle()) }.accessibilityLabel(
                t("Position ändern", "Изменить позицию"))
            }
        }
        if let url = site.destination {
          Button(t("Route starten", "Проложить маршрут")) { openURL(url) }.buttonStyle(
            HoneyButton(size: 18))
        } else {
          Button(t("Position hinzufügen", "Добавить позицию"), action: position).buttonStyle(
            HoneyButton(size: 18))
        }
        line.frame(height: 1)
        HStack {
          Button(t("Stand wechseln", "Сменить место")) { page = .select }
          Spacer()
          Button {
            page = .more
          } label: {
            HStack {
              Text(t("Mehr", "Ещё"))
              Symbol("down", 17)
            }
          }
        }.font(.allo(16)).foregroundStyle(muted).frame(minHeight: 44)
      }
    }
  }

  private var dot: some View {
    Circle().fill(Color(red: 1, green: 0.75, blue: 0.27)).frame(width: 18, height: 18)
      .overlay(Circle().stroke(Color(red: 0.22, green: 0.15, blue: 0.09), lineWidth: 3))
  }

  @ViewBuilder private var form: some View {
    if hive.site == nil && !known.isEmpty {
      if known.count <= 3 {
        choices.foregroundStyle(ink).padding(.bottom, 6)
      } else {
        Menu {
          choices
        } label: {
          HStack {
            Text(t("Standort auswählen", "Выбрать место"))
            Spacer()
            Symbol("down", 17).foregroundStyle(muted)
          }.padding(.horizontal, 16).frame(minHeight: 50).card(radius: 16)
        }.padding(.bottom, 12)
      }
    }
    siteInput(t("Name", "Название"), text: $name, field: .name).padding(.bottom, 12)
    siteInput(
      t("Adresse", "Адрес"),
      text: Binding(
        get: { address },
        set: { value in
          guard value != address, focused == .address else { return }
          reset()
          address = value
          if point == nil { query = value.trimmed }
        }), field: .address
    ).textContentType(.fullStreetAddress)
    ForEach(Array(suggestions.enumerated()), id: \.offset) { _, site in
      Button(site.address) { choose(site) }.frame(minHeight: 44)
    }
    if point == nil && !address.isEmpty {
      Text(
        searchFailed
          ? t(
            "Adresssuche nicht verfügbar. Freie Eingabe möglich.",
            "Поиск недоступен. Можно ввести адрес вручную.")
          : t(
            "Adresssuche über Apple Karten ab 3 Zeichen", "Поиск через Карты Apple от 3 символов")
      )
      .font(.allo(15)).foregroundStyle(muted).frame(minHeight: 22).padding(.top, 6).padding(
        .bottom, 12)
    }
    Button(action: position) {
      HStack {
        Text(
          point == nil
            ? t("Position hinzufügen", "Добавить позицию")
            : t("Position ändern", "Изменить позицию"))
        Spacer()
        Symbol("down", 18).rotationEffect(.degrees(-90))
      }.padding(.horizontal, 15).frame(minHeight: 52).card(radius: 16)
    }.padding(.vertical, 12)
    Button(t.save) { save(Site(name: name.trimmed, address: address.trimmed, point: point)) }
      .buttonStyle(HoneyButton(size: 18)).disabled(name.trimmed.isEmpty || locator.busy)
      .padding(.top, 6)
    if group.count > 1, draft != hive.site, !draft.name.isEmpty, !locator.busy {
      Button(t("Für alle \(group.count) Völker speichern", "Для всех ульев (\(group.count))")) {
        confirmGroup = true
      }.frame(maxWidth: .infinity, minHeight: 48)
        .confirmationDialog(
          t("Standort für alle ändern?", "Изменить место для всех?"), isPresented: $confirmGroup,
          titleVisibility: .visible
        ) {
          Button(t.save) { save(draft, all: true) }
          Button(t.cancel, role: .cancel) {}
        } message: {
          Text(draft.name + " · " + group.map { store.journal.display($0) }.joined(separator: ", "))
        }
    }
  }

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 0) {
        DrawerTitle(label: heading, size: 24, onClose: back).padding(.bottom, 14)
        switch page {
        case .overview: overview
        case .edit:
          form
          if hive.site == nil && hive.changes?.contains(where: { $0.kind == "move" }) == true {
            history
          }
        case .select:
          choices
          Button(t("Neuer Stand", "Новое место")) {
            name = ""
            choose(Site(name: "", address: "", point: nil))
          }.frame(minHeight: 48)
        case .position: location
        case .more:
          history
          Button(t("Zuordnung aufheben", "Отвязать место"), role: .destructive) { confirm = true }
            .foregroundStyle(rust).frame(maxWidth: .infinity, minHeight: 44)
        }
      }.padding(.horizontal, 22).padding(.top, 17).padding(.bottom, 22)
        .onGeometryChange(for: CGFloat.self) {
          $0.size.height
        } action: {
          contentHeight = $0
        }
    }
    .frame(maxHeight: contentHeight).scrollBounceBehavior(.basedOnSize)
    .buttonStyle(.plain).font(.allo(18)).foregroundStyle(ink)
    .task(id: query) { await search(query) }
    .onChange(of: locator.result) {
      if let position = locator.result {
        measured = locator.accuracy
        point = position
        camera = Self.position(position)

      }
    }
    .onDisappear { locator.cancel() }
    .confirmationDialog(
      t("Standort entfernen?", "Убрать место?"), isPresented: $confirm, titleVisibility: .visible
    ) {
      Button(t("Zuordnung aufheben", "Отвязать место"), role: .destructive) { save(nil) }
      Button(t.cancel, role: .cancel) {}
    }
    .errorAlert($error, t)
  }

  private func siteInput(_ label: String, text: Binding<String>, field: Input) -> some View {
    VStack(alignment: .leading, spacing: 5) {
      Text(label).journalText(16).foregroundStyle(muted).frame(minHeight: 26)
      TextField(label, text: text, prompt: Text("")).focused($focused, equals: field)
        .font(.allo(19)).padding(.horizontal, 15).frame(minHeight: 52).card(radius: 16)
        .overlay {
          if focused == field {
            RoundedRectangle(cornerRadius: 16).strokeBorder(ink, lineWidth: 2).allowsHitTesting(
              false)
          }
        }
    }
  }

  @ViewBuilder private var location: some View {
    MapReader { proxy in
      Map(position: $camera, interactionModes: [.pan, .zoom]) {
        if let point { Annotation("", coordinate: point.coordinate) { dot } }
      }
      .onTapGesture { location in
        if let coordinate = proxy.convert(location, from: .local),
          CLLocationCoordinate2DIsValid(coordinate)
        {
          reset()
          measured = nil
          point = Site.Point(coordinate)
        }
      }
    }.frame(height: min(465, max(240, UIScreen.main.bounds.height * 0.55))).clipShape(
      .rect(cornerRadius: 16))
    Button {
      if locator.busy {
        reset()
      } else {
        reset()
        measured = nil
        locator.locate()
      }
    } label: {
      HStack(spacing: 10) {
        Image(systemName: "scope")
        Text(locator.busy ? t.cancel : t("Hier bin ich", "Я здесь"))
        if let measured { Text("± \(measured) m").journalText(15).foregroundStyle(muted) }
      }.font(.allo(18, 600)).frame(maxWidth: .infinity, minHeight: 54).card(radius: 16)
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(line, lineWidth: 1))
    }.padding(.vertical, 12)
    if let meters = locator.accuracy, meters > 50 {
      Text(
        t(
          "GPS ± \(meters) m. Bitte erneut messen oder Karte nutzen.",
          "GPS ± \(meters) м. Повторите замер или выберите точку на карте.")
      ).journalText(15)
    }
    if locator.failed {
      Text(
        t(
          "GPS nicht verfügbar. Prüfe die Berechtigung oder nutze die Karte.",
          "Нет доступа к GPS. Проверьте разрешение или используйте карту.")
      ).journalText(15)
    }
    Button(t("Übernehmen", "Применить")) {
      reset()
      page = .edit
    }
    .buttonStyle(HoneyButton(size: 18)).disabled(point == nil || locator.busy)
    if point != nil {
      Button(t("Punkt entfernen", "Убрать точку")) {
        reset()
        measured = nil
        point = nil
        page = .edit
      }.foregroundStyle(rust).font(.allo(16)).frame(maxWidth: .infinity, minHeight: 44)
    }
  }

  @ViewBuilder private var history: some View {
    Button {
      expanded.toggle()
    } label: {
      HStack {
        Text(t("Standortverlauf", "История мест")).font(.allo(18, 600))
        Spacer()
        Symbol("down", 17).rotationEffect(.degrees(expanded ? 180 : 0))
      }.frame(minHeight: 48).contentShape(Rectangle())
    }
    if expanded {
      ForEach((hive.changes ?? []).filter { $0.kind == "move" }.reversed()) { change in
        VStack(alignment: .leading, spacing: 4) {
          Text(change.site?.name ?? t("Ohne Standort", "Без места")).journalText(18, 650)
          if let date = Stamp.date(change.at) {
            Text(t.date(date, time: true)).journalText(15).foregroundStyle(muted)
          }
          if let site = change.site {
            if !site.address.isEmpty { Text(site.address) }
            if let point = site.point { Text(point.label).font(.allo(15, tabular: true)) }
            Button(t("Wieder auswählen", "Выбрать снова")) {
              name = site.name
              choose(site)
            }.buttonStyle(.borderless)
          }
        }
      }
    }
  }

  private func reset() {
    locator.cancel()
    searchFailed = false
    query = ""
    suggestions = []
  }

  private func choose(_ site: Site) {
    reset()
    focused = nil
    address = site.address
    measured = nil
    point = site.point
    camera = Self.position(point)
    page = .edit
  }

  private func search(_ text: String) async {
    guard text.count >= 3 else { return }
    do {
      try await Task.sleep(for: .milliseconds(480))
      let request = MKLocalSearch.Request()
      request.naturalLanguageQuery = text
      request.resultTypes = [.address, .pointOfInterest]
      let results = try await MKLocalSearch(request: request).start().mapItems
      guard !Task.isCancelled, text == query else { return }
      suggestions = results.prefix(4).compactMap { item in
        let label: String?
        let coordinate: CLLocationCoordinate2D
        if #available(iOS 26, *) {
          label = item.address?.fullAddress ?? item.name
          coordinate = item.location.coordinate
        } else {
          label = item.placemark.title ?? item.name
          coordinate = item.placemark.coordinate
        }
        guard let label, label.utf16.count <= 500, CLLocationCoordinate2DIsValid(coordinate) else {
          return nil
        }
        let full =
          item.name.flatMap { name in
            name.isEmpty || label.localizedCaseInsensitiveContains(name) ? nil : name + ", " + label
          } ?? label
        return Site(
          name: "", address: full.utf16.count <= 500 ? full : label, point: Site.Point(coordinate))
      }
    } catch { if !Task.isCancelled && query == text { searchFailed = true } }
  }

  private func save(_ site: Site?, all: Bool = false) {
    guard (site?.name.utf16.count ?? 0) <= 100, (site?.address.utf16.count ?? 0) <= 500 else {
      error = t(
        "Verwende höchstens 100 Zeichen für den Namen und 500 für die Adresse.",
        "До 100 символов для названия и до 500 для адреса.")
      return
    }
    do {
      if all {
        let rows = group
        guard rows.contains(hive) else { throw JournalError.changed }
        try store.commit { journal in
          for i in journal.hives.indices where rows.contains(journal.hives[i]) {
            journal.hives[i].change("move", site: site)
            journal.hives[i].changes = try Change.checked(journal.hives[i].changes, hive: true)
          }
        }
      } else {
        try store.changeHive(hive, kind: "move", site: site)
      }
      nav.drawer = nil
    } catch { self.error = t.problem(error) }
  }
}
