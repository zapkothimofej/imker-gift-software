"use client";
import { useLayoutEffect } from "react";
import type { Language } from "../hooks/use-language";
import { Icon } from "./app-icon";

export function LanguageSelect({ language, onChange }: {
  language: Language;
  onChange?: (language: Language) => void;
}) {
  useLayoutEffect(() => {
    document.documentElement.lang = language;
    if (onChange) return;
    if (language === "ru") {
      document.querySelector('link[rel="manifest"]')?.setAttribute("href", "/manifest.ru.webmanifest");
    }
  }, [language, onChange]);

  return (
    <label className="language-select">
      <Icon name="globe" size={18} />
      <span aria-hidden="true">{language === "de" ? "DE" : "РУ"}</span>
      <Icon name="down" size={15} />
      <select aria-label="Sprache / Язык" value={language} onChange={(event) => {
        const value = event.currentTarget.value === "ru" ? "ru" : "de";
        if (onChange) return onChange(value);
        try { localStorage.setItem("imker-language", value); } catch { /* The URL works without storage. */ }
        location.assign((value === "ru" ? "/ru" : "/") + location.hash);
      }}>
        <option value="de" lang="de">Deutsch</option>
        <option value="ru" lang="ru">Русский</option>
      </select>
    </label>
  );
}
