"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { createPortal, flushSync } from "react-dom";
import type { Language, Translate } from "../hooks/use-language";
import { Sheet } from "./sheet";
import { Icon } from "./app-icon";

const Demo = dynamic(() => import("../medova/demo"), { ssr: false });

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
    <button className={settings ? "settings-action" : "first-entry"} type="button" disabled={disabled}
      aria-haspopup="dialog" onClick={() => setOpen(true)}>
      {onWrite ? <i><Icon name="play" size={18} /></i> : <Icon name="play" size={18} />}
      {settings ? t("Пример осмотра", "Durchsicht ausprobieren") : t("Как сделать запись", "So geht eine Durchsicht")}
      {onWrite && <Icon name="down" size={18} />}
    </button>
    {open && createPortal(
      <Sheet t={t} close={close} title={t("Пример осмотра", "So geht eine Durchsicht")}>
        <div className="first-example">
          <p>{t("Выберите улей, продиктуйте наблюдения и сохраните их в журнале.",
            "Wähle dein Volk, sprich deine Beobachtung ein und speichere sie im Journal.")}</p>
          <Demo language={language} compact />
          <button type="button" className="primary" onClick={() => {
            // Focus inside the tap so mobile keyboards can open after the dialog closes.
            flushSync(close);
            onWrite?.();
          }}>
            {settings ? t("Вернуться к настройкам", "Zurück zu den Einstellungen") : t("Начать", "Loslegen")}
          </button>
        </div>
      </Sheet>, document.body)}
  </>;
}
