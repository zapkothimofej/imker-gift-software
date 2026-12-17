import type { Hive, Site } from "./hive-state";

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
