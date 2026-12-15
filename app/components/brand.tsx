import type { Language } from "../hooks/use-language";
import { appName } from "../lib/brand";

export function Brand({ language }: { language: Language }) {
  return (
    <a className="brand" href={language === "ru" ? "/ru" : "/"}>
      <img src="/apiary.svg" width="56" height="45" alt="" />
      <span>{appName[language]}</span>
    </a>
  );
}
