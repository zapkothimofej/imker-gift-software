import type { StoredState } from "./hive-state";
import type { Translate } from "../hooks/use-language";
import { journal, hasAdditions, mergeHive, mergeNote, JournalConflict, sortNotes } from "./journal-sync";

export type WebAccount = {
  offline?: boolean;
  userId: string;
  email: string;
  token: () => Promise<string | null>;
  signOut: () => Promise<void>;
};

export type SyncPhase = "loading" | "syncing" | "synced" | "offline" | "failed" | "access" | "large" | "changed" | "conflict" | "storage";

export function syncMessage(phase: SyncPhase, t: Translate) {
  switch (phase) {
    case "loading": return t("Загрузка дневника…", "Journal wird geladen …");
    case "syncing": return t("Синхронизация…", "Abgleich läuft …");
    case "synced": return t("Синхронизировано", "Synchronisiert");
    case "access": return t("Войдите снова для синхронизации.", "Melde dich für den Abgleich erneut an.");
    case "changed": return t("Данные изменились в другом окне. Обновите страницу.", "Ein anderes Fenster hat das Journal geändert. Bitte lade die Seite neu.");
    case "conflict": return t("Разные версии записей. Скачайте резервную копию.", "Die Einträge stimmen nicht überein. Lade zuerst eine Sicherung herunter.");
    case "large": return t("Для синхронизации размер дневника не должен превышать 4 МБ.", "Das Journal ist größer als 4 MB. Bitte sichere deine Daten.");
    case "storage": return t("Недостаточно места в браузере.", "Der Browser hat zu wenig freien Speicher.");
    case "offline": return t("Нет сети. Синхронизация продолжится при подключении.", "Du bist offline. Sobald du wieder Netz hast, geht der Abgleich weiter.");
    case "failed": return t("Дневник недоступен. Повторите попытку.", "Das Konto ist gerade nicht erreichbar. Versuche es erneut.");
  }
}

export async function requestJournal(account: WebAccount, body: object, signal?: AbortSignal) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const timer = setTimeout(cancel, 20000);
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    if (signal?.aborted) throw new Error("cancelled");
    const token = await Promise.race([
      account.token(),
      new Promise<never>((_, reject) => {
        controller.signal.addEventListener("abort", () => reject(new Error("cancelled")), { once: true });
      }),
    ]);
    if (!token) throw new Error("401");
    const response = await fetch("/api/web/journal", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Journal-Sites": "1",
        Authorization: "Bearer " + token,
        "X-Medova-User": account.userId,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(String(response.status));
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}

// Index IDs once. Repeated imports of a large backup must not scan the entire
// destination for each row. A conflicting original still gets its own copy.
function copyInto<T extends { id: string }>(rows: T[], combine?: (a: T, b: T) => T) {
  const byId = new Map(rows.map(row => [row.id, row]));
  return {
    add(row: T) {
      for (let i = 0; ; i++) {
        const id = i ? row.id + "-copy-" + i : row.id;
        const match = byId.get(id);
        const candidate = i ? { ...row, id } : row;
        if (!match) {
          byId.set(id, candidate);
          return id;
        }
        if (combine) {
          try {
            byId.set(id, combine(match, candidate));
            return id;
          } catch (error) {
            if (!(error instanceof JournalConflict)) throw error;
          }
        } else if (JSON.stringify(candidate) === JSON.stringify(match)) return id;
      }
    },
    values: () => Array.from(byId.values()),
  };
}

export function copyJournal(current: StoredState | null, incoming: StoredState) {
  const source = journal(incoming);
  if (!current) return { ...source, notes: sortNotes(source.notes) };
  const target = journal(current);
  const hives = copyInto(target.hives, mergeHive);
  const notes = copyInto(target.notes, mergeNote);
  const mapped = new Map<string, string>();
  for (const h of source.hives) mapped.set(h.id, hives.add(h));
  for (const n of source.notes) notes.add({ ...n, hiveId: mapped.get(n.hiveId)! });
  return { hives: hives.values(), notes: sortNotes(notes.values()) };
}

export function copyIntoManager(
  manager: { original: string | null; data: StoredState; applyCopy: (merged: StoredState, unchanged: boolean) => boolean },
  incoming: StoredState,
) {
  const merged = copyJournal(manager.original === null ? null : manager.data, incoming);
  return manager.applyCopy(merged, !!manager.original && !hasAdditions(merged, manager.data));
}
