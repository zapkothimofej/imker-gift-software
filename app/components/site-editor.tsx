import { useLayoutEffect, useEffect, useRef, useState } from "react";
import "./site-editor.css";
import { Icon } from "./app-icon";
import type { HiveManager } from "../hooks/use-hive-manager";
import type { Point } from "../lib/hive-state";
import { Sheet } from "./sheet";
import { standLabel, standKey, route } from "../lib/site-of";
import { moves, useSite } from "../lib/sites";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

function dismissKeyboard() {
  if (document.activeElement instanceof HTMLInputElement)
    document.activeElement.blur();
}
function gps() {
  dismissKeyboard();
  return new Promise<{ point: Point; accuracy: number }>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ point: { lat: coords.latitude, lng: coords.longitude }, accuracy: Math.ceil(coords.accuracy) }),
      reject,
      { enableHighAccuracy: true, timeout: 15000 },
    ),
  );
}

function MapPicker({
  point,
  german,
  pin,
}: {
  point: Point | null;
  german: boolean;
  pin?: (p: Point) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [initial] = useState(point);
  const interactive = !!pin;
  const callback = useRef(pin);
  useEffect(() => { callback.current = pin; }, [pin]);
  useEffect(() => {
    const node = ref.current!;
    const center: L.LatLngTuple = initial ? [initial.lat, initial.lng] : [51, 10];
    const map = L.map(node, { attributionControl: false, zoomControl: interactive, dragging: interactive,
      doubleClickZoom: interactive, touchZoom: interactive, scrollWheelZoom: interactive,
      keyboard: interactive, boxZoom: interactive }).setView(center, initial ? 16 : 6);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, referrerPolicy: "origin",
    }).addTo(map);
    const marker = L.circleMarker(center, { radius: 8, color: "#382809", fillColor: "#ffb421", fillOpacity: 1 });
    if (initial) marker.addTo(map);
    if (interactive) map.on("click", e => {
      const { lat, lng } = e.latlng.wrap();
      if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return;
      marker.setLatLng(e.latlng).addTo(map);
      callback.current?.({ lat, lng });
    });
    const resize = new ResizeObserver(() => map.invalidateSize());
    resize.observe(node);
    return () => { resize.disconnect(); map.remove(); };
  }, [initial, interactive]);
  return <div ref={ref} className="stand-map" aria-label={german ? "Karte" : "Карта"} />;
}

export function SiteEditor({
  manager,
  close,
}: {
  manager: HiveManager;
  close: () => void;
}) {
  const {
    hive,
    data,
    locale: { language, t },
  } = manager;
  const de = language === "de";
  const f = useSite(hive, data.hives, de, gps);
  function save(hives: typeof data.hives) {
    if (manager.saveSites(hives)) close();
  }
  const [page, setPage] = useState<"view" | "edit" | "map" | "choose" | "more">(f.current ? "view" : "edit");
  const [previous, setPrevious] = useState(f.point);
  const title = {
    view: t("Место · Улей ", "Standort · Volk ") + manager.displayName(hive),
    edit: f.current ? t("Изменить место", "Stand bearbeiten") : t("Указать место", "Standort hinzufügen"),
    map: t("Позиция", "Position"),
    more: t("Другие действия", "Weitere Optionen"),
    choose: t("Сменить место", "Stand wechseln"),
  }[page];
  const editor = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const dialog = editor.current?.closest("dialog");
    if (dialog?.open) {
      dialog.scrollTop = 0;
      dialog.querySelector("h2")?.focus({ preventScroll: true });
    }
  }, [page]);
  function back() {
    if (page === "map") {
      f.pin(previous);
      setPage("edit");
    } else if (page !== "view" && f.current) {
      f.setName(f.current.name);
      f.choose(f.current);
      setPage("view");
    } else close();
  }
  function position() {
    dismissKeyboard();
    f.reset();
    setPrevious(f.point);
    setPage("map");
  }
  const destination = route(f.current);
  const map = (
    <div className="site-map">
      <MapPicker key={f.fix} point={f.point} german={de} pin={page === "map" ? f.pin : undefined} />
      {page === "view" && <button className="map-open" aria-label={t("Изменить позицию", "Position ändern")} onClick={position} />}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
    </div>
  );
  return (
    <Sheet title={title} close={close} back={page === "map" || (page !== "view" && f.current) ? back : undefined} t={t}>
    <div ref={editor} className="site-editor" data-page={page}>
      {page === "view" && f.current && <>
        <div className="stand-heading">
          <div><h3>{f.current.name}</h3>{f.current.address && <small>{f.current.address}</small>}</div>
          <button onClick={() => setPage("edit")}><Icon name="edit" size={18}/>{t("Изменить", "Bearbeiten")}</button>
        </div>
        {f.point && map}
        {destination ? <button className="primary honey" onClick={() => window.open(destination, "_blank", "noopener,noreferrer")}>{t("Проложить маршрут", "Route starten")}</button>
          : <button className="primary honey" onClick={position}>{t("Добавить позицию", "Position hinzufügen")}</button>}
        <div className="stand-nav">
          <button onClick={() => setPage("choose")}>{t("Сменить место", "Stand wechseln")}</button>
          <button onClick={() => setPage("more")}>{t("Ещё", "Mehr")}<Icon name="down" size={18}/></button>
        </div>
      </>}
      {page === "choose" && <>
        {f.sites.map(site => <button className="secondary site-result" key={standKey(site)} onClick={() => {
          f.setName(site.name); f.choose(site); setPage("edit");
        }}>{standLabel(site, f.sites)}</button>)}
        <button className="secondary site-result" onClick={() => {
          f.setName(""); f.choose({ address: "", point: null }); setPage("edit");
        }}>{t("Новое место", "Neuer Stand")}</button>
      </>}
      {page === "map" && <>
        {map}
        <button className="secondary locate" aria-label={f.busy ? t("Отмена", "Abbrechen") : t("Я здесь", "Hier bin ich")} onClick={f.busy ? f.reset : f.locate}>
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/>
          </svg>
          {f.busy ? t("Отмена", "Abbrechen") : t("Я здесь", "Hier bin ich")}
          {f.accuracy != null && !f.busy && <small role="status">± {f.accuracy} m</small>}
        </button>
        {f.message && <small role="status">{f.message}</small>}
        <button className="primary honey" disabled={!f.point || f.busy} onClick={() => setPage("edit")}>{t("Применить", "Übernehmen")}</button>
        {f.point && <button className="site-unlink" onClick={() => { f.pin(null); setPage("edit"); }}>{t("Убрать точку", "Punkt entfernen")}</button>}
      </>}
      {page === "edit" && <>
      {!f.current && f.sites.length > 0 && (
        <div className="site-select">
          <select
            aria-label={t("Выбрать место", "Standort auswählen")}
            value={f.sites.findIndex(
              (s) =>
                s.name === f.name &&
                s.address === f.address &&
                s.point?.lat === f.point?.lat &&
                s.point?.lng === f.point?.lng,
            )}
            onChange={(e) => {
              const site = f.sites[Number(e.target.value)];
              if (site) {
                f.setName(site.name);
                f.choose(site);
              }
            }}
          >
            <option value="-1" disabled>
              {t("Выбрать место", "Standort auswählen")}
            </option>
            {f.sites.map((s, i) => (
              <option key={i} value={i}>
                {standLabel(s, f.sites)}
              </option>
            ))}
          </select>
          <Icon name="down" size={18} />
        </div>
      )}
      <label>
        {t("Название", "Name")}
        <input
          maxLength={100}
          value={f.name}
          placeholder={t("Например, сад", "z. B. Garten")}
          onChange={(e) => f.setName(e.target.value)}
        />
      </label>
      <label>
        {t("Адрес", "Adresse")}
        <input
          autoComplete="off" placeholder={t("Необязательно", "Optional")}
          maxLength={500}
          value={f.address}
          onChange={(e) => f.typeAddress(e.target.value)}
        />
      </label>
      {!f.point && f.address.length > 0 && <small className="site-credit">
        <span>{t("Поиск через Photon от 3 символов", "Adresssuche über Photon ab 3 Zeichen")}</span>
      </small>}
      {f.results.length > 0 && (
        <a className="site-attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
      )}
      {f.results.map((r, i) => (
        <button
          className="secondary site-result"
          key={i}
          onClick={() => {
            dismissKeyboard();
            f.choose(r);
          }}
        >
          {r.address}
        </button>
      ))}
      {f.message && <small role="status">{f.message}</small>}
      <button className="secondary stand-position" onClick={position}>
        {f.point ? t("Изменить позицию", "Position ändern") : t("Добавить позицию", "Position hinzufügen")}
        <Icon name="down" size={19}/>
      </button>
      <button
        className="primary honey"
        disabled={!f.draft.name || f.busy}
        onClick={() => save(f.assign(f.draft))}
      >
        {t("Сохранить", "Speichern")}
      </button>
      {f.current && f.group.length > 1 && f.draft.name && !f.busy && standKey(f.current) !== standKey(f.draft) && (
        <button className="secondary" onClick={() => {
          const names = f.group.map(manager.displayName).join(", ");
          if (window.confirm(t(`Изменить место на «${f.draft.name}» для ульев: ${names}?`, `Standort für diese Völker auf „${f.draft.name}“ ändern? ${names}`)))
            save(f.assign(f.draft, true));
        }}>
          {t(`Для всех ульев (${f.group.length})`, `Für alle ${f.group.length} Völker speichern`)}
        </button>
      )}
      </>}
      {(page === "more" || (!f.current && page === "edit")) && <>
      {moves(hive).length > 0 && (
        <details>
          <summary>
            {t("История", "Standortverlauf")}
            <Icon name="down" size={18} />
          </summary>
          {moves(hive)
            .reverse()
            .map((c) => (
              <p key={c.id}>
                <strong>
                  {c.site?.name ?? t("Без места", "Ohne Standort")}
                </strong>
                <time dateTime={c.at}>
                  {new Date(c.at).toLocaleDateString(language)}
                </time>
                {c.site?.address && <span>{c.site.address}</span>}
                {c.site?.point && (
                  <span>
                    {[c.site.point.lat, c.site.point.lng]
                      .map((v) => v.toFixed(5))
                      .join(", ")}
                  </span>
                )}
              </p>
            ))}
        </details>
      )}
      {f.current && (
        <button className="site-unlink" onClick={() => { if (window.confirm(t("Отвязать место?", "Zuordnung aufheben?"))) save(f.assign(null)); }}>
          {t("Отвязать место", "Zuordnung aufheben")}
        </button>
      )}
      </>}
      {manager.error && <p role="alert">{manager.error}</p>}
    </div>
    </Sheet>
  );
}
