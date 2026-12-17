"use client";

import { useEffect, useState } from "react";
import "./install-app.css";
import { createPortal } from "react-dom";
import type { Language, Translate } from "../hooks/use-language";
import { Icon } from "./app-icon";
import { Sheet } from "./sheet";

interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

declare global {
  interface Window {
    imkerPrompt?: InstallEvent;
    imkerInstalled?: boolean;
  }
}

function instructions(t: Translate) {
  const agent = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(agent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
    return [
      t("Откройте эту страницу в Safari.", "Öffne diese Seite in Safari."),
      <>{t("Нажмите «Поделиться»", "Tippe auf „Teilen“")} <Icon name="upload" size={21} />{t(". Иногда кнопка находится в меню «…».", ". Du findest es auch im Menü „…“.")}</>,
      t("Прокрутите вниз и выберите «На экран Домой».", "Scrolle nach unten und tippe auf „Zu Home-Bildschirm hinzufügen“."),
      t("Включите «Открывать как веб-приложение», если есть такой пункт. Нажмите «Добавить».", "Falls angezeigt, aktiviere „Als Web-App öffnen“. Tippe auf „Hinzufügen“."),
    ];
  }
  if (/Android/.test(agent)) return [
    t("Откройте эту страницу в Chrome.", "Öffne diese Seite in Chrome."),
    t("Нажмите на три точки ⋮ вверху справа.", "Tippe oben rechts auf die drei Punkte ⋮."),
    t("Выберите «Установить приложение» или «Добавить на главный экран» и подтвердите.", "Wähle „Installieren und Verknüpfung erstellen“ oder „Zum Startbildschirm hinzufügen“. Tippe auf „Installieren“."),
  ];
  if (/Macintosh/.test(agent) && /Safari/.test(agent) && !/Chrome/.test(agent)) return [
    t("В Safari откройте меню «Файл».", "Klicke in Safari oben auf „Ablage“."),
    t("Выберите «Добавить в Dock», затем «Добавить».", "Wähle „Zum Dock hinzufügen“ und dann „Hinzufügen“."),
  ];
  return [
    t("Откройте эту страницу в Chrome или Edge.", "Öffne diese Seite in Chrome oder Edge."),
    t("Нажмите значок установки справа в адресной строке.", "Klicke rechts in der Adressleiste auf das Symbol zum Installieren."),
    t("Подтвердите установку. Если значка нет, можно пользоваться дневником прямо в браузере.", "Bestätige mit „Installieren“. Fehlt das Symbol, kannst du das Logbuch direkt im Browser nutzen."),
  ];
}

export function InstallApp({ language, settings = false }: { language: Language; settings?: boolean }) {
  const t: Translate = (ru, de) => language === "ru" ? ru : de;
  const [hidden, setHidden] = useState(false);
  const [help, setHelp] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!settings && process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    const mode = matchMedia("(display-mode: standalone)");
    const update = () => {
      setHidden(!!window.imkerInstalled || mode.matches || !!(navigator as Navigator & { standalone?: boolean }).standalone);
      setReady(!!window.imkerPrompt);
    };
    update();
    mode.addEventListener("change", update);
    window.addEventListener("beforeinstallprompt", update);
    window.addEventListener("appinstalled", update);
    return () => {
      mode.removeEventListener("change", update);
      window.removeEventListener("beforeinstallprompt", update);
      window.removeEventListener("appinstalled", update);
    };
  }, [settings]);

  async function install() {
    const event = window.imkerPrompt;
    if (!event) return setHelp(true);
    delete window.imkerPrompt;
    setReady(false);
    setHelp(false);
    try {
      await event.prompt();
      if ((await event.userChoice).outcome === "accepted") setHidden(true);
    } catch {
      setHelp(true);
    }
  }

  if (hidden) return null;
  const title = t("Установить приложение", "App installieren");
  return <>
    <button className={settings ? "settings-action" : "install-app"} type="button" onClick={install}>
      <Icon name="download" size={21} />{title}
    </button>
    {help && createPortal(
      <Sheet title={title} t={t} close={() => setHelp(false)}>
        <p>{t("После установки открывайте дневник по значку с ульем.", "Danach öffnest du das Logbuch direkt über das Symbol mit dem Bienenstock.")}</p>
        <ol className="install-steps">
          {instructions(t).map((step, index) => <li key={index}>{step}</li>)}
        </ol>
        {ready && <button className="primary honey" onClick={install}>{title}</button>}
        <button className={ready ? "secondary" : "primary"} onClick={() => setHelp(false)}>{t("Понятно", "Verstanden")}</button>
      </Sheet>, document.body)}
  </>;
}
