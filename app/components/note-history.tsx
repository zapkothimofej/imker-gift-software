import { useMemo, useState } from "react";
import { Sheet } from "./sheet";
import type { HiveManager } from "../hooks/use-hive-manager";
import { previousTexts } from "../lib/journal-sync";
import { Translation } from "./translation";
import { formatDate, type Note } from "../lib/hive-state";
import { Icon } from "./app-icon";

import type { Translate } from "../hooks/use-language";

type Props = {
  manager: HiveManager;
  t: Translate;
  limit: number;
  more: () => void;
  notes: Note[];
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
  notes: active,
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
  const [bin, setBin] = useState(false);
  const [removing, setRemoving] = useState<Note>();
  const inTrash = bin && manager.trash.length > 0;
  const entries = inTrash ? manager.trash : active;
  const text = query.trim().toLowerCase();
  const { notes, outside } = useMemo(() => {
    if (!text) return { notes: entries, outside: "" };
    // Date formatting is the most expensive part of searching a full season.
    // A word can only occur in one of the two text fields.
    const dateQuery = /^[\d.,:\s]+$/.test(text);
    // Keep an edited result in place until the next search, even if the edit
    // removed the matching word. This also keeps its keyboard focus target.
    let outside = "";
    const notes = entries.filter(note => {
      if (note.done.toLowerCase().includes(text) || note.next.toLowerCase().includes(text) ||
          (dateQuery && formatDate(note.createdAt).includes(text))) return true;
      if (inTrash || note.id !== editedResult) return false;
      outside = note.id;
      return true;
    });
    return { notes, outside };
  }, [entries, text, editedResult, inTrash]);
  const originals = useMemo(() => new Map(manager.data.notes.map(note => [note.id, note])), [manager.data.notes]);
  const searchable = entries.length > 5 || query !== "";
  const toggle = manager.trash.length > 0 && (
    <button className="trash-toggle" onClick={() => { search(""); setBin(!inTrash); }}>
      <Icon name={inTrash ? "book" : "trash"} size={18} />
      {inTrash
        ? t("Назад к записям", "Zurück zu den Einträgen")
        : t("Корзина", "Papierkorb") + " (" + manager.trash.length + ")"}
    </button>
  );
  if (!entries.length)
    return (
      <>
        {" "}
        {toggle}
        <section className="empty">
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
    <section aria-label={t("Журнал", "Journal")}>
      {!inTrash && <button className="primary honey new-entry" onClick={create}>
        <Icon name="plus" size={20} />{entryAction}
      </button>}
      {(searchable || toggle) && (
        <div className="journal-tools">
          {searchable && <label className="note-search">
            <Icon name="search" size={18} />
            <input type="search" autoComplete="off" value={query} onChange={(e) => search(e.target.value)}
              aria-label={t("Поиск по записям", "Einträge durchsuchen")} placeholder={t("Текст или дата", "Text oder Datum")} />
          </label>}
          {toggle}
        </div>
      )}
      {!notes.length && <div className="empty search-empty">
        <p role="status">{t("Нет подходящих записей.", "Keine passenden Einträge.")}</p>
        <button className="secondary" onClick={() => search("")}>{t("Сбросить поиск", "Suche zurücksetzen")}</button>
      </div>}
      {manager.error && !removing && <p role="alert">{manager.error}</p>}
      {notes.slice(0, limit).map((note) => {
        const history = note.changes
          ? previousTexts(originals.get(note.id)!)
          : [];
        return (
          <article key={note.id}>
            <header>
              <h2><time dateTime={note.createdAt}>
                {formatDate(note.createdAt)}
              </time></h2>
              {saved === note.id && outside !== note.id && (
                <small role="status">
                  <Icon name="check" size={15} />
                  {t("Сохранено", "Gespeichert")}
                </small>
              )}
              {!inTrash && (
                <button
                  id={"edit-" + note.id}
                  aria-label={
                    t("Изменить запись ", "Eintrag bearbeiten vom ") +
                    formatDate(note.createdAt)
                  }
                  onClick={() => edit(note)}
                >
                  <i>
                    <Icon name="edit" size={19} />
                  </i>
                  {t("Изменить", "Bearbeiten")}
                </button>
              )}
              {!inTrash && (
                <button
                  aria-label={
                    t("Удалить запись ", "Eintrag löschen vom ") +
                    formatDate(note.createdAt)
                  }
                  onClick={() => setRemoving(note)}
                >
                  <i>
                    <Icon name="trash" size={18} />
                  </i>
                  {t("Удалить", "Löschen")}
                </button>
              )}
            </header>
            {outside === note.id && <p className="search-updated" role="status">
              <Icon name="check" size={18} />
              {t("Сохранено. Запись больше не соответствует запросу.", "Gespeichert. Der Eintrag passt nicht mehr zur Suche.")}
            </p>}
            {note.done && (
              <>
                <h3>
                  <Icon name="check" size={16} />
                  {t("Сделано", "Erledigt")}
                </h3>
                <p>{note.done}</p>
                <Translation key={note.done} text={note.done} t={t} />
              </>
            )}
            {note.next && (
              <>
                <h3 className="next">
                  <Icon name="next" size={16} />
                  {t("Следующий осмотр", "Nächste Durchsicht")}
                </h3>
                <p>{note.next}</p>
                <Translation key={note.next} text={note.next} t={t} />
              </>
            )}
            {inTrash ? (
              <button
                className="restore"
                onClick={() => {
                  if (
                    manager.revise(note, { kind: "restore" }) &&
                    entries.length === 1
                  ) {
                    search("");
                    setBin(false);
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
                      <strong>{formatDate(version.at)}</strong>
                      {version.done && (
                        <p>
                          {t("Сделано", "Erledigt")} · {version.done}
                        </p>
                      )}
                      {version.next && (
                        <p>
                          {t("Следующий осмотр", "Nächste Durchsicht")} ·{" "}
                          {version.next}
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
          <p>{formatDate(removing.createdAt)}</p>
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
