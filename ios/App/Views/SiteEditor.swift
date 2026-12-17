import CoreLocation
import MapKit
import SwiftUI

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
    result = Site.Point(last.coordinate)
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
  @State private var showMap = false
  @State private var query = ""
  @State private var suggestions: [Site] = []
  @State private var searchFailed = false
  @State private var confirm = false
  @State private var error: String?
  private enum Input { case name, address }
  @FocusState private var focused: Input?

  init(hive: Hive) {
    self.hive = hive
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

  private var known: [Site] {
    var sites = [Site]()
    for row in store.journal.hives {
      if let site = row.site, !sites.contains(site) { sites.append(site) }
    }
    return sites
  }

  @State private var contentHeight: CGFloat?
  @State private var expanded = false

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 0) {
        DrawerTitle(
          label: t("Standort · Volk ", "Место · Улей ") + store.journal.display(hive), size: 24
        )
        .padding(.bottom, 14)
        if !known.isEmpty {
          Menu {
            ForEach(Array(known.enumerated()), id: \.offset) { _, site in
              Button(site.name + (site.address.isEmpty ? "" : " · " + site.address)) {
                name = site.name
                choose(site)
              }
            }
          } label: {
            HStack {
              Text(
                name.isEmpty
                  ? t("Standort auswählen", "Выбрать место")
                  : name + (address.isEmpty ? "" : " · " + address)
              )
              .lineLimit(1).font(.allo(18))
              Spacer()
              Symbol("down", 17).foregroundStyle(muted)
            }.padding(.horizontal, 16).frame(minHeight: 50).card(radius: 16)
          }.accessibilityLabel(t("Standort auswählen", "Выбрать место")).padding(.bottom, 12)
        }
        siteInput(t("Name", "Название"), text: $name, field: .name).padding(.bottom, 12)
        siteInput(
          t("Adresse (optional)", "Адрес (необязательно)"),
          text: Binding(
            get: { address },
            set: { value in
              guard value != address, focused == .address else { return }
              reset()
              address = value
              point = nil
              showMap = false
              query = value.trimmed
            }), field: .address
        ).textContentType(.fullStreetAddress)
        ForEach(Array(suggestions.enumerated()), id: \.offset) { _, site in
          Button(site.address) { choose(site) }.frame(minHeight: 44)
        }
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
        location
        Button(t.save) { save(Site(name: name.trimmed, address: address.trimmed, point: point)) }
          .buttonStyle(HoneyButton(size: 18)).disabled(name.trimmed.isEmpty || locator.busy)
          .padding(.top, 6)
        if hive.site != nil {
          Button(t("Zuordnung aufheben", "Отвязать место"), role: .destructive) { confirm = true }
            .foregroundStyle(rust).frame(maxWidth: .infinity, minHeight: 44).padding(.top, 12)
        }
        if hive.changes?.contains(where: { $0.kind == "move" }) == true {
          line.frame(height: 1).padding(.top, 12)
          history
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
        point = position
        camera = Self.position(position)
        showMap = true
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
      Text(label).journalText(18, 600).frame(minHeight: 26)
      TextField(label, text: text, prompt: Text("")).focused($focused, equals: field)
        .font(.allo(19)).padding(.horizontal, 15).frame(minHeight: 60).card(radius: 16)
        .overlay {
          if focused == field {
            RoundedRectangle(cornerRadius: 16).strokeBorder(ink, lineWidth: 2).allowsHitTesting(
              false)
          }
        }
    }
  }

  @ViewBuilder private var location: some View {
    HStack(spacing: 8) {
      Button {
        focused = nil
        reset()
        locator.locate()
      } label: {
        Text(
          locator.busy
            ? t("Suche Position …", "Определяем координаты …") : t("GPS nutzen", "Моё место")
        )
        .frame(maxWidth: .infinity, minHeight: 54).background(surface, in: .rect(cornerRadius: 17))
      }.disabled(locator.busy)
      Button {
        focused = nil
        reset()
        camera = Self.position(point)
        showMap.toggle()
      } label: {
        Text(showMap ? t("Karte schließen", "Скрыть карту") : t("Karte öffnen", "Открыть карту"))
          .frame(maxWidth: .infinity, minHeight: 54).background(
            surface, in: .rect(cornerRadius: 17))
      }
    }.font(.allo(18, 650))
    if locator.failed {
      Text(
        t(
          "GPS nicht verfügbar. Prüfe die Berechtigung oder nutze die Karte.",
          "Нет доступа к GPS. Проверьте разрешение или используйте карту.")
      ).journalText(15)
    }
    if showMap {
      Text(
        t(
          "Tippe auf die Karte, um den Standort zu markieren.",
          "Коснитесь карты, чтобы поставить точку.")
      ).journalText(15)
      MapReader { proxy in
        Map(position: $camera, interactionModes: [.pan, .zoom]) {
          if let point { Marker(name, coordinate: point.coordinate).tint(.orange) }
        }
        .onTapGesture { location in
          if let coordinate = proxy.convert(location, from: .local),
            CLLocationCoordinate2DIsValid(coordinate)
          {
            reset()
            point = Site.Point(coordinate)
          }
        }
      }.frame(height: 260).listRowInsets(EdgeInsets())
    }
    if let point {
      HStack {
        Text(point.label).journalText(16).foregroundStyle(muted).textSelection(.enabled)
        Spacer()
        Button(t("Entfernen", "Убрать")) {
          reset()
          self.point = nil
        }.font(.allo(16, 550)).foregroundStyle(rust).accessibilityLabel(
          t("Punkt entfernen", "Убрать точку"))
      }.frame(minHeight: 44).padding(.top, 6)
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
    point = site.point
    camera = Self.position(point)
    showMap = point != nil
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

  private func save(_ site: Site?) {
    guard (site?.name.utf16.count ?? 0) <= 100, (site?.address.utf16.count ?? 0) <= 500 else {
      error = t(
        "Verwende höchstens 100 Zeichen für den Namen und 500 für die Adresse.",
        "До 100 символов для названия и до 500 для адреса.")
      return
    }
    do {
      try store.changeHive(hive, kind: "move", site: site)
      nav.drawer = nil
    } catch { self.error = t.problem(error) }
  }
}
