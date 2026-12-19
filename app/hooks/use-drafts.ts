import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
  // Each pending write keeps its own key and drafts, so an account switch during
  // the typing debounce cannot store one account's drafts under another key.
  type Snapshot = { drafts: Drafts; hives: Hive[]; key: string };
  const pending = useRef<Snapshot | null>(null);
  const lastKey = useRef<string | null>(null);
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushNow = useRef(() => {
    if (flushTimer.current !== null) {
      clearTimeout(flushTimer.current);
      flushTimer.current = null;
    }
    const snapshot = pending.current;
    pending.current = null;
    if (!snapshot || !hydrated.current) return;
    const { drafts: d, hives: hs, key: k } = snapshot;
    try {
      // Only change hives edited in this tab, so a second open tab cannot
      // overwrite unrelated drafts when it is hidden or closed.
      const hiveIds = new Set(hs.map(h => h.id));
      const current = new Map(Object.entries(read(k)));
      for (const [id, draft] of Object.entries(d)) {
        if (!hiveIds.has(id)) current.delete(id);
        else if (draft !== previous.current[id]) {
          if (draft.done || draft.next) current.set(id, draft);
          else current.delete(id);
        }
      }
      if (current.size) localStorage.setItem(k, JSON.stringify(Object.fromEntries(current)));
      else localStorage.removeItem(k);
      sessionStorage.removeItem(k);
      previous.current = d;
      setUnavailable(false);
    } catch { setUnavailable(true); }
  });

  useEffect(() => {
    const flush = () => flushNow.current();
    // Mobile app switches often fire only visibilitychange; the debounce must not lose the last keystrokes.
    const hidden = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
      document.removeEventListener("visibilitychange", hidden);
      flush();
    };
  }, []);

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
    // Write the first state and every account switch at once. Flush immediately if
    // a draft was cleared (save/discard); debounce active typing only.
    if (lastKey.current !== key) {
      flushNow.current();
      lastKey.current = key;
      pending.current = { drafts, hives, key };
      flushNow.current();
      return;
    }
    pending.current = { drafts, hives, key };
    let cleared = false;
    for (const [id, draft] of Object.entries(drafts)) {
      if (draft !== previous.current[id] && !draft.done && !draft.next) {
        cleared = true;
        break;
      }
    }
    if (cleared) {
      flushNow.current();
      return;
    }
    if (flushTimer.current !== null) clearTimeout(flushTimer.current);
    flushTimer.current = setTimeout(() => flushNow.current(), 250);
  }, [drafts, hives, key, ready, userId]);

  return { drafts, setDrafts, unavailable };
}

// Keep unsaved pictures out of the account upload queue.
export function usePhotoDrafts(userId: string | undefined, ready: boolean, hives: Hive[]) {
  const prefix = "imker-draft-photos:" + encodeURIComponent(userId ?? "local") + ":";
  const hasFlag = "imker-has-photo-drafts:" + encodeURIComponent(userId ?? "local");
  const [pictures, setPictures] = useState<Record<string, string[]>>({});
  const [unavailable, setUnavailable] = useState(false);
  const stored = useRef(new Map<string, string[]>());
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let hasSessionDrafts = false;
    try {
      for (const key of Object.keys(sessionStorage)) {
        if (key.startsWith(prefix)) { hasSessionDrafts = true; break; }
      }
      if (!hasSessionDrafts && localStorage.getItem(hasFlag) === "0") {
        setLoaded(true);
        return;
      }
    } catch { /* fall through to IndexedDB */ }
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
      try { localStorage.setItem(hasFlag, saved.size ? "1" : "0"); } catch { /* ignore */ }
      if (saved.size) setPictures(current => ({ ...Object.fromEntries(saved), ...current }));
    }).catch(() => { if (!cancelled) setUnavailable(true); })
      .finally(() => { if (!cancelled) setLoaded(true); });
    return () => { cancelled = true; };
  }, [prefix, hasFlag, userId]);

  useEffect(() => {
    if (!ready || !loaded) return;
    for (const [id, images] of Object.entries(pictures)) {
      const keep = images.length && hives.some(h => h.id === id);
      if (keep && stored.current.get(id) === images) continue;
      if (keep) stored.current.set(id, images);
      else stored.current.delete(id);
      try {
        if (keep) {
          localStorage.removeItem(prefix + id);
          localStorage.setItem(hasFlag, "1");
        } else {
          localStorage.setItem(prefix + id, "removed");
          if (stored.current.size === 0) localStorage.setItem(hasFlag, "0");
        }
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
  }, [pictures, hives, prefix, hasFlag, ready, loaded, userId]);
  return { pictures, setPictures, photosUnavailable: unavailable, photosLoaded: loaded };
}
