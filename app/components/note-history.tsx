import "./note-history.css";
import { historicalDates, extraJournalMatch } from "../lib/classify-dictation";
import { memo, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { HiveManager } from "../hooks/use-hive-manager";
import { previousTexts } from "../lib/journal-sync";
import { Translation } from "./translation";
import { formatDate, journalDate, searchNotes, type Note } from "../lib/hive-state";
import { SavedPhotos } from "./entry-photos";
import { Sheet } from "./sheet";
import { Icon } from "./app-icon";

import type { Translate } from "../hooks/use-language";

type Props = {
  desktop: boolean;
  desktopActions: ReactNode;
  allHives: boolean;
  scope: (all: boolean) => void;
  manager: HiveManager;
  t: Translate;
  limit: number;
  more: () => void;
  draftText: string;
  inTrash: boolean;
  setTrashOpen: (open: boolean) => void;
  query: string;
  search: (value: string) => void;
  editedResult: string;
  saved: string;
  assignment?: { id: string; original: string; result: { done: string; next: string } };
  undoAssignment: (note: Note) => void;
  edit: (note: Note) => void;
  entryAction: string;
  create: () => void;
};

function countEdits(note: Note): number {
  const changes = note.changes;
  if (!changes?.length) return 0;
  let count = 0;
  for (let i = 0; i < changes.length; i++) if (changes[i].kind === "edit") count++;
  return count;
}

const NoteVersions = memo(function NoteVersions({
  note,
  original,
  count,
  language,
  today,
  t,
  onRestore,
}: {
  note: Note;
  original: Note;
  count: number;
  language: "de" | "ru";
  today: Date;
  t: Translate;
  onRestore: (note: Note, done: string, next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const history = useMemo(() => (open ? previousTexts(original) : []), [open, original]);
  return (
    <details className="versions" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        {t("Предыдущие версии", "Frühere Versionen")} ({count})
        <Icon name="down" size={18} />
      </summary>
      {open &&
        history.map((version, index) => (
          <div key={index}>
            <strong>{journalDate(version.at, language, today, true)}</strong>
            {version.done && (
              <p>
                <span>{t("Сделано", "Erledigt")} · </span>
                {version.done}
              </p>
            )}
            {version.next && (
              <p>
                <span>{t("Следующий осмотр", "Nächste Durchsicht")} · </span>
                {version.next}
              </p>
            )}
            <button
              className="restore"
              onClick={() => onRestore(note, version.done, version.next)}
            >
              {t("Вернуть эту версию", "Diese Version wiederherstellen")}
            </button>
          </div>
        ))}
    </details>
  );
});

export const NoteHistory = memo(function NoteHistory({
  manager, desktop, desktopActions, allHives, scope,
  t,
  draftText,
  inTrash,
  setTrashOpen,
  query,
  search,
  editedResult,
  saved, assignment, undoAssignment,
  edit,
  entryAction,
  create,
  limit,
  more,
}: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [prevHiveId, setPrevHiveId] = useState(manager.hive.id);
  const [removing, setRemoving] = useState<Note>();
  const [searchOpen, setSearchOpen] = useState(false);
  if (prevHiveId !== manager.hive.id) {
    setPrevHiveId(manager.hive.id);
    if (removing !== undefined) setRemoving(undefined);
    if (searchOpen) setSearchOpen(false);
  }
  const pullStart = useRef<number | null>(null);
  const pullRatio = useRef(0);
  const pullNode = useRef<HTMLDivElement>(null);
  const pullFrame = useRef(0);
  const [pullState, setPullState] = useState<"idle" | "pulling" | "ready">("idle");
  useEffect(() => () => cancelAnimationFrame(pullFrame.current), []);
  const deferredQuery = useDeferredValue(query);
  const names = useMemo(() => new Map(manager.visible.map(hive => [hive.id, manager.displayName(hive)])),
    [manager.visible, manager.displayName]);
  const entries = inTrash
    ? manager.trash
    : allHives
      ? manager.allActiveNotes
      : manager.hiveNotes;
  const { language } = manager.locale;
  const day = new Date().setHours(0, 0, 0, 0);
  const today = useMemo(() => new Date(day), [day]);
  const searchResult = useMemo(() => {
    if (inTrash) {
      return { notes: entries.slice(0, limit), hasMore: entries.length > limit, outside: "" };
    }
    // Keep an edited result in place until the next search, even if the edit
    // removed the matching word. This also keeps its keyboard focus target.
    return searchNotes(entries, deferredQuery, language, today, limit, editedResult, extraJournalMatch(deferredQuery, today));
  }, [entries, deferredQuery, editedResult, inTrash, language, today, limit]);
  const prevNotesRef = useRef<Note[]>([]);
  const notes = useMemo(() => {
    const prev = prevNotesRef.current;
    const next = searchResult.notes;
    if (prev.length === next.length && prev.every((item, index) => item === next[index])) {
      return prev;
    }
    prevNotesRef.current = next;
    return next;
  }, [searchResult.notes]);
  const { hasMore, outside } = searchResult;
  const originals = manager.originals;
  const trashCount = manager.trash.length;
  const expanded = searchOpen || !!query || allHives;
  useEffect(() => {
    if (!desktop || inTrash) return;
    function shortcut(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "f" || event.altKey || event.shiftKey) return;
      if (!input.current || input.current.closest("[inert]") || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      input.current.focus();
      input.current.select();
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [desktop, inTrash]);
  function closeSearch() {
    scope(false);
    search("");
    setSearchOpen(false);
  }
  function showTrash(open: boolean) {
    closeSearch();
    setTrashOpen(open);
  }
  function resetSearch() {
    setSearchOpen(true);
    search("");
    input.current?.focus();
  }
  const actionsRef = useRef({ edit, undoAssignment, revise: manager.revise, showTrash });
  useLayoutEffect(() => {
    actionsRef.current = { edit, undoAssignment, revise: manager.revise, showTrash };
  });
  const accountUserId = manager.account?.userId;
  const trashRemaining = inTrash ? entries.length : 0;
  const articleList = useMemo(() => notes.map((note) => {
    const planDates = note.next && historicalDates(note.next, new Date(note.createdAt));
    const original = originals.get(note.id) ?? note;
    const editCount = inTrash ? 0 : countEdits(original);
    return (
      <article key={note.id}>
        {allHives && <small className="result-hive">{t("Улей", "Volk")} {names.get(note.hiveId)}</small>}
        <header>
          <div className="note-date">
            <h2><time dateTime={note.createdAt} title={formatDate(note.createdAt)}>
              {journalDate(note.createdAt, language, today)}
            </time></h2>
            {!inTrash && saved === note.id && outside !== note.id && (
              <small role="status">
                <Icon name="check" size={15} />
                {t("Сохранено", "Gespeichert")}
              </small>
            )}
          </div>
          {!inTrash && (
            <>
              <button className="circle" id={"edit-" + note.id}
                aria-label={t("Изменить", "Bearbeiten")} onClick={() => actionsRef.current.edit(note)}>
                <Icon name="edit" size={20} />
              </button>
              <button className="circle" aria-label={t("Удалить", "Löschen")} onClick={() => setRemoving(note)}>
                <Icon name="trash" size={18} />
              </button>
            </>
          )}
        </header>
        {outside === note.id && <p className="search-updated" role="status">
          <Icon name="check" size={18} />
          {t("Сохранено. Запись больше не соответствует запросу.", "Gespeichert. Der Eintrag passt nicht mehr zur Suche.")}
        </p>}
        <Translation key={note.id} text={[note.done, note.next]} t={t}>
          {([done, next]) => (
            <>
              {note.done && (
                <>
                  {note.next && <h3><Icon name="check" size={16} />{t("Сделано", "Erledigt")}</h3>}
                  <p>{note.done}</p>
                  {done && <p className="translated" role="status" lang="de">{done}</p>}
                </>
              )}
              {!!note.photoCount && <SavedPhotos id={note.id} user={accountUserId} t={t} />}
              {note.next && (
                <section className="note-plan">
                  <h3 className="next"><Icon name="next" size={16} />{t("Следующий осмотр", "Nächste Durchsicht")}</h3>
                  <p>{note.next}</p>
                  {planDates && <div className="plan-dates">{planDates}</div>}
                  {next && <p className="translated" role="status" lang="de">{next}</p>}
                </section>
              )}
            </>
          )}
        </Translation>
        {!inTrash && assignment?.id === note.id &&
          assignment.result.done === note.done && assignment.result.next === note.next && (
          <button className="undo-assignment" onClick={() => actionsRef.current.undoAssignment(note)}>
            {note.next ? t("Отменить распределение", "Zuordnung rückgängig machen") : t("Вернуть исходный текст", "Originaltext wiederherstellen")}
          </button>
        )}
        {inTrash ? (
          <button
            className="restore"
            onClick={() => {
              if (
                actionsRef.current.revise(note, { kind: "restore" }) &&
                trashRemaining === 1
              ) {
                actionsRef.current.showTrash(false);
              }
            }}
          >
            {t("Восстановить", "Wiederherstellen")}
          </button>
        ) : (
          editCount > 0 && (
            <NoteVersions
              note={note}
              original={original}
              count={editCount}
              language={language}
              today={today}
              t={t}
              onRestore={(target, done, next) =>
                actionsRef.current.revise(target, { kind: "edit", done, next })
              }
            />
          )
        )}
      </article>
    );
  }), [notes, allHives, names, language, today, inTrash, saved, assignment, outside, originals, accountUserId, t, trashRemaining]);
  const toggle = trashCount > 0 && (
    <button className="trash-toggle" onClick={() => showTrash(true)}>
      <Icon name="trash" size={18} />
      {t("Корзина", "Papierkorb")} ({trashCount})
    </button>
  );
  const empty = !entries.length && !allHives && !query ? (
        <section className="empty journal-empty">
          <i>
            <Icon name="book" size={32} />
          </i>
          <h2>{manager.trash.length
            ? t("Все записи в корзине", "Alle Einträge im Papierkorb")
            : t("Записей пока нет", "Noch keine Einträge")}</h2>
          {(!desktop || manager.trash.length > 0) && <p>
            {manager.trash.length ? t(
              "Откройте корзину, чтобы вернуть запись.",
              "Im Papierkorb kannst du sie wiederherstellen.",
            ) : t(
              "Добавьте первый осмотр этого улья.",
              "Halte die erste Durchsicht dieses Volkes fest.",
            )}
          </p>}
          {!desktop && <button className="primary honey" onClick={create}>
            {entryAction}
          </button>}
        </section>
    ) : null;
  return (
    <section className="note-history"
      onTouchStart={event => {
        pullStart.current = manager.account && !desktop && window.scrollY <= 0 &&
          event.touches.length === 1 && !(event.target as Element).closest("dialog,input,textarea")
          ? event.touches[0].clientY : null;
      }}
      onTouchMove={event => {
        if (pullStart.current === null) return;
        const dy = event.touches[0].clientY - pullStart.current;
        if (dy < 0 || window.scrollY > 0 || event.touches.length !== 1) {
          pullStart.current = null;
          pullRatio.current = 0;
          setPullState("idle");
        } else {
          const ratio = Math.min(1, dy / 88);
          pullRatio.current = ratio;
          const nextState = ratio >= 1 ? "ready" : ratio > 0 ? "pulling" : "idle";
          setPullState(prev => (prev === nextState ? prev : nextState));
          if (!pullFrame.current) {
            pullFrame.current = requestAnimationFrame(() => {
              pullFrame.current = 0;
              if (pullNode.current) pullNode.current.style.opacity = String(pullRatio.current);
            });
          }
        }
      }}
      onTouchCancel={() => { pullStart.current = null; pullRatio.current = 0; setPullState("idle"); }}
      onTouchEnd={() => {
        if (pullRatio.current >= 1 && manager.phase !== "syncing") manager.sync();
        pullStart.current = null;
        pullRatio.current = 0;
        setPullState("idle");
      }}
      aria-label={inTrash ? t("Корзина", "Papierkorb") : t("Журнал", "Journal")}>
      {pullState !== "idle" && <div ref={pullNode} className="journal-pull" role="status" style={{ opacity: pullRatio.current }}>
        <Icon name="repeat" size={18} />
        {pullState === "ready" ? t("Отпустите для обновления", "Zum Aktualisieren loslassen") : t("Потяните вниз", "Zum Aktualisieren ziehen")}
      </div>}
      {desktop && inTrash && <header className="desktop-title"><h1>{t("Корзина", "Papierkorb")}</h1>{desktopActions}</header>}
      {inTrash ? (
        <button className="journal-back" onClick={() => showTrash(false)}>
          <Icon name="down" size={18} />
          {t("Назад к записям", "Zurück zu den Einträgen")}
        </button>
      ) : (
        <>
          <div className="journal-tools">
            {desktop && <h1>{t("Улей", "Volk")} {manager.displayName(manager.hive)}</h1>}
            {expanded || desktop ? (
              <div className="note-search">
                <Icon name="search" size={18} />
                <input ref={input} type="search" onKeyDown={e => {
                  if (e.key === "Escape") { closeSearch(); e.currentTarget.blur(); }
                }} onFocus={() => setSearchOpen(true)} autoComplete="off" value={query} onChange={(e) => search(e.target.value)}
                  aria-label={t("Поиск по записям", "Einträge durchsuchen")} placeholder={t("Текст или дата", "Text oder Datum")} />
                {expanded && (
                  <button aria-label={query ? t("Очистить поиск", "Suche leeren") : t("Закрыть поиск", "Suche schließen")} onClick={query ? resetSearch : closeSearch}>
                    <Icon name="close" size={20} />
                  </button>
                )}
              </div>
            ) : (
              <button className="open-search" aria-label={t("Поиск по записям", "Einträge durchsuchen")}
                onClick={() => { setSearchOpen(true); requestAnimationFrame(() => input.current?.focus()); }}>
                <Icon name="search" />
              </button>
            )}
            {toggle}
            {desktopActions}
          </div>
          {expanded && manager.visible.length > 1 && (
            <div className="search-scope" role="group" aria-label={t("Область поиска", "Suchbereich")}>
              <button aria-pressed={!allHives} onClick={() => scope(false)}>{t("Этот улей", "Dieses Volk")}</button>
              <button aria-pressed={allHives} onClick={() => scope(true)}>{t("Все ульи", "Alle Völker")}</button>
            </div>
          )}
          {empty}
          {!desktop && !empty && draftText && !expanded && (
            <button className="journal-draft" onClick={create} aria-label={entryAction}>
              <strong><Icon name="edit" size={16} />{entryAction}</strong>
              <span>{draftText}</span>
              <Icon name="down" size={20} />
            </button>
          )}
        </>
      )}
      {!empty && !notes.length && <div className="empty search-empty">
        <p role="status">{t("Нет подходящих записей.", "Keine passenden Einträge.")}</p>
        <button className="secondary" onClick={resetSearch}>{t("Сбросить поиск", "Suche zurücksetzen")}</button>
      </div>}
      {manager.error && !removing && <p role="alert">{manager.error}</p>}
      {articleList}
      {removing && (
        <Sheet
          t={t}
          title={t("Удалить запись?", "Eintrag löschen?")}
          close={() => setRemoving(undefined)}
        >
          <p><strong>{journalDate(removing.createdAt, language, today)}</strong><br/>
            {t("Улей", "Volk")} {names.get(removing.hiveId)} · {(removing.done || removing.next).slice(0, 90)}</p>
          <p>
            {t(
              "Запись можно восстановить из корзины этого улья.",
              "Du kannst den Eintrag im Papierkorb dieses Volkes wiederherstellen.",
            )}
          </p>
          {manager.error && <p role="alert">{manager.error}</p>}
          <button
            className="primary delete"
            onClick={() => {
              if (manager.revise(removing, { kind: "delete" }))
                setRemoving(undefined);
            }}
          >
            {t("В корзину", "In den Papierkorb")}
          </button>
          <button className="secondary" onClick={() => setRemoving(undefined)}>
            {t("Отмена", "Abbrechen")}
          </button>
        </Sheet>
      )}
      {hasMore && (
        <button className="secondary" onClick={more}>
          {t("Показать ещё", "Mehr anzeigen")}
        </button>
      )}
    </section>
  );
});
