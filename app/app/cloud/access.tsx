import Image from "next/image";
import { type ReactNode, useEffect, useState } from "react";
import { Brand } from "../../components/brand";
import { LanguageSelect } from "../../components/language-select";
import { useLanguageMetadata, type useLanguage } from "../../hooks/use-language";
import { STORAGE_KEY } from "../../lib/hive-state";
import s from "./access.module.css";

export type Locale = ReturnType<typeof useLanguage>;

export function Access({ locale, children }: { locale: Locale; children: ReactNode }) {
  const { language, t, choose } = locale;
  useLanguageMetadata(language);
  return (
    <main className={s.page} lang={language}>
      <header className={s.header}>
        <Brand language={language} />
        <LanguageSelect language={language} onChange={(value) => choose("language", value)} />
      </header>
      <section className={s.content}>
        {children}
        {locale.storageError && <p role="alert">{t("Браузер блокирует сохранение данных.", "Dein Browser blockiert das Speichern von Daten.")}</p>}
      </section>
      <div className={s.landscape}>
        <Image src="/bienenwiese.webp" alt="" fill sizes="100vw" fetchPriority="low" loading="eager" />
      </div>
    </main>
  );
}

export function AccessStatus({ locale, unavailable = false, callback = false }: {
  locale: Locale;
  unavailable?: boolean;
  callback?: boolean;
}) {
  const { t } = locale;
  const [delayed, setDelayed] = useState(false);
  const [hasLocal, setHasLocal] = useState(false);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    try { setHasLocal(!!localStorage.getItem(STORAGE_KEY)); } catch {}
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    const timer = setTimeout(() => setDelayed(true), 12000);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  const problem = unavailable || delayed || offline;
  if (!problem && !callback) {
    return (
      <main className={s.launch} lang={locale.language}>
        <div className={s.loading} role="status" aria-label={t("Загрузка…", "Logbuch wird geladen …")}>
          <img src="/bee.svg" width="48" height="48" alt="" />
        </div>
      </main>
    );
  }
  return (
    <Access locale={locale}>
      {problem ? <>
        <h1>{offline ? t("Нет сети", "Du bist offline") : t("Вход недоступен", "Anmeldung nicht erreichbar")}</h1>
        <p role="alert">{t("Для входа нужен интернет. Проверьте подключение и попробуйте ещё раз.", "Zum Anmelden brauchst du Internet. Prüfe deine Verbindung und versuche es noch einmal.")}</p>
        <button type="button" className="primary honey" onClick={() => {
          if (callback || new URLSearchParams(location.search).has("sso")) location.replace("/app/cloud");
          else location.reload();
        }}>{t("Повторить", "Erneut versuchen")}</button>
        {hasLocal && <a className={s.textButton} href="/app?local=1">{t("Открыть местный дневник", "Lokales Journal öffnen")}</a>}
      </> : <div className={s.loading} role="status">
        <img src="/bee.svg" width="48" height="48" alt="" />
        {t("Завершаем вход…", "Anmeldung wird abgeschlossen …")}
      </div>}
    </Access>
  );
}
