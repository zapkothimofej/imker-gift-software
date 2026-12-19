import { useEffect, useMemo, useRef, useState, useLayoutEffect } from "react";
import {
  createId,
  type Site, type Note, type NoteAction,
  type StoredState
} from "../lib/hive-state";

import { useLanguage } from "./use-language";

import { currentNote, isDeleted, changeNote, changeHive, hiveLists, hiveName, isArchived } from "../lib/journal-sync";
import type { WebAccount } from "../lib/web-sync";

import { useJournalSync } from "./use-journal-sync";

const EMPTY_NOTES: Note[] = [];
const resolvedNotes = new WeakMap<Note, Note>();

function stableCurrentNote(note: Note): Note {
  if (!note.changes?.length) return note;
  let resolved = resolvedNotes.get(note);
  if (!resolved) {
    resolved = currentNote(note);
    resolvedNotes.set(note, resolved);
  }
  return resolved;
}

function isStandardUtcIso(value: string) {
  return value.length === 24 && value.charCodeAt(23) === 90 && value.charCodeAt(10) === 84;
}

export function useHiveManager(account?: WebAccount) {
  const locale = useLanguage();
  const { t } = locale;
  const { data, ready, readFailed, write, original, phase, sync, pending } = useJournalSync(account);
  const [error, setError] = useState("");
  const selectedKey = "imker-selection:" + (account?.userId ?? "local");
  const [selectedId, select] = useState("");
  const selectionLoaded = useRef(false);
  const { hives, notes } = data;
  const { visible, archived } = useMemo(() => hiveLists(hives), [hives]);
  const hive = visible.find((h) => h.id === selectedId) ?? visible[0];
  const displayName = useMemo(() => {
    const seen = new Set<string>();
    const repeated = new Set<string>();
    for (const item of visible) {
      const key = hiveName(item).toLowerCase();
      if (seen.has(key)) repeated.add(key);
      seen.add(key);
    }
    return (item: typeof hive) => {
      const name = hiveName(item);
      return repeated.has(name.toLowerCase()) ? name + " · " + item.id.slice(-5) : name;
    };
  }, [visible]);
  useLayoutEffect(() => {
    if (selectionLoaded.current) return;
    selectionLoaded.current = true;
    try {
      const saved = sessionStorage.getItem(selectedKey) ?? localStorage.getItem(selectedKey);
      if (saved) select(saved);
    } catch { /* Selection is optional. */ }
  }, [selectedKey]);

  useEffect(() => {
    if (!ready || !selectionLoaded.current) return;
    try { sessionStorage.setItem(selectedKey, hive.id); localStorage.setItem(selectedKey, hive.id); } catch { /* Selection is optional. */ }
  }, [ready, selectedKey, hive.id]);

  // Index notes once per notes array so hive switches, history lookups, and HiveSelector are O(1).
  const noteIndex = useMemo(() => {
    const byHive = new Map<string, { active: Note[]; trash: Note[] }>();
    const originals = new Map<string, Note>();
    const latestByHive = new Map<string, Note>();
    const latestTimes = new Map<string, number>();
    for (let i = 0; i < notes.length; i++) {
      const note = notes[i];
      const hasChanges = !!note.changes?.length;
      if (hasChanges) originals.set(note.id, note);
      let bucket = byHive.get(note.hiveId);
      if (!bucket) {
        bucket = { active: [], trash: [] };
        byHive.set(note.hiveId, bucket);
      }
      const deleted = hasChanges && isDeleted(note);
      const current = hasChanges ? stableCurrentNote(note) : note;
      if (deleted) {
        bucket.trash.push(current);
      } else {
        bucket.active.push(current);
        const previous = latestByHive.get(note.hiveId);
        if (!previous) {
          latestByHive.set(note.hiveId, note);
        } else if (isStandardUtcIso(note.createdAt) && isStandardUtcIso(previous.createdAt)) {
          if (note.createdAt > previous.createdAt) {
            latestByHive.set(note.hiveId, note);
            latestTimes.delete(note.hiveId);
          }
        } else {
          let prevTime = latestTimes.get(note.hiveId);
          if (prevTime === undefined) {
            prevTime = Date.parse(previous.createdAt);
            latestTimes.set(note.hiveId, prevTime);
          }
          const nextTime = Date.parse(note.createdAt);
          if (nextTime > prevTime) {
            latestByHive.set(note.hiveId, note);
            latestTimes.set(note.hiveId, nextTime);
          }
        }
      }
    }
    return { byHive, originals, latestByHive };
  }, [notes]);

  const currentBucket = noteIndex.byHive.get(hive.id);
  const hiveNotes = currentBucket ? currentBucket.active : EMPTY_NOTES;
  const trash = currentBucket ? currentBucket.trash : EMPTY_NOTES;

  const allActiveNotes = useMemo(() => {
    const visibleIds = new Set(visible.map(h => h.id));
    return notes.filter(note => visibleIds.has(note.hiveId) && !isDeleted(note)).map(stableCurrentNote);
  }, [notes, visible]);

  function fail(message: string) {
    setError(message);
    return false;
  }

  function commit(changes: Partial<StoredState>) {
    if (!ready) return false;
    const updated = { ...data, ...changes };
    try {
      if (!write(updated)) {
        return fail(t(
          "Данные изменились в другом окне. Скопируйте свой текст и обновите страницу.",
          "Daten in einem anderen Fenster geändert. Bitte den Text kopieren und die Seite neu laden."
        ));
      }
    } catch {
      return fail(
        t(
          "Не удалось сохранить. Проверьте свободное место и повторите попытку.",
          "Speichern fehlgeschlagen. Bitte den freien Speicher prüfen und erneut versuchen."
        )
      );
    }
    setError("");
    return true;
  }

  function revise(original: Note, action: NoteAction) {
    const stored = notes.find(n => n.id === original.id);
    if (!stored || stored.changes?.length !== original.changes?.length)
      return fail(t("Запись изменилась. Откройте её заново.", "Eintrag wurde geändert. Bitte erneut öffnen."));
    const updated = changeNote(stored, action, createId("change"));
    return commit({ notes: notes.map(n => n.id === stored.id ? updated : n) });
  }

  function saveNote(done: string, next: string, original?: Note, photos?: {id:string; photoCount:number}) {
    if (original && (account || original.changes))
      return revise(original, { kind: "edit", done, next }) ? original.id : null;
    const note = original
      ? { ...original, done, next }
      : { ...(photos ?? { id: createId("note") }), hiveId: hive.id, createdAt: new Date().toISOString(), done, next };
    const updated = original ? notes.map((n) => (n.id === original.id ? note : n)) : [note, ...notes];
    return commit({ notes: updated }) ? note.id : null;
  }

  function renameHive(value: string, adding = false, site?: Site) {
    const name = value.trim();
    if (!name) return fail(t("Введите номер улья.", "Bitte Nummer oder Namen eingeben."));
    const normalize = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
    const alreadyExists = visible.some(
      (h) => (adding || h.id !== hive.id) && normalize(hiveName(h)) === normalize(name)
    );
    if (alreadyExists) return fail(t("Улей с таким номером уже есть.", "Dieses Volk gibt es bereits."));
    const id = adding ? createId("hive") : hive.id;
    if (!adding && name === hiveName(hive)) return true;
    const updated = adding ? [...hives, site ? changeHive({ id, name }, { kind: "move", site }, createId("move")) : { id, name }] : hives.map(h => {
      if (h.id !== id) return h;
      return account || h.changes ? changeHive(h, { kind: "rename", name }, createId("hive-change")) : { ...h, name };
    });
    if (!commit({ hives: updated })) return false;
    select(id);
    return true;
  }

  function setArchived(id: string, archive: boolean) {
    if (archive && visible.length <= 1)
      return fail(t("Один улей должен остаться на пасеке.", "Mindestens ein Volk muss aktiv bleiben."));
    const updated = hives.map(h => h.id === id ?
      changeHive(h, { kind: archive ? "archive" : "restore" }, createId("hive-change")) : h);
    if (!commit({ hives: updated })) return false;
    select(archive ? visible.find(h => h.id !== id)!.id : id);
    return true;
  }

  function removeHive() {
    if (account) return setArchived(hive.id, true);
    if (visible.length <= 1)
      return fail(t("Нельзя удалить последний улей.", "Das letzte Volk kann nicht gelöscht werden."));
    return commit({
      hives: hives.filter((h) => h.id !== hive.id),
      notes: notes.filter((n) => n.hiveId !== hive.id)
    });
  }

  function reorderHive(id: string, target: string) {
    if (account) return;
    const from = hives.findIndex((h) => h.id === id);
    const to = hives.findIndex((h) => h.id === target);
    if (from < 0 || to < 0 || from === to) return;
    const updated = [...hives];
    updated.splice(to, 0, ...updated.splice(from, 1));
    commit({ hives: updated });
  }

  function applyCopy(merged: StoredState, unchanged: boolean) {
    if (unchanged) return true;
    if (account && new Blob([JSON.stringify(merged)]).size > 3999000)
      return fail(t("Слишком большой журнал.", "Journal ist zu groß."));
    return commit(merged);
  }

  return {
    account, phase, sync, pending,
    applyCopy,
    locale,
    data,
    ready,
    error:
      readFailed
        ? t(
            "Не удалось прочитать данные. Запись отключена, чтобы сохранить оригинал.",
            "Daten konnten nicht gelesen werden. Zum Schutz des Originals ist das Speichern deaktiviert."
          )
        : error,
    setError,
    hive, displayName, visible, archived,
    restoreHive: (id: string) => setArchived(id, false),
    archivedFallback: isArchived(hive),
    hiveNotes, trash, originals: noteIndex.originals, latestByHive: noteIndex.latestByHive, allActiveNotes, revise,
    select,
    saveNote,
    saveSites: (updated: StoredState["hives"]) => commit({ hives: updated }),
    renameHive,
    removeHive,
    reorderHive,
    original
  };
}

export type HiveManager = ReturnType<typeof useHiveManager>;
