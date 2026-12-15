"use client";
import { useEffect } from "react";
import { cloudOrigin, legacyOrigin, serveGuest } from "../../lib/guest-import";
import { useLanguage } from "../../hooks/use-language";

export default function Transfer() {
  const { t } = useLanguage();
  useEffect(() => {
    if (!window.opener || location.origin !== legacyOrigin) return;
    const stop = serveGuest(window.opener, true);
    const announce = () => window.opener?.postMessage({ type: "medova-ready" }, cloudOrigin);
    announce();
    const timer = setInterval(announce, 500);
    const deadline = setTimeout(() => clearInterval(timer), 30000);
    return () => { stop(); clearInterval(timer); clearTimeout(deadline); };
  }, []);
  return <main className="shell journal-status">
    <img src="/apiary.svg" alt="" width="127" height="102" />
    <h1>{t("Перенос дневника", "Journal übernehmen")}</h1>
    <p>{t("Если перенос не начался, используйте файл резервной копии.", "Falls die Übernahme nicht startet, wähle im Konto eine Sicherungsdatei aus.")}</p>
    <button className="primary honey" onClick={() => window.close()}>{t("Закрыть", "Schließen")}</button>
  </main>;
}
