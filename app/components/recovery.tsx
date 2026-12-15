"use client";

import { useLanguage } from "../hooks/use-language";

export function Recovery({ retry }: { retry?: () => void }) {
  const { t, language } = useLanguage();
  return (
    <main className="shell journal-status" lang={language}>
      <img src="/apiary.svg" alt="" width="127" height="102" />
      <h1>{retry ? t("Не удалось открыть страницу", "Die Seite konnte nicht geladen werden") :
        t("Страница не найдена", "Diese Seite gibt es nicht")}</h1>
      <p>{retry ? t("Попробуйте ещё раз. Если ошибка повторится, напишите нам.", "Versuche es noch einmal. Falls das Problem bleibt, schreib uns bitte.") :
        t("Возможно, ссылка устарела.", "Vielleicht ist der Link veraltet.")}</p>
      {retry ?
        <button className="primary honey" onClick={retry}>{t("Повторить", "Erneut versuchen")}</button> :
        <a className="primary honey" href="/app/cloud">{t("Открыть дневник", "App öffnen")}</a>}
      <a href={language === "de" ? "/" : "/ru"}>{t("На главную", "Zur Startseite")}</a>
      {retry && <a href="mailto:imkerlogbuch@gmail.com">imkerlogbuch@gmail.com</a>}
    </main>
  );
}
