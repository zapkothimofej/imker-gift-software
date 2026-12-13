import { useEffect, useRef, useState } from "react";
import {
  createId,
  initialState,
  parseState,
  STORAGE_KEY,
  type Note,
  type StoredState
} from "../lib/hive-state";

import { useLanguage } from "./use-language";

export function useHiveManager() {
  const locale = useLanguage();
  const { t } = locale;
  const [data, setData] = useState(initialState);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const raw = useRef<string | null>(null);
  const [selectedId, select] = useState("");
  const { hives, notes } = data;
  const hive = hives.find((h) => h.id === selectedId) ?? hives[0];
  const hiveNotes = notes.filter((n) => n.hiveId === hive.id);

  // Loading must never write the default state, even on Strict Mode remounts.
  useEffect(() => {
    try {
      raw.current = localStorage.getItem(STORAGE_KEY);
      if (raw.current !== null) setData(parseState(raw.current));
      setReady(true);
    } catch {
      setError("read");
    }
  }, []);

  function fail(message: string) {
    setError(message);
    return false;
  }

  function commit(changes: Partial<StoredState>) {
    if (!ready) return false;
    const updated = { ...data, ...changes };
    try {
      if (localStorage.getItem(STORAGE_KEY) !== raw.current) {
        return fail(
          t(
            "Данные изменились в другом окне. Скопируйте свой текст и обновите страницу.",
            "Daten in einem anderen Fenster geändert. Bitte den Text kopieren und die Seite neu laden."
          )
        );
      }
      const serialized = JSON.stringify(updated);
      localStorage.setItem(STORAGE_KEY, serialized);
      raw.current = serialized;
    } catch {
      return fail(
        t(
          "Не удалось сохранить. Проверьте свободное место и повторите попытку.",
          "Speichern fehlgeschlagen. Bitte den freien Speicher prüfen und erneut versuchen."
        )
      );
    }
    setData(updated);
    setError("");
    return true;
  }

  function saveNote(done: string, next: string, original?: Note) {
    const note = original
      ? { ...original, done, next }
      : { id: createId("note"), hiveId: hive.id, createdAt: new Date().toISOString(), done, next };
    const updated = original ? notes.map((n) => (n.id === original.id ? note : n)) : [note, ...notes];
    return commit({ notes: updated }) ? note.id : null;
  }

  function renameHive(value: string, adding = false) {
    const name = value.trim();
    if (!name) return fail(t("Введите номер улья.", "Bitte Nummer oder Namen eingeben."));
    const normalize = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
    const alreadyExists = hives.some(
      (h) => (adding || h.id !== hive.id) && normalize(h.name) === normalize(name)
    );
    if (alreadyExists) return fail(t("Улей с таким номером уже есть.", "Dieses Volk gibt es bereits."));
    const id = adding ? createId("hive") : hive.id;
    const updated = adding ? [...hives, { id, name }] : hives.map((h) => (h.id === id ? { ...h, name } : h));
    if (!commit({ hives: updated })) return false;
    select(id);
    return true;
  }

  function removeHive() {
    if (hives.length <= 1)
      return fail(t("Нельзя удалить последний улей.", "Das letzte Volk kann nicht gelöscht werden."));
    return commit({
      hives: hives.filter((h) => h.id !== hive.id),
      notes: notes.filter((n) => n.hiveId !== hive.id)
    });
  }

  function reorderHive(id: string, target: string) {
    const from = hives.findIndex((h) => h.id === id);
    const to = hives.findIndex((h) => h.id === target);
    if (from < 0 || to < 0 || from === to) return;
    const updated = [...hives];
    updated.splice(to, 0, ...updated.splice(from, 1));
    commit({ hives: updated });
  }

  return {
    locale,
    data,
    ready,
    error:
      error === "read"
        ? t(
            "Не удалось прочитать данные. Запись отключена, чтобы сохранить оригинал.",
            "Daten konnten nicht gelesen werden. Zum Schutz des Originals ist das Speichern deaktiviert."
          )
        : error,
    setError,
    hive,
    hiveNotes,
    select,
    saveNote,
    renameHive,
    removeHive,
    reorderHive,
    original: raw.current
  };
}

export type HiveManager = ReturnType<typeof useHiveManager>;
