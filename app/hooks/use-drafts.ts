import { useLayoutEffect, useRef, useState } from "react";
import { draftAlbums, storeDraftAlbum } from "../lib/web-photos";
import type { Hive } from "../lib/hive-state";

export type Draft = { done: string; next: string };
type Drafts = Record<string, Draft & { dictated?: boolean }>;

declare global {
  interface Window {
    __imkerEndEarlyInput?: () => void;
  }
}

function read(key: string): Drafts {
  if (typeof window === "undefined") return {};
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? sessionStorage.getItem(key) ?? "{}") as Drafts;
    return Object.fromEntries(Object.entries(saved).filter(([, draft]) =>
      typeof draft?.done === "string" && typeof draft?.next === "string"));
  } catch {
    return {};
  }
}

// Drafts survive closing the tab and are isolated by account. They are separate
// from backups and the synchronised journal until the user explicitly saves.
export function useDrafts(userId: string | undefined, ready: boolean, hives: Hive[]) {
  const key = "imker-drafts:" + (userId ?? "local");
  const [drafts, setDrafts] = useState<Drafts>({});
  const [unavailable, setUnavailable] = useState(false);
  const hydrated = useRef(false);
  const previous = useRef<Drafts>({});

  useLayoutEffect(() => {
    if (!hydrated.current) {
      hydrated.current = true;
      const saved = read(key);
      if (!userId && window.__imkerEndEarlyInput && !saved["hive-1"]) {
        const field = document.querySelector<HTMLTextAreaElement>("#done");
        if (field?.value) saved["hive-1"] = { done: field.value, next: "" };
      }
      if (Object.keys(saved).length) {
        setDrafts(saved);
        return;
      }
    }
    if (!ready) return;
    try {
      // Only change hives edited in this tab, so a second open tab cannot
      // overwrite unrelated drafts when it is hidden or closed.
      const current = new Map(Object.entries(read(key)));
      for (const [id, draft] of Object.entries(drafts)) {
        if (!hives.some(h => h.id === id)) current.delete(id);
        else if (draft !== previous.current[id]) {
          if (draft.done || draft.next) current.set(id, draft);
          else current.delete(id);
        }
      }
      if (current.size) localStorage.setItem(key, JSON.stringify(Object.fromEntries(current)));
      else localStorage.removeItem(key);
      sessionStorage.removeItem(key);
      previous.current = drafts;
      setUnavailable(false);
    } catch { setUnavailable(true); }
  }, [drafts, hives, key, ready, userId]);

  return { drafts, setDrafts, unavailable };
}

// Keep unsaved pictures out of the account upload queue.
export function usePhotoDrafts(userId: string | undefined, ready: boolean, hives: Hive[]) {
  const prefix = "imker-draft-photos:" + encodeURIComponent(userId ?? "local") + ":";
  const [pictures, setPictures] = useState<Record<string, string[]>>({});
  const [unavailable, setUnavailable] = useState(false);
  const stored = useRef(new Map<string, string[]>());
  const [loaded, setLoaded] = useState(false);
  useLayoutEffect(() => {
    let cancelled = false;
    draftAlbums(userId).then(rows => {
      if (cancelled) return;
      // A reload can interrupt an IndexedDB deletion. A synchronous marker
      // prevents an already discarded or saved picture from reappearing.
      const saved = new Map<string, string[]>();
      for (const { hive, images } of rows) {
        if (localStorage.getItem(prefix + hive) === "removed") {
          void storeDraftAlbum(userId, hive, []).then(() => localStorage.removeItem(prefix + hive))
            .catch(() => setUnavailable(true));
        } else saved.set(hive, images);
      }
      stored.current = new Map(saved);
      for (const key of Object.keys(sessionStorage)) {
        if (!key.startsWith(prefix)) continue;
        const id = key.slice(prefix.length);
        const images = JSON.parse(sessionStorage.getItem(key) ?? "null");
        if (!saved.has(id) && Array.isArray(images) && images.length <= 3 &&
            images.every(url => typeof url === "string" && url.startsWith("data:image/jpeg;base64,"))) {
          saved.set(id, images);
        }
      }
      setPictures(current => ({ ...Object.fromEntries(saved), ...current }));
    }).catch(() => { if (!cancelled) setUnavailable(true); })
      .finally(() => { if (!cancelled) setLoaded(true); });
    return () => { cancelled = true; };
  }, [prefix, userId]);

  useLayoutEffect(() => {
    if (!ready || !loaded) return;
    for (const [id, images] of Object.entries(pictures)) {
      const keep = images.length && hives.some(h => h.id === id);
      if (keep && stored.current.get(id) === images) continue;
      if (keep) stored.current.set(id, images);
      else stored.current.delete(id);
      try {
        if (keep) localStorage.removeItem(prefix + id);
        else localStorage.setItem(prefix + id, "removed");
      } catch { setUnavailable(true); }
      void storeDraftAlbum(userId, id, keep ? images : []).then(() => {
        if (!keep) localStorage.removeItem(prefix + id);
        sessionStorage.removeItem(prefix + id);
      }).catch(() => { stored.current.delete(id); setUnavailable(true); });
      if (!keep) setPictures(current => {
        const next = { ...current };
        delete next[id];
        return next;
      });
    }
  }, [pictures, hives, prefix, ready, loaded, userId]);
  return { pictures, setPictures, photosUnavailable: unavailable, photosLoaded: loaded };
}
