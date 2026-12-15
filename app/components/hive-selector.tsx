import { hiveName, noteCounts } from "../lib/journal-sync";
import { CloudPanel } from "./cloud-panel";
import { useMemo, useRef, useState } from "react";
import { formatDate, hiveCardLabel } from "../lib/hive-state";
import type { HiveManager } from "../hooks/use-hive-manager";
import { Icon } from "./app-icon";
import { Sheet } from "./sheet";
import styles from "./hive-selector.module.css";

type Panel = "add" | "manage" | "rename" | "delete";

export function HiveSelector({ manager }: { manager: HiveManager }) {
  const { t, language, speech, choose, storageError } = manager.locale;
  const { data, hive, visible, archived, displayName, hiveNotes, error, setError } = manager;
  const singleColony = manager.account && visible.length === 1;
  const counts = useMemo(() => noteCounts(data.notes), [data.notes]);
  const [panel, setPanel] = useState<Panel>();
  const [name, setName] = useState("");
  const [sorting, setSorting] = useState(false);
  const [target, setTarget] = useState("");
  const start = useRef("");
  const titles = {
    add: t("Новый улей", "Neues Volk"),
    manage: t("Улей ", "Volk ") + displayName(hive),
    rename: t("Переименовать улей", "Volk umbenennen"),
    delete: manager.account
      ? t("Убрать улей " + displayName(hive) + " в архив?", "Volk " + displayName(hive) + " archivieren?")
      : t("Удалить улей " + displayName(hive) + "?", "Volk " + displayName(hive) + " löschen?")
  };

  function show(next?: Panel) {
    setError("");
    setPanel(next);
    setName(next === "rename" ? hiveName(hive) : "");
  }

  return (
    <>
      <header>
        <h1>{t("Пасека", "Völker")}</h1>
        {!manager.account && <button onClick={() => setSorting(!sorting)}>
          {sorting ? t("Готово", "Fertig") : t("Порядок", "Sortieren")}
        </button>}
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
      {!singleColony && <div className={styles.grid}>
        {visible.map((item, index) => {
          const active = !sorting && item.id === hive.id;
          const count = counts.get(item.id) ?? 0;
          const description = displayName(item);
          const { label, title, summary } = hiveCardLabel(description, count, language);
          return (
            <div key={item.id} data-hive-id={item.id}>
              <button
                className={styles.tile}
                aria-label={label}
                aria-pressed={active}
                data-target={target === item.id}
                aria-describedby={"colony-count-" + index}
                data-long={description.length > 5}
                title={label}
                onClick={() => {
                  if (!sorting) manager.select(item.id);
                }}
                onKeyDown={(e) => {
                  if (!sorting) return;
                  const grid = e.currentTarget.parentElement?.parentElement;
                  const columns = grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").length : 2;
                  const delta = (
                    { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns } as Record<string, number>
                  )[e.key];
                  if (delta && visible[index + delta]) {
                    e.preventDefault();
                    manager.reorderHive(item.id, visible[index + delta].id);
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
                <span>{title}</span>
                {sorting ? (
                  <i data-handle="">
                    <Icon name="drag" />
                  </i>
                ) : (
                  active && <Icon name="check" size={20} />
                )}
              </button>
              <small id={"colony-count-" + index}>{summary}</small>
            </div>
          );
        })}
      </div>}
      {sorting ? (
        <p className={styles.hint}>
          {t("Перетащите улей за значок справа", "Zum Verschieben am rechten Symbol ziehen")}
        </p>
      ) : (
        <>
          <div className={styles.details} data-single={!!singleColony}>
            <div>
              <h2>
                {t("Улей", "Volk")} {displayName(hive)}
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
          {manager.archivedFallback && <button className="secondary" onClick={() => manager.restoreHive(hive.id)}>
            {t("Вернуть улей из архива", "Volk aus dem Archiv holen")}
          </button>}
          {archived.length > 0 && <details className={styles.archive}>
            <summary>{t("Архив", "Archiv")} ({archived.length})<Icon name="down" size={18} /></summary>
            {archived.map(item => (
              <div key={item.id}>
                <span>{t("Улей ", "Volk ")}{displayName(item)}</span>
                <button onClick={() => manager.restoreHive(item.id)}>{t("Вернуть", "Wiederherstellen")}</button>
              </div>
            ))}
          </details>}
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
          <CloudPanel manager={manager} />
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
              {singleColony ? (
                <p className={styles.hint}>{t(
                  "Чтобы убрать этот улей в архив, сначала добавьте второй.",
                  "Zum Archivieren brauchst du ein weiteres aktives Volk."
                )}</p>
              ) : <button
                className="danger"
                onClick={() => (visible.length === 1 ? manager.removeHive() : show("delete"))}
              >
                {manager.account ? t("В архив", "Archivieren") : t("Удалить улей", "Volk löschen")}
              </button>}
            </>
          ) : panel === "delete" ? (
            <>
              {manager.account ? <p>{t("Все записи сохранятся. Вы сможете вернуть улей из архива.", "Alle Einträge bleiben erhalten. Du kannst das Volk jederzeit aus dem Archiv holen.")}</p> : <p>
                {hiveNotes.length + manager.trash.length > 0 &&
                  t("Все записи этого улья будут удалены. ", "Alle Einträge dieses Volkes werden gelöscht. ")}
                {t("Восстановить улей не получится.", "Das lässt sich nicht rückgängig machen.")}
              </p>}
              <button
                className={manager.account ? "primary honey" : "primary delete"}
                onClick={() => {
                  if (manager.removeHive()) show();
                }}
              >
                {manager.account ? t("В архив", "Archivieren") : t("Удалить", "Löschen")}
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
                autoComplete="off"
                enterKeyHint="done"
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
