import type { Note } from "./hive-state";
import { requestJournal, type WebAccount } from "./web-sync";

type Album = { images: string[]; pending: boolean };
let database: Promise<IDBDatabase> | undefined;
function open() {
  return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("imker-photos", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("albums");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      database = undefined;
      reject(request.error);
    };
  }));
}

// Keep JPEGs out of localStorage and journal snapshots. Wait for the whole
// transaction before allowing a note to reference its photos.
async function transaction<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction("albums", mode);
    const request = run(tx.objectStore("albums"));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}
const key = (user: string | undefined, id: string) => [user ?? "local", id];
const cacheKey = (user: string | undefined, id: string) => (user ?? "local") + ":" + id;

// Bounded in-memory LRU cache avoids repeated IndexedDB reads on scroll/tab switches.
const MAX_CACHED_ALBUMS = 30;
const albumCache = new Map<string, string[]>();

function cacheSet(user: string | undefined, id: string, images: string[]) {
  const k = cacheKey(user, id);
  albumCache.delete(k);
  albumCache.set(k, images);
  if (albumCache.size > MAX_CACHED_ALBUMS) {
    const oldest = albumCache.keys().next().value;
    if (oldest !== undefined) albumCache.delete(oldest);
  }
}

export function getCachedAlbum(user: string | undefined, id: string): string[] | undefined {
  const k = cacheKey(user, id);
  const hit = albumCache.get(k);
  if (hit !== undefined) {
    albumCache.delete(k);
    albumCache.set(k, hit);
  }
  return hit;
}

const photoListeners = new Map<string, Set<() => void>>();
let windowListenerBound = false;

function handlePhotoEvent(e: Event) {
  const id = (e as CustomEvent<string>).detail;
  const subs = photoListeners.get(id);
  if (subs) for (const cb of subs) cb();
}

export function subscribeAlbum(id: string, cb: () => void): () => void {
  if (!windowListenerBound && typeof window !== "undefined") {
    windowListenerBound = true;
    window.addEventListener("imker-photo", handlePhotoEvent);
  }
  let subs = photoListeners.get(id);
  if (!subs) {
    subs = new Set();
    photoListeners.set(id, subs);
  }
  subs.add(cb);
  return () => {
    subs!.delete(cb);
    if (subs!.size === 0) photoListeners.delete(id);
  };
}

export const readAlbum = async (user: string | undefined, id: string) => {
  const album = await transaction<Album | undefined>("readonly", (s) => s.get(key(user, id)));
  if (album?.images.length) cacheSet(user, id, album.images);
  return album;
};
export const saveAlbum = async (
  user: string | undefined,
  id: string,
  images: string[],
  pending = true,
) => {
  await transaction("readwrite", (s) => s.put({ images, pending }, key(user, id)));
  cacheSet(user, id, images);
};
export const removeAlbum = async (user: string | undefined, id: string) => {
  albumCache.delete(cacheKey(user, id));
  return transaction("readwrite", (s) => s.delete(key(user, id)));
};

async function readAlbumsBatch(user: string, ids: string[]): Promise<Map<string, Album | undefined>> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("albums", "readonly");
    const store = tx.objectStore("albums");
    const results = new Map<string, Album | undefined>();
    for (const id of ids) {
      const req = store.get(key(user, id));
      req.onsuccess = () => results.set(id, req.result as Album | undefined);
    }
    tx.oncomplete = () => resolve(results);
    tx.onabort = () => reject(tx.error);
  });
}

export async function copyGuestPhotos(user: string, notes: Note[]) {
  for (const note of notes) {
    if (!note.photoCount || (await readAlbum(user, note.id))) continue;
    const local = await readAlbum(undefined, note.id);
    if (local) await saveAlbum(user, note.id, local.images);
  }
}

// Photos are immutable. Avoid reading every JPEG on every background poll.
const confirmed = new Set<string>();

export async function syncPhotos(
  account: WebAccount,
  notes: Note[],
  signal: AbortSignal,
) {
  const user = account.userId;
  const candidates = notes.filter(
    (note): note is Note & { photoCount: number } =>
      !!note.photoCount && !confirmed.has(user + ":" + note.id),
  );
  if (!candidates.length || signal.aborted) return;

  const existing = await readAlbumsBatch(user, candidates.map((n) => n.id));
  if (signal.aborted) return;

  const pendingNotes: { id: string; photoCount: number; album: Album | undefined }[] = [];
  for (const { id, photoCount } of candidates) {
    const album = existing.get(id);
    if (album && !album.pending) {
      confirmed.add(user + ":" + id);
      continue;
    }
    pendingNotes.push({ id, photoCount, album });
  }
  if (!pendingNotes.length) return;

  let missing = false;
  let fatal: unknown;
  let cursor = 0;
  const concurrency = Math.min(4, pendingNotes.length);

  async function worker() {
    while (cursor < pendingNotes.length && !signal.aborted && fatal === undefined) {
      const item = pendingNotes[cursor++];
      const { id, photoCount, album } = item;
      const images = new Array<string>(photoCount);
      let notFound = false;
      try {
        await Promise.all(
          Array.from({ length: photoCount }, async (_, slot) => {
            const jpeg = album?.images[slot]?.split(",")[1];
            const response = await requestJournal(
              account,
              { action: "photo", noteId: id, slot, jpeg },
              signal,
            );
            if (!album) images[slot] = "data:image/jpeg;base64," + response.jpeg;
          }),
        );
      } catch (error) {
        if (error instanceof Error && error.message === "404") {
          notFound = true;
          missing = true;
        } else {
          fatal = error;
          return;
        }
      }
      if (notFound || signal.aborted) continue;
      if (album || images.every(Boolean)) {
        await saveAlbum(user, id, album?.images ?? images, false);
        confirmed.add(user + ":" + id);
        window.dispatchEvent(new CustomEvent("imker-photo", { detail: id }));
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker));
  if (fatal !== undefined) throw fatal;
  if (missing) throw new Error("Missing photo");
}

// A three-part key keeps unsaved pictures separate from syncable two-part albums.
export function draftAlbums(user: string | undefined) {
  const prefix = [user ?? "local", "draft"];
  return transaction<{ hive: string; images: string[] }[]>("readonly", store =>
    store.getAll(IDBKeyRange.bound(prefix, [...prefix, []])));
}

export function storeDraftAlbum(user: string | undefined, hive: string, images: string[]) {
  const id = [user ?? "local", "draft", hive];
  return images.length
    ? transaction("readwrite", store => store.put({ hive, images }, id))
    : transaction("readwrite", store => store.delete(id));
}
