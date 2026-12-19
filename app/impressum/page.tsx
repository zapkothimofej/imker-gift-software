"use client";

import { Brand } from "../components/brand";
import { LanguageSelect } from "../components/language-select";
import { ProviderAddress } from "../components/provider-address";
import { useLanguage } from "../hooks/use-language";
import s from "../daten/page.module.css";

export default function Impressum() {
  const { t, language, choose } = useLanguage();
  return (
    <main className={s.page} lang={language}>
      <header>
        <Brand language={language} />
        <LanguageSelect language={language} onChange={(value) => choose("language", value)} />
      </header>
      <h1>{t("Сведения о поставщике", "Impressum")}</h1>
      <h2>{t("Поставщик приложения «Дневник пчеловода»", "Anbieter von Imker Logbuch")}</h2>
      <ProviderAddress language={language} />
      <footer>
        <a href={language === "de" ? "/" : "/ru"}>{t("На главную", "Zur Startseite")}</a>
        <a href="/daten">{t("Конфиденциальность", "Datenschutz")}</a>
      </footer>
    </main>
  );
}
