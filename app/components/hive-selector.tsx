import { useRef, useState } from "react";
import { downloadBackup, formatDate } from "../lib/hive-state";
import type { HiveManager } from "../hooks/use-hive-manager";
import { Icon } from "./app-icon";
import { Sheet } from "./sheet";
import styles from "./hive-selector.module.css";

function formatNoteCount(count: number, language: string) {
  if (language === "de")
    return count === 0 ? "Keine Einträge" : count === 1 ? "1 Eintrag" : `${count} Einträge`;
  if (count === 0) return "нет записей";
  if (count % 10 === 1 && count % 100 !== 11) return `${count} запись`;
  if ([2, 3, 4].includes(count % 10) && ![12, 13, 14].includes(count % 100)) return `${count} записи`;
  return `${count} записей`;
}

type Panel = "add" | "manage" | "rename" | "delete";

export function HiveSelector({ manager }: { manager: HiveManager }) {
  const { t, language, speech, choose, storageError } = manager.locale;
  const { data, hive, hiveNotes, error, setError } = manager;
  const counts = new Map<string, number>();
  for (const n of data.notes) counts.set(n.hiveId, (counts.get(n.hiveId) ?? 0) + 1);
  const [panel, setPanel] = useState<Panel>();
  const [name, setName] = useState("");
  const [sorting, setSorting] = useState(false);
  const [target, setTarget] = useState("");
  const start = useRef("");
  const titles = {
    add: t("Новый улей", "Neues Volk"),
    manage: t("Улей ", "Volk ") + hive.name,
    rename: t("Переименовать улей", "Volk umbenennen"),
    delete: t("Удалить улей " + hive.name + "?", "Volk " + hive.name + " löschen?")
  };

  function show(next?: Panel) {
    setError("");
    setPanel(next);
    setName(next === "rename" ? hive.name : "");
  }

  return (
    <>
      <header>
        <h1>{t("Пасека", "Völker")}</h1>
        <button onClick={() => setSorting(!sorting)}>
          {sorting ? t("Готово", "Fertig") : t("Порядок", "Sortieren")}
        </button>
        {!sorting && (
          <button
            className="honey circle"
            aria-label={t("Новый улей", "Neues Volk")}
            onClick={() => show("add")}
          >
            <Icon name="plus" />
          </button>
        )}
      </header>
      <div className={styles.grid}>
        {data.hives.map((item, index) => {
          const active = !sorting && item.id === hive.id;
          const count = counts.get(item.id) ?? 0;
          return (
            <div key={item.id} data-hive-id={item.id}>
              <button
                className={styles.tile}
                aria-pressed={active}
                data-target={target === item.id}
                aria-label={t("Улей ", "Volk ") + item.name}
                title={item.name}
                onClick={() => {
                  if (!sorting) manager.select(item.id);
                }}
                onKeyDown={(e) => {
                  if (!sorting) return;
                  const delta = (
                    { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 } as Record<string, number>
                  )[e.key];
                  if (delta && data.hives[index + delta]) {
                    e.preventDefault();
                    manager.reorderHive(item.id, data.hives[index + delta].id);
                  }
                }}
                onPointerDown={(e) => {
                  if (!sorting || !e.isPrimary) return;
                  if (e.pointerType === "touch" && !(e.target as Element).closest("[data-handle]")) return;
                  start.current = item.id;
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (start.current && e.isPrimary) setTarget(at(e.clientX, e.clientY));
                }}
                onPointerCancel={() => {
                  start.current = "";
                  setTarget("");
                }}
                onPointerUp={(e) => {
                  if (!start.current || !e.isPrimary) return;
                  manager.reorderHive(start.current, at(e.clientX, e.clientY));
                  start.current = "";
                  setTarget("");
                }}
              >
                <span>
                  {t("Улей", "Volk")} {item.name}
                </span>
                {sorting ? (
                  <i data-handle="">
                    <Icon name="drag" />
                  </i>
                ) : (
                  active && <Icon name="check" />
                )}
                <small>{formatNoteCount(count, language)}</small>
              </button>
            </div>
          );
        })}
      </div>
      {sorting ? (
        <p className={styles.hint}>
          {t("Перетащите улей за значок справа", "Zum Verschieben am rechten Symbol ziehen")}
        </p>
      ) : (
        <>
          <div className={styles.details}>
            <div>
              <h2>
                {t("Улей", "Volk")} {hive.name}
              </h2>
              {hiveNotes.length
                ? t("Последняя запись ", "Letzter Eintrag am ") + formatDate(hiveNotes[0].createdAt)
                : t("Нет записей", "Keine Einträge")}
            </div>
            <button
              className="circle"
              aria-label={t("Управление ульем", "Volk verwalten")}
              onClick={() => show("manage")}
            >
              <Icon name="dots" />
            </button>
          </div>
          <div className={styles.languages}>
            {(["language", "speech"] as const).map((key) => (
              <label key={key}>
                {key === "language"
                  ? t("Язык / Sprache", "Sprache / Язык")
                  : t("Язык диктовки", "Diktiersprache")}
                <select
                  value={key === "language" ? language : speech}
                  onChange={(e) => {
                    setError("");
                    choose(key, e.target.value);
                  }}
                >
                  <option lang="ru" value="ru">
                    Русский
                  </option>
                  <option lang="de" value="de">
                    Deutsch
                  </option>
                </select>
              </label>
            ))}
            {storageError && (
              <p role="alert">
                {t("Не удалось сохранить язык.", "Sprache konnte nicht gespeichert werden.")}
              </p>
            )}
          </div>
          <button className={styles.backup} onClick={() => downloadBackup(JSON.stringify(data))}>
            <Icon name="download" size={18} />
            {t("Скачать резервную копию", "Sicherung herunterladen")}
          </button>
        </>
      )}
      {!panel && error && <p role="alert">{error}</p>}
      {panel && (
        <Sheet t={t} key={panel} title={titles[panel]} close={() => show()}>
          {panel === "manage" ? (
            <>
              <button className="secondary" onClick={() => show("rename")}>
                {t("Переименовать", "Umbenennen")}
              </button>
              <button
                className="danger"
                onClick={() => (data.hives.length === 1 ? manager.removeHive() : show("delete"))}
              >
                {t("Удалить улей", "Volk löschen")}
              </button>
            </>
          ) : panel === "delete" ? (
            <>
              <p>
                {hiveNotes.length > 0 &&
                  t("Все записи этого улья будут удалены. ", "Alle Einträge dieses Volkes werden gelöscht. ")}
                {t("Восстановить улей не получится.", "Das lässt sich nicht rückgängig machen.")}
              </p>
              <button
                className="primary delete"
                onClick={() => {
                  if (manager.removeHive()) show();
                }}
              >
                {t("Удалить", "Löschen")}
              </button>
              <button className="secondary" onClick={() => show()}>
                {t("Отмена", "Abbrechen")}
              </button>
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (manager.renameHive(name, panel === "add")) show();
              }}
            >
              <input
                aria-label={
                  panel === "add"
                    ? t("Название нового улья", "Name des neuen Volkes")
                    : t("Переименовать выбранный улей", "Ausgewähltes Volk umbenennen")
                }
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "hive-error" : undefined}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError("");
                }}
                placeholder={t("Номер или название", "Nummer oder Name")}
              />
              {error && (
                <p id="hive-error" role="alert">
                  {error}
                </p>
              )}
              <button className="primary honey">
                {panel === "add" ? t("Добавить", "Hinzufügen") : t("Сохранить", "Speichern")}
              </button>
            </form>
          )}
          {error && panel !== "add" && panel !== "rename" && <p role="alert">{error}</p>}
        </Sheet>
      )}
    </>
  );
}

function at(x: number, y: number) {
  return document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-hive-id]")?.dataset.hiveId ?? "";
}
