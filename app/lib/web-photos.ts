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
export const readAlbum = (user: string | undefined, id: string) =>
  transaction<Album | undefined>("readonly", (s) => s.get(key(user, id)));
export const saveAlbum = (
  user: string | undefined,
  id: string,
  images: string[],
  pending = true,
) => transaction("readwrite", (s) => s.put({ images, pending }, key(user, id)));
export const removeAlbum = (user: string | undefined, id: string) =>
  transaction("readwrite", (s) => s.delete(key(user, id)));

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
  let missing = false;
  for (const { id, photoCount } of notes) {
    if (signal.aborted) return;
    if (!photoCount || confirmed.has(user + ":" + id)) continue;
    const album = await readAlbum(user, id);
    if (album && !album.pending) {
      confirmed.add(user + ":" + id);
      continue;
    }
    const images: string[] = [];
    for (let slot = 0; slot < photoCount; slot++) {
      const jpeg = album?.images[slot]?.split(",")[1];
      try {
        const response = await requestJournal(
          account,
          { action: "photo", noteId: id, slot, jpeg },
          signal,
        );
        if (!album) images.push("data:image/jpeg;base64," + response.jpeg);
      } catch (error) {
        // Another device may still be uploading. Keep processing other notes.
        if (!(error instanceof Error && error.message === "404")) throw error;
        missing = true;
        break;
      }
    }
    if (!signal.aborted && (album || images.length === photoCount)) {
      await saveAlbum(user, id, album?.images ?? images, false);
      confirmed.add(user + ":" + id);
      window.dispatchEvent(new CustomEvent("imker-photo", { detail: id }));
    }
  }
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
