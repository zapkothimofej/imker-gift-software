import { useState, useEffect, useRef } from "react";
import { createId, type Hive, type Site, type Point } from "./hive-state";
import { changeHive, isArchived } from "./journal-sync";

import { siteOf, standOptions, standKey } from "./site-of";
export { moves, siteOf, route, locations } from "./site-of";

type Suggestion = { address: string; point: Point };
type Feature = {
  properties: Record<string, string>;
  geometry: { coordinates: number[] };
};
export function useSite(
  hive: Hive,
  hives: Hive[],
  german: boolean,
  gps: () => Promise<{ point: Point; accuracy: number }>,
) {
  const current = siteOf(hive);
  const [name, setName] = useState(current?.name ?? "");
  const [address, setAddress] = useState(current?.address ?? "");
  const [point, setPoint] = useState(current?.point ?? null);

  const [query, search] = useState("");
  const [results, suggest] = useState<Suggestion[]>([]);
  const [message, status] = useState("");
  const request = useRef(0);
  const sites = standOptions(hives.filter(h => !isArchived(h)));
  const [busy, setBusy] = useState(false);
  const [fix, setFix] = useState(0);
  const [accuracy, setAccuracy] = useState<number>();
  useEffect(() => {
    if (query.trim().length < 3) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          "https://photon.komoot.io/api/?limit=4&lang=" +
            (german ? "de" : "default") +
            "&q=" +
            encodeURIComponent(query.trim()),
          { signal: controller.signal },
        );
        if (!response.ok) throw Error();
        const data = await response.json();
        const list = data.features.map(
          ({
            properties: p,
            geometry: {
              coordinates: [lng, lat],
            },
          }: Feature) => ({
            address: [
              p.name !== p.street && p.name,
              [p.street, p.housenumber].filter(Boolean).join(" "),
              [p.postcode, p.city].filter(Boolean).join(" "),
              p.country,
            ]
              .filter(Boolean)
              .join(", ")
              .slice(0, 500),
            point: { lat, lng },
          }),
        );
        if (!controller.signal.aborted) suggest(list);
      } catch {
        if (!controller.signal.aborted)
          status(
            german
              ? "Suche nicht verfügbar. Freie Eingabe möglich."
              : "Поиск недоступен. Введите адрес вручную.",
          );
      }
    }, 500);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, german]);
  function reset() {
    request.current++;
    setBusy(false);
    suggest([]);
    search("");
    status("");
  }
  function choose(s: Pick<Site, "address" | "point">) {
    reset();
    setAccuracy(undefined);
    setAddress(s.address);
    setPoint(s.point);
  }
  async function locate() {
    reset();
    const id = request.current;
    setAccuracy(undefined);
    setBusy(true);
    status(german ? "Position wird ermittelt …" : "Определяем координаты …");
    try {
      const { point: p, accuracy: meters } = await gps();
      if (id === request.current) {
        if (meters > 50) {
          status(german ? `GPS ± ${meters} m. Bitte erneut messen oder Karte nutzen.` : `GPS ± ${meters} м. Повторите замер или выберите точку на карте.`);
          return;
        }
        setFix(id);
        setAccuracy(meters);
        setPoint(p);
        status("");
      }
    } catch {
      if (id === request.current)
        status(
          german
            ? "GPS nicht verfügbar. Prüfe die Berechtigung oder nutze die Karte."
            : "Нет доступа к GPS. Проверьте разрешение или используйте карту.",
        );
    } finally {
      if (id === request.current) setBusy(false);
    }
  }
  const group = hives.filter(h => {
    const site = siteOf(h);
    return current && site && !isArchived(h) && standKey(site) === standKey(current);
  });
  function assign(site: Site | null, all = false) {
    return hives.map((h) =>
      (h.id === hive.id || (all && group.includes(h))) && JSON.stringify(siteOf(h)) !== JSON.stringify(site)
        ? changeHive(h, { kind: "move", site }, createId("move"))
        : h,
    );
  }
  const draft = { name: name.trim(), address: address.trim(), point };
  return {
    group,
    sites,
    current,
    name,
    setName,
    address,
    point,
    fix,
    accuracy,
    busy,
    reset,
    results,
    message,
    locate,
    choose,
    assign,
    draft,
    typeAddress(value: string) {
      reset();
      setAddress(value);
      if (!point) search(value);
    },
    pin(p: Point | null) {
      reset();
      setAccuracy(undefined);
      setPoint(p);
    },
  };
}
