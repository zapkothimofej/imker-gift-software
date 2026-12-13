import { useEffect, useState } from "react";

export type Language = "ru" | "de";
export type Translate = (ru: string, de: string) => string;

export function useLanguage() {
  const [language, setLanguage] = useState<Language>("ru");
  const [speech, setSpeech] = useState<Language>("ru");
  const [storageError, setStorageError] = useState(false);
  const t: Translate = (ru, de) => (language === "de" ? de : ru);

  useEffect(() => {
    try {
      if (localStorage.getItem("imker-language") === "de") setLanguage("de");
      if (localStorage.getItem("imker-speech") === "de") setSpeech("de");
    } catch {
      setStorageError(true);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = language === "de" ? "Bienenstand" : "Пасека";
  }, [language]);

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
