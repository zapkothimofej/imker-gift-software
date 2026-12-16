import type { HiveManager } from "../hooks/use-hive-manager";
import { Icon } from "./app-icon";
import { CloudPanel } from "./cloud-panel";
import { FirstEntry } from "./first-entry";
import { InstallApp } from "./install-app";
import styles from "./settings.module.css";

export function Settings({ manager, back }: { manager: HiveManager; back: () => void }) {
  const { t, language, speech, choose, storageError } = manager.locale;
  return <>
    <header className={styles.header}>
      <button type="button" onClick={back}><Icon name="back" size={20} />{t("Назад", "Zurück")}</button>
      <h1>{t("Настройки", "Einstellungen")}</h1>
    </header>
    <div className="cloud-panel">
      <div className={styles.languages}>
        <h2>{t("Языки", "Sprachen")}</h2>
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
        {storageError && <p role="alert">{t("Не удалось сохранить язык.", "Sprache konnte nicht gespeichert werden.")}</p>}
      </div>
      <div>
        <h2>{t("Приложение и помощь", "App und Hilfe")}</h2>
        <InstallApp language={language} settings />
        <FirstEntry language={language} disabled={false} settings />
      </div>
      <CloudPanel manager={manager} />
    </div>
  </>;
}
