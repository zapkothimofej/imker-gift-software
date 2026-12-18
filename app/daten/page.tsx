"use client";

import { Brand } from "../components/brand";
import { LanguageSelect } from "../components/language-select";
import { useLanguage } from "../hooks/use-language";
import s from "./page.module.css";

export default function DataPage() {
  const { t, language, choose } = useLanguage();
  return (
    <main className={s.page} lang={language}>
      <header>
        <Brand language={language} />
        <LanguageSelect language={language} onChange={(value) => choose("language", value)} />
      </header>
      <h1>{t("Ваши данные в дневнике", "Deine Daten im Logbuch")}</h1>
      <h2>{t("Места пасеки", "Standorte")}</h2>
      <p>{t(
        "Места и история переездов сохраняются в дневнике. При вводе адреса от трёх символов запрос отправляется в Photon (Komoot). Карта загружает Leaflet с unpkg и фрагменты карты с OpenStreetMap. GPS используется только по нажатию. При запуске маршрута цель передаётся Google Maps.",
        "Standorte und frühere Zuordnungen bleiben im Journal gespeichert. Ab drei Zeichen geht die Adresse für Vorschläge an Photon (Komoot). Die Karte lädt Leaflet von unpkg und den Kartenausschnitt von OpenStreetMap. GPS wird nur auf Knopfdruck abgefragt. Beim Starten einer Route erhält Google Maps das Ziel."
      )}</p>
      <h2>{t("Вход в аккаунт", "Anmeldung und Konto")}</h2>
      <p>{t(
        "Сайт работает на Vercel. Входом управляет Clerk. Он проверяет ваш адрес электронной почты и поддерживает сеанс в браузере с помощью файлов cookie.",
        "Die Website läuft bei Vercel. Für die Anmeldung nutzen wir Clerk. Der Dienst bestätigt deine E-Mail-Adresse und hält dich über Cookies im Browser angemeldet."
      )}</p>
      <h2>{t("Где хранятся записи?", "Wo liegen meine Einträge?")}</h2>
      <p>{t(
        "После сохранения запись сначала попадает в хранилище браузера. При наличии сети дневник синхронизируется с базой данных Supabase. Адрес электронной почты и идентификатор аккаунта связывают вас с вашим дневником. Сохраняются до 20 последних версий.",
        "Wenn du speicherst, landet der Eintrag zuerst in diesem Browser. Sobald du Netz hast, gleicht die App dein Journal mit der Datenbank bei Supabase ab. Deine E-Mail-Adresse und deine Kontokennung ordnen das Journal dir zu. Die letzten 20 Stände bleiben als Sicherung erhalten."
      )}</p>
      <p>{t(
        "После выхода копия остаётся на устройстве. Пользуйтесь личным браузером. Черновики с фотографиями сохраняются в браузере после закрытия вкладки. Перед сменой устройства проверьте состояние синхронизации в разделе «Пасека → Настройки».",
        "Auch nach dem Abmelden bleibt die Kopie auf dem Gerät. Verwende deshalb einen eigenen Browser. Entwürfe mit Fotos bleiben auch nach dem Schließen des Tabs im Browser. Prüfe vor einem Gerätewechsel unter „Völker → Einstellungen“, ob alles synchronisiert ist."
      )}</p>
      <h2>{t("Фото в дневнике", "Fotos im Logbuch")}</h2>
      <p>{t(
        "Когда вы сохраняете запись с фотографиями, приложение сохраняет сжатые копии на устройстве и при входе в аккаунт синхронизирует их с Supabase. Фотографии остаются в корзине вместе с записью. В резервную копию из браузера они не входят.",
        "Wenn du einen Eintrag mit Fotos speicherst, legt die App komprimierte Kopien auf dem Gerät ab und synchronisiert sie bei angemeldetem Konto mit Supabase. Im Papierkorb bleiben die Bilder beim Eintrag. Die Sicherung aus dem Browser enthält keine Fotos."
      )}</p>
      <h2>{t("Диктовка и перевод", "Diktat und Übersetzung")}</h2>
      <p>{t(
        "При нажатии на микрофон звук передаётся в ElevenLabs для распознавания речи. В дневник попадает только текст. Вы также можете вводить записи вручную.",
        "Wenn du das Mikrofon startest, geht deine Stimme zur Texterkennung an ElevenLabs. Im Journal wird nur der Text gespeichert. Du kannst jeden Eintrag auch tippen."
      )}</p>
      <p>{t(
        "Только после подтверждения выбранный текст отправляется через Vercel AI Gateway в OpenAI для перевода. Перевод отображается временно. Оригинал сохраняется.",
        "Erst wenn du eine Übersetzung bestätigst, senden wir den ausgewählten Text über Vercel AI Gateway an OpenAI. Die Übersetzung wird vorübergehend angezeigt. Das Original bleibt erhalten."
      )}</p>
      <h2>{t("Копия данных и удаление", "Sicherung und Löschung")}</h2>
      <p>{t(
        "В разделе «Пасека → Настройки» можно скачать резервную копию. Чтобы удалить аккаунт и записи на сервере, напишите нам с адреса, который вы используете для входа. Локальные копии и скачанные файлы останутся на ваших устройствах.",
        "Unter „Völker → Einstellungen“ kannst du eine Sicherung herunterladen. Wenn du dein Konto und die Einträge auf dem Server löschen lassen möchtest, schreib uns von deiner Anmeldeadresse. Lokale Kopien und heruntergeladene Dateien bleiben auf deinen Geräten."
      )}</p>
      <a href="mailto:imkerlogbuch@gmail.com">imkerlogbuch@gmail.com</a>
      <footer>
        <a href={language === "de" ? "/" : "/ru"}>{t("На главную", "Zur Startseite")}</a>
        <a href="/app/cloud">{t("Открыть дневник", "App öffnen")}</a>
      </footer>
    </main>
  );
}
