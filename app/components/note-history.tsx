import { Translation } from "./translation";
import { formatDate, type Note } from "../lib/hive-state";
import { Icon } from "./app-icon";

import type { Translate } from "../hooks/use-language";

type Props = {
  t: Translate;
  limit: number;
  more: () => void;
  notes: Note[];
  saved: string;
  edit: (note: Note) => void;
  create: () => void;
};

export function NoteHistory({ t, notes, saved, edit, create, limit, more }: Props) {
  if (!notes.length)
    return (
      <section className="empty">
        <i>
          <Icon name="book" size={32} />
        </i>
        <h2>{t("Записей пока нет", "Noch keine Einträge")}</h2>
        <p>{t("Добавьте первый осмотр этого улья.", "Halte die erste Durchsicht dieses Volkes fest.")}</p>
        <button className="primary honey" onClick={create}>
          {t("Новая запись", "Neuer Eintrag")}
        </button>
      </section>
    );
  return (
    <section aria-label={t("Журнал", "Journal")}>
      {notes.slice(0, limit).map((note) => (
        <article key={note.id}>
          <header>
            <time dateTime={note.createdAt}>{formatDate(note.createdAt)}</time>
            {saved === note.id && (
              <small role="status">
                <Icon name="check" size={15} />
                {t("Сохранено", "Gespeichert")}
              </small>
            )}
            <button
              id={"edit-" + note.id}
              aria-label={t("Изменить запись ", "Eintrag bearbeiten vom ") + formatDate(note.createdAt)}
              onClick={() => edit(note)}
            >
              <i>
                <Icon name="edit" size={19} />
              </i>
            </button>
          </header>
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
        </article>
      ))}
      {notes.length > limit && (
        <button className="secondary" onClick={more}>
          {t("Показать ещё", "Mehr anzeigen")}
        </button>
      )}
    </section>
  );
}
