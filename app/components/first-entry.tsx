"use client";

import { useState } from "react";
import { createPortal, flushSync } from "react-dom";
import type { Language, Translate } from "../hooks/use-language";
import Demo from "../medova/demo";
import { Icon } from "./app-icon";
import { Sheet } from "./sheet";

export function FirstEntry({ language, disabled, onWrite, settings }: {
  language: Language;
  disabled: boolean;
  settings?: boolean;
  onWrite?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const t: Translate = (ru, de) => language === "ru" ? ru : de;
  const close = () => setOpen(false);
  return <>
    <button className={settings ? "settings-action" : onWrite ? "first-entry" : "try-journal"} type="button" disabled={disabled}
      aria-haspopup="dialog" onClick={() => setOpen(true)}>
      {onWrite ? <i><Icon name="play" size={18} /></i> : <Icon name="play" size={18} />}
      {settings ? t("Пример осмотра", "Durchsicht ausprobieren") : onWrite ? t("Как сделать запись", "So geht eine Durchsicht") : t("Попробовать без входа", "Ohne Anmeldung ausprobieren")}
      {onWrite && <Icon name="down" size={18} />}
    </button>
    {open && createPortal(
      <Sheet t={t} close={close} title={t("Пример осмотра", "So geht eine Durchsicht")}>
        <div className="first-example">
          <p>{t("Выберите улей. Введите текст или нажмите на микрофон в нужном поле.",
            "Wähle dein Volk. Tippe in ein Feld oder nutze das Mikrofon im Feld.")}</p>
          <Demo language={language} compact />
          <button type="button" className="primary" onClick={() => {
            // Focus inside the tap so mobile keyboards can open after the dialog closes.
            flushSync(close);
            onWrite?.();
          }}>
            {settings ? t("Вернуться к настройкам", "Zurück zu den Einstellungen") : onWrite ? t("Написать свою запись", "Selbst schreiben") : t("Вернуться ко входу", "Zurück zur Anmeldung")}
          </button>
        </div>
      </Sheet>, document.body)}
  </>;
}
