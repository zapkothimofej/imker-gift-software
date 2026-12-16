import { useMemo, useState, useLayoutEffect } from "react";
import {
  createId,
  type Note, type NoteAction,
  type StoredState
} from "../lib/hive-state";

import { useLanguage } from "./use-language";

import { hiveEntries, changeNote, hasAdditions, changeHive, hiveLists, hiveName, isArchived } from "../lib/journal-sync";
import { copyJournal, type WebAccount } from "../lib/web-sync";

import { useJournalSync } from "./use-journal-sync";

export function useHiveManager(account?: WebAccount) {
  const locale = useLanguage();
  const { t } = locale;
  const { data, ready, readFailed, write, original, phase, sync, pending } = useJournalSync(account);
  const [error, setError] = useState("");
  const selectedKey = "imker-selection:" + (account?.userId ?? "local");
  const [selectedId, select] = useState(() => {
    try { return sessionStorage.getItem(selectedKey) ?? ""; } catch { return ""; }
  });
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
    if (!ready) return;
    try { sessionStorage.setItem(selectedKey, hive.id); } catch { /* Selection is optional. */ }
  }, [ready, selectedKey, hive.id]);
  const { active: hiveNotes, trash } = useMemo(() => hiveEntries(notes, hive.id), [notes, hive.id]);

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

  function saveNote(done: string, next: string, original?: Note) {
    if (original && (account || original.changes))
      return revise(original, { kind: "edit", done, next }) ? original.id : null;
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
    const alreadyExists = visible.some(
      (h) => (adding || h.id !== hive.id) && normalize(hiveName(h)) === normalize(name)
    );
    if (alreadyExists) return fail(t("Улей с таким номером уже есть.", "Dieses Volk gibt es bereits."));
    const id = adding ? createId("hive") : hive.id;
    if (!adding && name === hiveName(hive)) return true;
    const updated = adding ? [...hives, { id, name }] : hives.map(h => {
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

  return {
    account, phase, sync, pending,
    copy: (incoming: StoredState) => {
      const merged = copyJournal(original === null ? null : data, incoming);
      if (original && !hasAdditions(merged, data)) return true;
      if (account && new Blob([JSON.stringify(merged)]).size > 3999000)
        return fail(t("Слишком большой журнал.", "Journal ist zu groß."));
      return commit(merged);
    },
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
    hiveNotes, trash, revise,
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
