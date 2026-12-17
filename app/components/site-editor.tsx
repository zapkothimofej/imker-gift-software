import { useEffect, useRef, useState } from "react";
import "./site-editor.css";
import { Icon } from "./app-icon";
import type { HiveManager } from "../hooks/use-hive-manager";
import type { Point } from "../lib/hive-state";
import { moves, useSite } from "../lib/sites";
import { mapHtml, readPin } from "../lib/site-map";

function dismissKeyboard() {
  if (document.activeElement instanceof HTMLInputElement)
    document.activeElement.blur();
}
function gps() {
  dismissKeyboard();
  return new Promise<Point>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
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
  pin: (p: Point) => void;
}) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [html] = useState(() => mapHtml(point, german));
  useEffect(() => {
    function receive(e: MessageEvent) {
      if (e.source !== ref.current?.contentWindow) return;
      const p = readPin(e.data);
      if (p) pin(p);
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [pin]);
  return (
    <iframe
      ref={ref}
      title={german ? "Karte" : "Карта"}
      sandbox="allow-scripts"
      srcDoc={html}
      style={{ width: "100%", height: "clamp(210px, 28dvh, 275px)", border: 0, borderRadius: 16 }}
    />
  );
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
  return (
    <div className="site-editor">
      {f.sites.length > 0 && (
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
                {s.name}
                {s.address && " · " + s.address}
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
        {t("Адрес (необязательно)", "Adresse (optional)")}
        <input
          autoComplete="off"
          maxLength={500}
          value={f.address}
          onChange={(e) => f.typeAddress(e.target.value)}
        />
      </label>
      <small className="site-credit">
        <span>{t("Поиск через Photon от 3 символов", "Adresssuche über Photon ab 3 Zeichen")}</span>
      </small>
      {f.results.length > 0 && !f.map && (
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
      <div className="site-tools">
        <button className="secondary" onClick={f.locate}>
          {t("Моё место", "GPS nutzen")}
        </button>
        <button
          className="secondary"
          onClick={() => {
            dismissKeyboard();
            f.setMap(!f.map);
          }}
        >
          {f.map
            ? t("Скрыть карту", "Karte schließen")
            : t("Карта", "Karte öffnen")}
        </button>
      </div>
      {f.message && <small role="status">{f.message}</small>}
      {f.map && (
        <>
          <small className="site-guide">
            {t(
              "Коснитесь карты, чтобы поставить точку.",
              "Tippe auf die Karte für den Standort.",
            )}
          </small>
          <div className="site-map">
            <MapPicker point={f.point} german={de} pin={f.pin} />
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
          </div>
        </>
      )}
      {f.point && (
        <div className="site-point">
          <span>
            {f.point.lat.toFixed(5)}, {f.point.lng.toFixed(5)}
          </span>
          <button
            aria-label={t("Убрать точку", "Punkt entfernen")}
            onClick={() => f.pin(null)}
          >
            {t("Убрать", "Entfernen")}
          </button>
        </div>
      )}
      <button
        className="primary honey"
        disabled={!f.draft.name}
        onClick={() => save(f.assign(f.draft))}
      >
        {t("Сохранить", "Speichern")}
      </button>
      {f.current && (
        <button className="site-unlink" onClick={() => save(f.assign(null))}>
          {t("Отвязать место", "Zuordnung aufheben")}
        </button>
      )}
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
    </div>
  );
}
