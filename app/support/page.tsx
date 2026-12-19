"use client";

import { Brand } from "../components/brand";
import { LanguageSelect } from "../components/language-select";
import { useLanguage } from "../hooks/use-language";
import s from "../daten/page.module.css";

export default function Support() {
  const { t, language, choose } = useLanguage();
  return (
    <main className={s.page} lang={language}>
      <header>
        <Brand language={language} />
        <LanguageSelect language={language} onChange={(value) => choose("language", value)} />
      </header>
      <h1>{t("Помощь с дневником", "Hilfe zum Imker Logbuch")}</h1>
      <p>{t(
        "Опишите, что произошло, на каком устройстве и после какого действия. Не отправляйте коды входа, резервные копии или точные координаты пасеки.",
        "Schreib uns, welches Gerät du nutzt, was du machen wolltest und was passiert ist. Bitte schick keine Anmeldecodes, Sicherungen oder genauen Standorte deiner Bienenstände."
      )}</p>
      <a href="mailto:imkerlogbuch@gmail.com">imkerlogbuch@gmail.com</a>
      <h2>{t("Записи не видны на другом устройстве", "Auf dem zweiten Gerät fehlen Einträge")}</h2>
      <p>{t(
        "Проверьте в настройках аккаунта на обоих устройствах, совпадает ли адрес электронной почты. Откройте дневник с записями при подключении к сети и дождитесь синхронизации. Черновики остаются на устройстве.",
        "Prüfe unter Einstellungen → Konto, ob auf beiden Geräten dieselbe E-Mail-Adresse steht. Öffne das Journal mit den Einträgen bei bestehender Internetverbindung und warte auf den Abgleich. Entwürfe bleiben auf dem jeweiligen Gerät."
      )}</p>
      <h2>{t("Перед переустановкой", "Bevor du die App löschst")}</h2>
      <p>{t(
        "Сохраните черновики как записи. Скачайте резервную копию в настройках аккаунта. Она содержит записи и места пасек, но не фотографии. Храните файл в защищённом месте. Перед удалением проверьте, что фото доступны на другом устройстве.",
        "Speichere Entwürfe als Einträge. Lade unter Einstellungen → Konto eine Sicherung herunter. Sie enthält Einträge und Standorte im Klartext, aber keine Fotos. Bewahre die Datei geschützt auf. Prüfe vor dem Löschen, ob deine Fotos auf dem zweiten Gerät verfügbar sind."
      )}</p>
      <h2>{t("Не работает диктовка", "Das Diktieren funktioniert nicht")}</h2>
      <p>{t(
        "Проверьте подключение к интернету и доступ к микрофону в настройках устройства. Ввести текст вручную можно и без сети.",
        "Prüfe deine Internetverbindung und den Mikrofonzugriff in den Geräteeinstellungen. Tippen kannst du auch ohne Netz."
      )}</p>
      <a href="/daten#konto-loeschen">{t("Удалить аккаунт", "Konto löschen")}</a>
      <footer>
        <a href="/daten">{t("Конфиденциальность", "Datenschutz")}</a>
        <a href="/impressum">{t("Сведения о поставщике", "Impressum")}</a>
      </footer>
    </main>
  );
}
