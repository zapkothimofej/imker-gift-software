import { appName } from "../lib/brand";
import { useEffect, useLayoutEffect, useState } from "react";

export type Language = "ru" | "de";
export type Translate = (ru: string, de: string) => string;

const translateDe: Translate = (_, de) => de;
const translateRu: Translate = (ru) => ru;

export function useLanguage(updateMetadata = true) {
  const [language, setLanguage] = useState<Language>("de");
  const [speech, setSpeech] = useState<Language>("de");
  const [storageError, setStorageError] = useState(false);
  const t: Translate = language === "de" ? translateDe : translateRu;

  useLayoutEffect(() => {
    try {
      if (localStorage.getItem("imker-language") === "ru") setLanguage("ru");
      if (localStorage.getItem("imker-speech") === "ru") setSpeech("ru");
    } catch {
      setStorageError(true);
    }
  }, []);

  useLanguageMetadata(language, updateMetadata);

  function choose(key: "language" | "speech", value: string) {
    if (value !== "de" && value !== "ru") return;
    if (key === "language") setLanguage(value);
    else setSpeech(value);
    try {
      localStorage.setItem("imker-" + key, value);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }
  return { language, speech, choose, t, storageError };
}

export function useLanguageMetadata(language: Language, updateMetadata = true) {
  useEffect(() => {
    if (!updateMetadata) return;
    document.documentElement.lang = language;
    // The streamed page metadata can restore the default title after hydration.
    const updateTitle = () => {
      if (document.title !== appName[language]) document.title = appName[language];
    };
    updateTitle();
    const observer = new MutationObserver(updateTitle);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute("content", appName[language]);
    document.querySelector('link[rel="manifest"]')?.setAttribute(
      "href", language === "ru" ? "/manifest.ru.webmanifest" : "/manifest.webmanifest"
    );
    return () => observer.disconnect();
  }, [language, updateMetadata]);
}
