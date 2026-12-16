import { useState, useEffect, useRef } from "react";
import { createId, type Hive, type Site, type Point } from "./hive-state";
import { changeHive } from "./journal-sync";

export function moves(h: Hive) {
  return h.changes?.filter((c) => c.kind === "move") ?? [];
}
export function siteOf(h: Hive) {
  return moves(h).at(-1)?.site ?? null;
}
export function route(site: Site | null) {
  const p = site?.point;
  const destination = p ? p.lat + "," + p.lng : site?.address;
  return destination
    ? "https://www.google.com/maps/dir/?api=1&destination=" +
        encodeURIComponent(destination)
    : "";
}
export function locations(hives: Hive[]) {
  const sites = new Map<string, Site>();
  for (const h of hives) {
    const site = siteOf(h);
    if (site) sites.set(site.name, site);
  }
  return [...sites.values()];
}

type Suggestion = { address: string; point: Point };
type Feature = {
  properties: Record<string, string>;
  geometry: { coordinates: number[] };
};
export function useSite(
  hive: Hive,
  hives: Hive[],
  german: boolean,
  gps: () => Promise<Point>,
) {
  const current = siteOf(hive);
  const [name, setName] = useState(current?.name ?? "");
  const [address, setAddress] = useState(current?.address ?? "");
  const [point, setPoint] = useState(current?.point ?? null);
  const [map, setMap] = useState(false);
  const [query, search] = useState("");
  const [results, suggest] = useState<Suggestion[]>([]);
  const [message, status] = useState("");
  const request = useRef(0);
  const sites = locations(hives);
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
    suggest([]);
    search("");
    status("");
    setMap(false);
  }
  function choose(s: Pick<Site, "address" | "point">) {
    reset();
    setAddress(s.address);
    setPoint(s.point);
  }
  async function locate() {
    reset();
    const id = request.current;
    status(german ? "Position wird ermittelt …" : "Определяем координаты …");
    try {
      const p = await gps();
      if (id === request.current) {
        setPoint(p);
        status("");
        setMap(true);
      }
    } catch {
      if (id === request.current)
        status(
          german
            ? "GPS nicht verfügbar. Prüfe die Berechtigung oder nutze die Karte."
            : "Нет доступа к GPS. Проверьте разрешение или используйте карту.",
        );
    }
  }
  function assign(site: Site | null) {
    return hives.map((h) =>
      h.id === hive.id && JSON.stringify(siteOf(h)) !== JSON.stringify(site)
        ? changeHive(h, { kind: "move", site }, createId("move"))
        : h,
    );
  }
  const draft = { name: name.trim(), address: address.trim(), point };
  return {
    sites,
    current,
    name,
    setName,
    address,
    point,
    map,
    setMap,
    results,
    message,
    locate,
    choose,
    assign,
    draft,
    typeAddress(value: string) {
      reset();
      setAddress(value);
      setPoint(null);
      search(value);
    },
    pin(p: Point | null) {
      request.current++;
      status("");
      setPoint(p);
      if (!p) setMap(false);
    },
  };
}
