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

export function standOptions(hives: Hive[]) {
  const options = new Map<string, Site>();
  for (const hive of hives) {
    const site = siteOf(hive);
    if (site) options.set(standKey(site), site);
  }
  return [...options.values()];
}

export function standKey({ name, address, point }: Site) {
  return JSON.stringify([name, address, point?.lat, point?.lng]);
}

export function standLabel(site: Site, options: Site[]) {
  if (!options.some(other => other !== site && other.name === site.name)) return site.name;
  const p = site.point;
  return [site.name, site.address, p && [p.lat, p.lng].map(n => n.toFixed(5)).join(", ")].filter(Boolean).join(" · ");
}
