import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import "./cloud-panel.css";
import type { HiveManager } from "../hooks/use-hive-manager";
import { Icon } from "./app-icon";
import { FirstEntry } from "./first-entry";
import { InstallApp } from "./install-app";
import styles from "./settings.module.css";

const CloudPanel = dynamic(() => import("./cloud-panel").then((m) => m.CloudPanel), { ssr: false });

export function Settings({ manager, back, initialAccount }: { manager: HiveManager; initialAccount: boolean; back: () => void }) {
  const { t, language, speech, choose, storageError } = manager.locale;
  const [accountOpen, setAccountOpen] = useState(initialAccount);
  const accountButton = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const account = t("Аккаунт", "Konto");

  function showAccount(open: boolean) {
    setAccountOpen(open);
    requestAnimationFrame(() => (open ? title : accountButton).current?.focus());
  }

  return <>
    <header className={styles.header}>
      <button type="button" aria-label={t("Назад", "Zurück")}
        onClick={() => accountOpen ? showAccount(false) : back()}>
        <Icon name="back" size={24} />
      </button>
      <h1 ref={title} tabIndex={-1}>{accountOpen ? account : t("Настройки", "Einstellungen")}</h1>
    </header>
    {accountOpen ? <div className={`cloud-panel ${styles.cloud}`}>
      <CloudPanel manager={manager} />
    </div> : <div className={styles.overview}>
      <button type="button" ref={accountButton} className={styles.account} onClick={() => showAccount(true)}>
        <Icon name="person" size={24} />
        <span>{account}<small>{t("Данные и резервные копии", "Daten und Sicherungen")}</small></span>
        <Icon name="next" size={20} />
      </button>
      <section>
        <h2>{t("Общие", "Allgemein")}</h2>
        <div className={styles.card}>
          {(["language", "speech"] as const).map(key => (
            <label key={key}>
              {key === "language" ? t("Язык / Sprache", "Sprache / Язык") : t("Язык диктовки", "Diktiersprache")}
              <span className={styles.choice}>
                <select value={key === "language" ? language : speech}
                  onChange={event => choose(key, event.target.value)}>
                  <option lang="de" value="de">Deutsch</option>
                  <option lang="ru" value="ru">Русский</option>
                </select>
                <Icon name="down" size={17} />
              </span>
            </label>
          ))}
        </div>
        {storageError && <p role="alert">{t("Не удалось сохранить язык.", "Sprache konnte nicht gespeichert werden.")}</p>}
      </section>
      <section>
        <h2>{t("Помощь", "Hilfe")}</h2>
        <div className={styles.card}>
          <InstallApp language={language} settings />
          <FirstEntry language={language} disabled={false} settings />
        </div>
      </section>
    </div>}
  </>;
}
