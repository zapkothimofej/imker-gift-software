import { useMemo, useRef, useState } from "react";
import { Sheet } from "./sheet";
import type { HiveManager } from "../hooks/use-hive-manager";
import { previousTexts } from "../lib/journal-sync";
import { Translation } from "./translation";
import { formatDate, journalDate, type Note } from "../lib/hive-state";
import { Icon } from "./app-icon";

import type { Translate } from "../hooks/use-language";

type Props = {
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
  edit: (note: Note) => void;
  entryAction: string;
  create: () => void;
};

export function NoteHistory({
  manager,
  t,
  draftText,
  inTrash,
  setTrashOpen,
  query,
  search,
  editedResult,
  saved,
  edit,
  entryAction,
  create,
  limit,
  more,
}: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [removing, setRemoving] = useState<Note>();
  const entries = inTrash ? manager.trash : manager.hiveNotes;
  const { language } = manager.locale;
  const text = query.trim().toLowerCase();
  const day = new Date().setHours(0, 0, 0, 0);
  const today = useMemo(() => new Date(day), [day]);
  const { notes, outside } = useMemo(() => {
    if (!text || inTrash) return { notes: entries, outside: "" };
    const numeric = /^[\d.,:\s]+$/.test(text);
    // Keep an edited result in place until the next search, even if the edit
    // removed the matching word. This also keeps its keyboard focus target.
    let outside = "";
    const notes = entries.filter(note => {
      if (note.done.toLowerCase().includes(text) || note.next.toLowerCase().includes(text) ||
          (numeric && formatDate(note.createdAt).includes(text)) ||
          journalDate(note.createdAt, language, today).toLowerCase().includes(text)) return true;
      if (note.id !== editedResult) return false;
      outside = note.id;
      return true;
    });
    return { notes, outside };
  }, [entries, text, editedResult, inTrash, language, today]);
  const originals = useMemo(() => new Map(manager.data.notes.map(note => [note.id, note])), [manager.data.notes]);
  const trashCount = manager.trash.length;
  const searchable = entries.length > 5 || query !== "" || trashCount > 0;
  function showTrash(open: boolean) {
    search("");
    setTrashOpen(open);
  }
  function resetSearch() {
    search("");
    input.current?.focus();
  }
  const toggle = trashCount > 0 && (
    <button className="trash-toggle" onClick={() => showTrash(true)}>
      <Icon name="trash" size={18} />
      {t("Корзина", "Papierkorb")} ({trashCount})
    </button>
  );
  if (!entries.length)
    return (
      <>
        {toggle}
        <section className="empty journal-empty">
          <i>
            <Icon name="book" size={32} />
          </i>
          <h2>{manager.trash.length
            ? t("Все записи в корзине", "Alle Einträge im Papierkorb")
            : t("Записей пока нет", "Noch keine Einträge")}</h2>
          <p>
            {manager.trash.length ? t(
              "Откройте корзину, чтобы вернуть запись.",
              "Im Papierkorb kannst du sie wiederherstellen.",
            ) : t(
              "Добавьте первый осмотр этого улья.",
              "Halte die erste Durchsicht dieses Volkes fest.",
            )}
          </p>
          <button className="primary honey" onClick={create}>
            {entryAction}
          </button>
        </section>
      </>
    );
  return (
    <section className="note-history" aria-label={inTrash ? t("Корзина", "Papierkorb") : t("Журнал", "Journal")}>
      {inTrash ? (
        <button className="journal-back" onClick={() => showTrash(false)}>
          <Icon name="down" size={18} />
          {t("Назад к записям", "Zurück zu den Einträgen")}
        </button>
      ) : (
        <>
          {searchable && (
            <div className="journal-tools">
              <div className="note-search">
                <Icon name="search" size={18} />
                <input ref={input} type="search" autoComplete="off" value={query} onChange={(e) => search(e.target.value)}
                  aria-label={t("Поиск по записям", "Einträge durchsuchen")} placeholder={t("Текст или дата", "Text oder Datum")} />
                {query && (
                  <button aria-label={t("Очистить поиск", "Suche leeren")} onClick={resetSearch}>
                    <Icon name="close" size={20} />
                  </button>
                )}
              </div>
              {toggle}
            </div>
          )}
          {draftText && !text && (
            <button className="journal-draft" onClick={create} aria-label={entryAction}>
              <strong><Icon name="edit" size={16} />{entryAction}</strong>
              <span>{draftText}</span>
              <Icon name="down" size={20} />
            </button>
          )}
        </>
      )}
      {!notes.length && <div className="empty search-empty">
        <p role="status">{t("Нет подходящих записей.", "Keine passenden Einträge.")}</p>
        <button className="secondary" onClick={resetSearch}>{t("Сбросить поиск", "Suche zurücksetzen")}</button>
      </div>}
      {manager.error && !removing && <p role="alert">{manager.error}</p>}
      {notes.slice(0, limit).map((note) => {
        const history = note.changes
          ? previousTexts(originals.get(note.id)!)
          : [];
        return (
          <article key={note.id}>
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
                    aria-label={t("Изменить", "Bearbeiten")} onClick={() => edit(note)}>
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
            <Translation key={JSON.stringify([note.done, note.next])} text={[note.done, note.next]} t={t}>
              {([done, next]) => (
                <>
                  {note.done && (
                    <>
                      <h3><Icon name="check" size={16} />{t("Сделано", "Erledigt")}</h3>
                      <p>{note.done}</p>
                      {done && <p className="translated" role="status" lang="de">{done}</p>}
                    </>
                  )}
                  {note.next && (
                    <>
                      <h3 className="next"><Icon name="next" size={16} />{t("Следующий осмотр", "Nächste Durchsicht")}</h3>
                      <p>{note.next}</p>
                      {next && <p className="translated" role="status" lang="de">{next}</p>}
                    </>
                  )}
                </>
              )}
            </Translation>
            {inTrash ? (
              <button
                className="restore"
                onClick={() => {
                  if (
                    manager.revise(note, { kind: "restore" }) &&
                    entries.length === 1
                  ) {
                    showTrash(false);
                  }
                }}
              >
                {t("Восстановить", "Wiederherstellen")}
              </button>
            ) : (
              history.length > 0 && (
                <details className="versions">
                  <summary>
                    {t("Предыдущие версии", "Frühere Versionen")} ({history.length})
                    <Icon name="down" size={18} />
                  </summary>
                  {history.map((version, index) => (
                    <div key={index}>
                      <strong>{journalDate(version.at, language, today, true)}</strong>
                      {version.done && (
                        <p>
                          <span>{t("Сделано", "Erledigt")} · </span>{version.done}
                        </p>
                      )}
                      {version.next && (
                        <p>
                          <span>{t("Следующий осмотр", "Nächste Durchsicht")} · </span>{version.next}
                        </p>
                      )}
                      <button
                        className="restore"
                        onClick={() =>
                          manager.revise(note, {
                            kind: "edit",
                            done: version.done,
                            next: version.next,
                          })
                        }
                      >
                        {t(
                          "Вернуть эту версию",
                          "Diese Version wiederherstellen",
                        )}
                      </button>
                    </div>
                  ))}
                </details>
              )
            )}
          </article>
        );
      })}
      {removing && (
        <Sheet
          t={t}
          title={t("Удалить запись?", "Eintrag löschen?")}
          close={() => setRemoving(undefined)}
        >
          <p><strong>{journalDate(removing.createdAt, language, today)}</strong></p>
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
      {notes.length > limit && (
        <button className="secondary" onClick={more}>
          {t("Показать ещё", "Mehr anzeigen")}
        </button>
      )}
    </section>
  );
}
