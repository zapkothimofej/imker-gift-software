import { hiveName, noteCounts } from "../lib/journal-sync";
import { useMemo, useRef, useState } from "react";
import { formatDate, hiveCardLabel } from "../lib/hive-state";
import type { HiveManager } from "../hooks/use-hive-manager";
import { Icon } from "./app-icon";
import { Sheet } from "./sheet";
import styles from "./hive-selector.module.css";

import { SiteEditor } from "./site-editor";
import { locations, siteOf, route } from "../lib/sites";

type Panel = "site" | "add" | "manage" | "rename" | "delete";

export function HiveSelector({ manager, entryAction, navigate }: {
  manager: HiveManager;
  entryAction: string;
  navigate: (view: "record" | "notes" | "settings") => void;
}) {
  const details = useRef<HTMLDivElement>(null);
  function revealSelection() {
    requestAnimationFrame(() => {
      details.current?.focus({ preventScroll: true });
      details.current?.scrollIntoView({
        block: "nearest",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    });
  }
  const { t, language } = manager.locale;
  const { data, hive, visible, archived, displayName, hiveNotes, error, setError } = manager;
  const singleColony = manager.account && visible.length === 1;
  const counts = useMemo(() => noteCounts(data.notes), [data.notes]);
  const [panel, setPanel] = useState<Panel>();
  const [name, setName] = useState("");
  const [sorting, setSorting] = useState(false);
  const [target, setTarget] = useState("");
  const start = useRef("");
  const [filter, setFilter] = useState("");
  const sites = locations(visible);
  const site = siteOf(hive);
  const destination = route(site);
  const titles = {
    site: t("Место · Улей ", "Standort · Volk ") + displayName(hive),
    add: t("Новый улей", "Neues Volk"),
    manage: t("Улей ", "Volk ") + displayName(hive),
    rename: t("Переименовать улей", "Volk umbenennen"),
    delete: manager.account
      ? t("Убрать улей " + displayName(hive) + " в архив?", "Volk " + displayName(hive) + " archivieren?")
      : t("Удалить улей " + displayName(hive) + "?", "Volk " + displayName(hive) + " löschen?")
  };

  function show(next?: Panel) {
    setError("");
    if(next==="add"||next==="delete")setFilter("");
    setPanel(next);
    setName(next === "rename" ? hiveName(hive) : "");
  }

  return (
    <>
      <header className={styles.header}>
        <h1>{t("Пасека", "Völker")}</h1>
        <button type="button" className={styles.settings} onClick={() => navigate("settings")}>
          <Icon name="settings" size={21} />
          {t("Настройки", "Einstellungen")}
        </button>
      </header>
      <div className={styles.actions}>
        {!sorting && <button className="honey" onClick={() => show("add")}>
          <Icon name="plus" size={20} />{titles.add}
        </button>}
        {!manager.account && <button className={sorting ? "honey" : styles.sort} onClick={() => {setFilter("");setSorting(!sorting)}}>
          <Icon name={sorting ? "check" : "drag"} size={19} />
          {sorting ? t("Готово", "Fertig") : t("Порядок", "Sortieren")}
        </button>}
      </div>
      {!sorting && !singleColony && sites.length>0 && <div className="site-select site-filter">
        <Icon name="pin" size={19} />
        <select aria-label={t("Место","Standort")} value={filter} onChange={e=>{
        const next=e.target.value;
        setFilter(next);
        const first=visible.find(h=>siteOf(h)?.name===next);
        if(first) manager.select(first.id);
      }}>
        <option value="">{t("Все места","Alle Standorte")}</option>
        {sites.map(s=><option key={s.name}>{s.name}</option>)}
        </select>
        <Icon name="down" size={18} />
      </div>}
      {!singleColony && !sorting && !sites.length && <p className={styles.selectHint}>
        {t("Выберите улей для записи.", "Für welches Volk möchtest du etwas eintragen?")}
      </p>}
      {!singleColony && <div className={styles.grid}>
        {visible.filter(item=>!filter||siteOf(item)?.name===filter).map((item, index) => {
          const active = !sorting && item.id === hive.id;
          const location = siteOf(item);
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
                  if (sorting) return;
                  manager.select(item.id);
                  revealSelection();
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
              <small id={"colony-count-" + index}>
                {location && <span className={styles.location}>{location.name}</span>}
                {summary}
              </small>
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
          <div ref={details} tabIndex={-1} role="group" aria-label={titles.manage} className={styles.details} data-single={!!singleColony}>
            <div>
              <h2>
                {t("Улей", "Volk")} {displayName(hive)}
              </h2>
              {hiveNotes.length
                ? t("Последняя запись ", "Letzter Eintrag am ") + formatDate(hiveNotes[0].createdAt)
                : t("Нет записей", "Keine Einträge")}
            </div>
            <button className="primary honey" onClick={() => navigate("record")}>
              {entryAction}
            </button>
            <button className={styles.manage} style={{gridColumn:destination?undefined:"1 / -1"}} onClick={()=>show("site")}>
              <Icon name="pin" size={18} />
              <span>{site?.name ?? t("Указать место","Standort hinzufügen")}</span>
            </button>
            {destination&&<button className={styles.manage} onClick={()=>window.open(destination,"_blank","noopener,noreferrer")}>{t("Маршрут","Route starten")}</button>}
            <button className={styles.manage} onClick={() => navigate("notes")}>
              {t("Открыть журнал", "Journal öffnen")}
            </button>
            <button
              className={styles.manage}
              aria-label={t("Управление ульем", "Volk verwalten")}
              onClick={() => show("manage")}
            >
              {t("Управление", "Verwalten")}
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
        </>
      )}
      {!panel && error && <p role="alert">{error}</p>}
      {panel && (
        <Sheet t={t} key={panel} title={titles[panel]} close={() => show()}>
          {panel === "site" ? <SiteEditor manager={manager} close={()=>{setFilter("");show()}}/> : panel === "manage" ? (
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
                if (manager.renameHive(name, panel === "add")) {
                  show();
                  if (panel === "add" && !document.documentElement.hasAttribute("data-keyboard")) revealSelection();
                }
              }}
            >
              <label className={styles.nameLabel} htmlFor="hive-name">
                {t("Номер или название улья", "Nummer oder Name des Volkes")}
              </label>
              <input
                id="hive-name"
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
                placeholder={t("Например, 3 или Сад", "Zum Beispiel 3 oder Obstwiese")}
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
