import { useEffect, useMemo, useState } from "react";
import "./cloud-panel.css";
import type { HiveManager } from "../hooks/use-hive-manager";
import { STORAGE_KEY, downloadBackup, type StoredState } from "../lib/hive-state";
import { journal } from "../lib/journal-sync";
import { copyIntoManager, requestJournal, syncMessage } from "../lib/web-sync";
import { Icon } from "./app-icon";
import { SignOut } from "./journal-status";
import { LoginLink } from "./login-link";
import { Sheet } from "./sheet";

type Version = { revision: number; saved_at: string };

export function CloudPanel({ manager }: { manager: HiveManager }) {
  const { account, phase, locale: { t, language } } = manager;
  const [candidate, setCandidate] = useState<StoredState>();
  const [versions, setVersions] = useState<Version[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [source, setSource] = useState(false);
  const localKey = account ? STORAGE_KEY : STORAGE_KEY + ":previous";
  const hasPhotos = useMemo(() => manager.data.notes.some(n => n.photoCount), [manager.data.notes]);
  const localWatch = account ? null : manager.data;

  useEffect(() => {
    try { setSource(!!localStorage.getItem(localKey)); }
    catch { setFailed(true); }
  }, [localKey, localWatch]);

  function choose(data: unknown) {
    setCandidate(journal(data));
    manager.setError("");
  }

  async function read(task: () => Promise<void>) {
    if (loading) return;
    setLoading(true);
    setFailed(false);
    setMessage("");
    try { await task(); }
    catch { setCandidate(undefined); setFailed(true); }
    finally { setLoading(false); }
  }

  function cancel() {
    setCandidate(undefined);
    manager.setError("");
  }

  return <>
    <div className="account-section" tabIndex={-1}>
      <h2>{account ? t("Мой аккаунт", "Mein Konto") : t("Локальный журнал", "Lokales Journal")}</h2>
      {account ? <>
        <p>{account.email}</p>
        <p className="sync-label" role="status" data-synced={phase === "synced"}>
          <Icon name={phase === "synced" ? "cloud" : phase === "syncing" ? "repeat" : "offline"} size={18} />
          {syncMessage(phase, t)}
        </p>
        <button type="button" className="settings-action" disabled={phase === "syncing"}
          onClick={() => phase === "changed" ? location.reload() : manager.sync()}>
          <Icon name="repeat" size={19} />
          {phase === "changed" ? t("Обновить страницу", "Seite neu laden") : t("Синхронизировать", "Jetzt synchronisieren")}
        </button>
        <SignOut manager={manager} />
      </> : <>
        <p>{t("При первом входе записи копируются в аккаунт. Оригинал останется в браузере.",
          "Beim ersten Anmelden wird dein Journal ins Konto kopiert. Das Original bleibt in diesem Browser.")}</p>
        <LoginLink className="primary honey" language={language} newTab>
          {t("Войти в аккаунт", "Anmelden")}<Icon name="next" size={18}/>
        </LoginLink>
      </>}
    </div>

    <div className="backup-section" aria-busy={loading}>
      <h2>{t("Резервные копии", "Daten und Sicherungen")}</h2>
      {hasPhotos && <p>{t(
        "Файл содержит записи без фотографий.",
        "Die Sicherungsdatei enthält die Einträge ohne Fotos."
      )}</p>}
      <button className="settings-action" onClick={() => downloadBackup(JSON.stringify(manager.data))}>
        <Icon name="download" size={19} />
        {t("Скачать резервную копию", "Sicherung herunterladen")}
      </button>
      <label className="settings-action">
        <Icon name="upload" size={19} />
        {t("Выбрать резервную копию", "Sicherungsdatei auswählen")}
        <input type="file" accept=".json,application/json" disabled={loading} onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void read(async () => {
            if (file.size > 5_000_000) throw new Error();
            choose(JSON.parse(await file.text()));
          });
        }} />
      </label>
      {source && <button className="settings-action" disabled={loading} onClick={() => read(async () => {
        choose(JSON.parse(localStorage.getItem(localKey) || "null"));
      })}>
        <Icon name="book" size={19} />
        {account ? t("Копировать локальный журнал", "Lokales Journal kopieren") : t("Предыдущая версия", "Vorheriger Stand")}
      </button>}
      {account && !account.offline && <>
        <button className="settings-action" onClick={() => window.dispatchEvent(new Event("medova-import-legacy"))}>
          <Icon name="back" size={19} />
          {t("Копировать со старого адреса", "Vom bisherigen Weblink kopieren")}
        </button>
        <button className="settings-action" disabled={loading} aria-expanded={versions.length > 0}
          onClick={() => read(async () => {
            if (versions.length) { setVersions([]); return; }
            const result = await requestJournal(account, { action: "history" });
            if (!Array.isArray(result.versions)) throw new Error();
            setVersions(result.versions);
            if (!result.versions.length) setMessage(t("Пока нет копий.", "Noch keine gesicherten Versionen."));
          })}>
          <Icon name="cloud" size={19} />
          {t("Сохранённые версии", "Gesicherte Versionen")}
          <Icon name="down" size={16} />
        </button>
        {versions.map(v => <button className="settings-action version" key={v.revision} disabled={loading}
          onClick={() => read(async () => {
            const result = await requestJournal(account, { action: "download", revision: v.revision });
            choose(result.journal);
          })}>#{v.revision} · {new Date(v.saved_at).toLocaleString(language)}</button>)}
      </>}
      {failed && <p role="alert">{t("Не удалось прочитать данные. Проверьте файл или подключение.", "Daten konnten nicht geladen werden. Prüfe die Datei oder die Verbindung.")}</p>}
      {loading && <p role="status">{t("Загрузка…", "Wird geladen …")}</p>}
      {message && <p role="status">{message}</p>}
      <a className="settings-action" href="/daten" target="_blank" rel="noopener">
        <Icon name="person" size={19} />
        {t("Ваши данные в дневнике", "Deine Daten im Logbuch")}
      </a>
    </div>
    {candidate && <Sheet title={t("Добавить записи?", "Einträge ergänzen?")} close={cancel} t={t}>
      <p>{t("Ульи", "Völker")} ({candidate.hives.length}) · {t("Записи", "Einträge")} ({candidate.notes.length})</p>
      <p>{account ? t("Добавить в аккаунт ", "Zum Konto ") + account.email + t("?", " hinzufügen?") :
        t("Добавить в местный дневник?", "Ins lokale Journal übernehmen?")}{" "}
        {t("Существующие записи сохранятся.", "Bestehende Einträge bleiben erhalten.")}</p>
      {manager.error && <p role="alert">{manager.error}</p>}
      <button className="primary honey" onClick={() => {
        try {
          if (copyIntoManager(manager, candidate)) {
            cancel();
            setMessage(t("Принято на устройстве.", "Auf dem Gerät übernommen."));
          }
        } catch { manager.setError(t("Неверный формат данных.", "Ungültiges Dateiformat.")); }
      }}>{t("Добавить", "Übernehmen")}</button>
      <button className="secondary" onClick={() => downloadBackup(JSON.stringify(candidate))}>{t("Скачать JSON", "JSON herunterladen")}</button>
      <button className="secondary" onClick={cancel}>{t("Отмена", "Abbrechen")}</button>
    </Sheet>}
  </>;
}
