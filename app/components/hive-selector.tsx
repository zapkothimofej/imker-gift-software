import { visitReminder } from "../lib/classify-dictation";
import dynamic from "next/dynamic";
import { currentNote, hiveName } from "../lib/journal-sync";
import { useEffect, useMemo, useRef, useState } from "react";
import { hiveCardLabel } from "../lib/hive-state";
import type { HiveManager } from "../hooks/use-hive-manager";
import { Sheet } from "./sheet";
import { Icon } from "./app-icon";
import styles from "./hive-selector.module.css";

import { locations, siteOf, route, standOptions, standKey, standLabel } from "../lib/site-of";

const SiteEditor = dynamic(() => import("./site-editor").then((m) => m.SiteEditor), { ssr: false });

type Panel = "site" | "add" | "details" | "rename" | "delete";

export function HiveSelector({ manager, entryAction, navigate }: {
  manager: HiveManager;
  entryAction: string;
  navigate: (view: "record" | "notes" | "settings") => void;
}) {
  const selectedTile = useRef<HTMLButtonElement>(null);
  const sortButton = useRef<HTMLButtonElement>(null);
  const { t, language } = manager.locale;
  const { hive, visible, archived, displayName, hiveNotes, error, setError } = manager;
  const singleColony = manager.account && visible.length === 1;
  const latest = manager.latestByHive;
  const today = new Date();
  const last = latest.get(hive.id);
  const plan = last && currentNote(last).next.trim();
  const [panel, setPanel] = useState<Panel>();
  const [name, setName] = useState("");
  const [sorting, setSorting] = useState(false);
  const [target, setTarget] = useState("");
  const start = useRef("");
  const dragFrame = useRef(0);
  const dragPoint = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => () => cancelAnimationFrame(dragFrame.current), []);
  const [filter, setFilter] = useState("");
  const sites = useMemo(() => locations(visible), [visible]);
  const [stand, setStand] = useState("");
  const options = useMemo(() => (panel === "add" ? standOptions(visible) : []), [panel, visible]);
  const site = siteOf(hive);
  const destination = route(site);
  const selected = hiveCardLabel(displayName(hive), { createdAt: last?.createdAt, today }, language);
  const activity = last
    ? t("Запись ", "zuletzt ") + selected.summary.replace(/^./, c => c.toLowerCase())
    : selected.summary;
  const titles = {
    site: t("Место · Улей ", "Standort · Volk ") + displayName(hive),
    add: t("Новый улей", "Neues Volk"),
    details: selected.title,
    rename: t("Переименовать улей", "Volk umbenennen"),
    delete: manager.account
      ? t("Убрать улей " + displayName(hive) + " в архив?", "Volk " + displayName(hive) + " archivieren?")
      : t("Удалить улей " + displayName(hive) + "?", "Volk " + displayName(hive) + " löschen?")
  };

  function show(next?: Panel) {
    setError("");
    if (next === "delete") setFilter("");
    setStand("");
    setPanel(next);
    setName(next === "rename" ? hiveName(hive) : "");
  }

  function toggleSorting() {
    setFilter("");
    setSorting(!sorting);
    requestAnimationFrame(() => sortButton.current?.focus());
  }

  const add = (
    <button className={styles.add} onClick={() => show("add")}>
      <Icon name="plus" size={19} />{titles.add}
    </button>
  );

  const details = (
    <div className={styles.details}>
      <div className={styles.activity}>
        {site && <><span>{site.name}</span> · </>}
        {activity}
      </div>
      {plan && <div className={styles.plan}>
        <h3><Icon name="next" size={16} />{t("Следующий осмотр", "Nächste Durchsicht")}</h3>
        {visitReminder(plan, new Date(last.createdAt), today, language)}
      </div>}
      <div className={styles.actions}>
        <button className="primary honey" onClick={() => navigate("record")}>{entryAction}</button>
        <button className="secondary" onClick={() => navigate("notes")}>{t("Журнал", "Journal")}</button>
      </div>
      <div className={styles.rows}>
        <button onClick={() => show("site")}>
          <Icon name="pin" size={19} />
          <span>{site ? t("Место · ", "Standort · ") + site.name : t("Указать место", "Standort hinzufügen")}</span>
          <Icon name="down" size={18} />
        </button>
        {destination && <button onClick={() => window.open(destination, "_blank", "noopener,noreferrer")}>
          <Icon name="route" size={19} />{t("Проложить маршрут", "Route starten")}
          <Icon name="down" size={18} />
        </button>}
        <button onClick={() => show("rename")}>
          <Icon name="edit" size={19} />{t("Переименовать", "Umbenennen")}
          <Icon name="down" size={18} />
        </button>
        {!singleColony && <button
          className={manager.account ? undefined : styles.remove}
          onClick={() => visible.length === 1 ? manager.removeHive() : show("delete")}
        >
          <Icon name={manager.account ? "bookmark" : "trash"} size={19} />
          {manager.account ? t("В архив", "Archivieren") : t("Удалить улей", "Volk löschen")}
          <Icon name="down" size={18} />
        </button>}
      </div>
    </div>
  );

  return (
    <>
      <header className={styles.header}>
        <h1>{t("Пасека", "Völker")}</h1>
        <button type="button" className={styles.settings} aria-label={t("Настройки", "Einstellungen")} onClick={() => navigate("settings")}>
          <Icon name="settings" />
        </button>
      </header>
      {!sorting && (
        <div className={styles.toolbar}>
          {add}
          {!manager.account && visible.length > 1 && <button ref={sortButton} className={styles.sort} onClick={toggleSorting}>
            <Icon name="drag" size={18} />{t("Порядок", "Sortieren")}
          </button>}
        </div>
      )}
      {singleColony ? (
        <div className={styles.single} role="group" aria-label={titles.details}>
          <h2>{titles.details}</h2>
          {details}
        </div>
      ) : sorting ? (
        <div className={styles.sorting}>
          <p>{t("Перетащите улей за значок справа", "Zum Verschieben am rechten Symbol ziehen")}</p>
          <button ref={sortButton} className="honey" onClick={toggleSorting}>
            <Icon name="check" size={18} />{t("Готово", "Fertig")}
          </button>
        </div>
      ) : sites.length ? (
        <div className={styles.filters} role="group" aria-label={t("Место", "Standort")}>
          {["", ...sites.map(s => s.name)].map(name => (
            <button key={name} aria-pressed={filter === name} onClick={() => setFilter(name)}>
              {name || t("Все", "Alle")}
            </button>
          ))}
        </div>
      ) : null}
      {!singleColony && <div className={styles.grid}>
        {visible.filter(item => !filter || siteOf(item)?.name === filter).map((item, index) => {
          const active = !sorting && item.id === hive.id;
          const location = siteOf(item);
          const description = displayName(item);
          const { label, title, summary } = hiveCardLabel(description, {
            createdAt: latest.get(item.id)?.createdAt, today, site: location?.name
          }, language);
          return (
            <div key={item.id} data-hive-id={item.id}>
              <button
                className={styles.tile}
                aria-label={label}
                aria-pressed={active}
                data-target={target === item.id}
                ref={active ? selectedTile : undefined}
                aria-haspopup={sorting ? undefined : "dialog"}
                data-long={description.length > 5}
                title={label}
                onClick={(event) => {
                  if (sorting) return;
                  event.currentTarget.focus({ preventScroll: true });
                  manager.select(item.id);
                  show("details");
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
                  if (!start.current || !e.isPrimary) return;
                  dragPoint.current = { x: e.clientX, y: e.clientY };
                  if (!dragFrame.current) {
                    dragFrame.current = requestAnimationFrame(() => {
                      dragFrame.current = 0;
                      const pt = dragPoint.current;
                      if (pt && start.current) {
                        const hit = at(pt.x, pt.y);
                        setTarget(prev => (prev === hit ? prev : hit));
                      }
                    });
                  }
                }}
                onPointerCancel={() => {
                  cancelAnimationFrame(dragFrame.current);
                  dragFrame.current = 0;
                  start.current = "";
                  setTarget("");
                }}
                onPointerUp={(e) => {
                  if (!start.current || !e.isPrimary) return;
                  cancelAnimationFrame(dragFrame.current);
                  dragFrame.current = 0;
                  manager.reorderHive(start.current, at(e.clientX, e.clientY));
                  start.current = "";
                  setTarget("");
                }}
              >
                <span className={styles.name}>{title}</span>
                {sorting ? (
                  <i data-handle=""><Icon name="drag" /></i>
                ) : active && <Icon name="check" size={20} />}
                {location && <span className={styles.location}>{location.name}</span>}
                <small>{summary}</small>
              </button>
            </div>
          );
        })}
      </div>}
      {!sorting && (
        <>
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
      {panel === "site" ? (
        <SiteEditor key={hive.id} manager={manager} close={() => { setFilter(""); show(); }} />
      ) : panel && (
        <Sheet t={t} key={panel} title={titles[panel]} close={() => show()}>
          {panel === "details" ? details : panel === "delete" ? (
            <>
              {manager.account ? <p>{t("Все записи сохранятся. Вы сможете вернуть улей из архива.", "Alle Einträge bleiben erhalten. Du kannst das Volk jederzeit aus dem Archiv holen.")}</p> : <p>
                {hiveNotes.length + manager.trash.length > 0 &&
                  t("Все записи этого улья будут удалены. ", "Alle Einträge dieses Volkes werden gelöscht. ")}
                {t("Восстановить улей не получится.", "Das lässt sich nicht rückgängig machen.")}
              </p>}
              <button
                className={manager.account ? "primary honey" : "primary delete"}
                onClick={() => {
                  if (manager.removeHive()) {
                    show();
                    requestAnimationFrame(() => selectedTile.current?.focus({ preventScroll: true }));
                  }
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
                if (manager.renameHive(name, panel === "add", options.find(s => standKey(s) === stand))) {
                  show();
                  if (panel === "add") {
                    setFilter("");
                    requestAnimationFrame(() => {
                      selectedTile.current?.focus({ preventScroll: true });
                      selectedTile.current?.scrollIntoView({ block: "nearest" });
                    });
                  }
                }
              }}
            >
              <label className={styles.nameLabel} data-add={panel === "add"} htmlFor="hive-name">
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
              {options.length > 0 && (
                <select className={styles.stand} aria-label={t("Место", "Standort")} value={stand} onChange={e => setStand(e.target.value)}>
                  <option value="">{t("Место (необязательно)", "Standort (optional)")}</option>
                  {options.map(s => <option key={standKey(s)} value={standKey(s)}>{standLabel(s, options)}</option>)}
                </select>
              )}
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
