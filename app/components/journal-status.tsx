import { useState } from "react";
import type { HiveManager } from "../hooks/use-hive-manager";
import { downloadBackup } from "../lib/hive-state";
import { syncMessage } from "../lib/web-sync";
import { Icon } from "./app-icon";
import { Sheet } from "./sheet";

export function SignOut({ manager }: { manager: HiveManager }) {
  const { account, pending, locale: { t } } = manager;
  const [confirm, setConfirm] = useState(false);
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!account) return null;

  async function leave() {
    if (!account || working) return;
    setWorking(true);
    setFailed(false);
    try {
      await account.signOut();
    } catch {
      setWorking(false);
      setFailed(true);
    }
  }

  return <>
    <button className="settings-action sign-out" type="button" disabled={working}
      onClick={() => pending ? setConfirm(true) : void leave()}>
      <Icon name="exit" size={19} />
      {working ? t("Выходим…", "Abmelden …") : t("Выйти", "Abmelden")}
    </button>
    {failed && !confirm && <p role="alert">{t("Не удалось выйти. Попробуйте ещё раз.", "Abmeldung fehlgeschlagen. Versuche es erneut.")}</p>}
    {confirm && <Sheet title={t("Выйти?", "Jetzt abmelden?")} t={t} close={() => setConfirm(false)}>
      <p>{t("Не все записи синхронизированы. Они останутся в этом браузере для следующего входа в тот же аккаунт.",
        "Einige Änderungen sind nur in diesem Browser gespeichert. Sie werden beim nächsten Anmelden mit demselben Konto abgeglichen.")}</p>
      {failed && <p role="alert">{t("Не удалось выйти. Проверьте подключение.", "Abmeldung fehlgeschlagen. Prüfe deine Verbindung.")}</p>}
      <button className="primary honey" disabled={working} onClick={() => { setConfirm(false); manager.sync(); }}>
        {t("Сначала синхронизировать", "Erst synchronisieren")}
      </button>
      <button className="secondary" disabled={working} onClick={leave}>
        {t("Всё равно выйти", "Trotzdem abmelden")}
      </button>
    </Sheet>}
  </>;
}

export function AccountStatus({ manager, disabled, open }: {
  manager: HiveManager;
  disabled: boolean;
  open: () => void;
}) {
  const { account, phase, locale: { t } } = manager;
  if (!account) return null;
  const waiting = phase === "loading" || phase === "syncing";
  const issue = !waiting && phase !== "synced";
  const title = t("Аккаунт", "Mein Konto") + " · " + account.email + " · " + syncMessage(phase, t);
  return (
    <button className="account-status" type="button" title={title} aria-label={title} data-issue={issue}
      disabled={disabled} onClick={open}>
      <Icon name={waiting ? "repeat" : issue ? "offline" : "cloud"} size={20} />
      <span>{issue ? t("Нет синхронизации", "Abgleich prüfen") :
        waiting ? t("Синхронизация…", "Abgleich …") : t("Синхронизировано", "Synchronisiert")}</span>
    </button>
  );
}

export function JournalStatus({ manager }: { manager: HiveManager }) {
  const { account, phase, error, original, locale: { t } } = manager;
  const loading = !error && (phase === "loading" || phase === "syncing");
  return (
    <main className="shell journal-status">
      <img src="/apiary.svg" alt="" width="127" height="102" />
      {loading ? <p role="status">{t("Загрузка дневника…", "Journal wird geladen …")}</p> : <>
        <h1>{t("Не удалось открыть дневник", "Journal konnte nicht geöffnet werden")}</h1>
        <p role="alert">{error || syncMessage(phase, t)}</p>
        {account && <p>{account.email}</p>}
        {error && original != null && <button className="primary honey" onClick={() => downloadBackup(original)}>
          {t("Скачать исходные данные", "Originaldaten herunterladen")}
        </button>}
        <button className="primary" onClick={() => error || phase === "changed" ? location.reload() : manager.sync()}>
          {t("Повторить", "Erneut versuchen")}
        </button>
        <SignOut manager={manager} />
      </>}
    </main>
  );
}
