"use client";

import { ProviderAddress } from "../components/provider-address";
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
      <h1>{t("Политика конфиденциальности · Дневник пчеловода", "Datenschutzerklärung für Imker Logbuch")}</h1>
      <h2>{t("Ответственный за обработку данных", "Verantwortlich für die Datenverarbeitung")}</h2>
      <ProviderAddress language={language} />
      <a href="/impressum">{t("Сведения о поставщике", "Impressum")}</a>
      <br />
      <a href="#konto-loeschen">{t("Удалить аккаунт", "Konto löschen")}</a>
      <h2>{t("Приложения для iOS и Android", "Apps für iOS und Android")}</h2>
      <p>{t(
        "Дневник можно вести без аккаунта. Записи, места пасек, фото и черновики сохраняются на устройстве. После входа через Clerk дневник и фотографии синхронизируются через Vercel с Supabase. Для связи с аккаунтом используются адрес электронной почты и идентификатор. Хранится до 20 версий дневника. Черновики остаются на устройстве.",
        "Du kannst dein Journal ohne Konto führen. Einträge, Standorte, Fotos und Entwürfe liegen auf dem Gerät. Nach der Anmeldung über Clerk werden Journal und Fotos über Vercel mit Supabase synchronisiert. E-Mail-Adresse und Kontokennung dienen der Zuordnung. Bis zu 20 Journalstände bleiben gespeichert. Entwürfe bleiben lokal."
      )}</p>
      <p>{t(
        "Камера, микрофон и GPS используются по вашему запросу. На iPhone поиск адреса, карта и маршруты используют Карты Apple. На Android адрес отправляется в Photon (Komoot) только по нажатию на поиск. При открытии карты загружаются фрагменты OpenStreetMap. Цель маршрута передаётся выбранному приложению. При подключении сервисы получают ваш IP-адрес. Разрешения можно отозвать в настройках устройства.",
        "Kamera, Mikrofon und GPS nutzt du auf Wunsch. Auf dem iPhone verarbeitet Apple Karten Adresssuche, Karten und Routen. Auf Android geht die Adresse erst an Photon (Komoot), wenn du die Suche antippst. Beim Öffnen der Karte lädt die App den Kartenausschnitt von OpenStreetMap. Das Routenziel geht an die gewählte Karten-App. Bei Verbindungen erhalten die Dienste deine IP-Adresse. Berechtigungen kannst du in den Geräteeinstellungen entziehen."
      )}</p>
      <p>{t(
        "При сбое распознавания запись может быть повторно отправлена через Vercel в ElevenLabs. Для отзыва согласия на диктовку откройте настройки аккаунта. После выхода локальные копии сохраняются. Чтобы удалить их, удалите приложение или очистите его данные. Файлы экспорта удаляются отдельно.",
        "Bei Verbindungsproblemen kann die Aufnahme über Vercel erneut an ElevenLabs gehen. Deine Zustimmung zum Diktieren kannst du in den Kontoeinstellungen zurücksetzen. Nach der Abmeldung bleiben lokale Kopien erhalten. Entferne sie durch Löschen der App oder ihrer Daten. Exportierte Dateien löschst du separat."
      )}</p>
      <h2>{t("Цели и правовые основания", "Zwecke und Rechtsgrundlagen")}</h2>
      <p>{t(
        "Для работы запрошенных вами функций аккаунта, синхронизации и восстановления записей мы обрабатываем необходимые для этого данные на основании ст. 6 п. 1 b GDPR. Без аккаунта можно вести дневник на устройстве.",
        "Für dein Konto, den von dir gewünschten Abgleich und die Wiederherstellung von Einträgen verarbeiten wir die dafür erforderlichen Daten zur Vertragserfüllung (Art. 6 Abs. 1 Buchst. b DSGVO). Ohne Konto kannst du dein Journal lokal führen."
      )}</p>
      <p>{t(
        "Диктовка и перевод добровольны и основаны на вашем согласии (ст. 6 п. 1 a GDPR). Можно отказаться от них в любое время. Отзыв согласия не влияет на законность уже выполненной обработки.",
        "Diktat und Übersetzung sind freiwillig und beruhen auf deiner Einwilligung (Art. 6 Abs. 1 Buchst. a DSGVO). Du kannst deine Einwilligung jederzeit für die Zukunft widerrufen. Die bisherige Verarbeitung bleibt davon unberührt."
      )}</p>
      <p>{t(
        "Чтобы защитить сервис от перегрузки, мы временно учитываем запросы на распознавание речи и перевод по IP-адресу. Лимит рассчитывается за последнюю минуту. Основание — законный интерес в стабильной работе сервиса (ст. 6 п. 1 f GDPR).",
        "Zum Schutz vor Überlastung begrenzen wir Sprach- und Übersetzungsanfragen anhand der IP-Adresse. Für das Limit zählen Anfragen der letzten Minute. Grundlage ist unser berechtigtes Interesse am stabilen Betrieb (Art. 6 Abs. 1 Buchst. f DSGVO)."
      )}</p>
      <h2>{t("Веб-версия", "Webversion")}</h2>
      <h2>{t("Места пасеки", "Standorte")}</h2>
      <p>{t(
        "Места и история переездов сохраняются в дневнике. При вводе адреса от трёх символов запрос отправляется в Photon (Komoot). Карта загружает фрагменты карты с OpenStreetMap. GPS используется только по нажатию. При запуске маршрута цель передаётся Google Maps.",
        "Standorte und frühere Zuordnungen bleiben im Journal gespeichert. Ab drei Zeichen geht die Adresse für Vorschläge an Photon (Komoot). Die Karte lädt den Kartenausschnitt von OpenStreetMap. GPS wird nur auf Knopfdruck abgefragt. Beim Starten einer Route erhält Google Maps das Ziel."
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
      <h2>{t("Внешние сервисы", "Externe Dienste")}</h2>
      <p>{t(
        "При входе через сторонний сервис, например Google, Clerk получает данные профиля, разрешённые для передачи, например имя, адрес электронной почты и фото. Для безопасности входа могут обрабатываться данные устройства, примерное местоположение по IP-адресу и диагностические данные.",
        "Wenn du dich über einen Anbieter wie Google anmeldest, erhält Clerk freigegebene Profildaten wie Name, E-Mail-Adresse und Profilbild. Zur Absicherung der Anmeldung können Geräteinformationen, der ungefähre Standort anhand der IP-Adresse und Diagnosedaten verarbeitet werden."
      )}</p>
      <p>{t(
        "Поставщики могут обрабатывать данные за пределами Европейской экономической зоны, в частности в США. Сведения о получателях и гарантиях можно запросить по указанному выше адресу.",
        "Bei diesen Diensten können Daten außerhalb des Europäischen Wirtschaftsraums verarbeitet werden, insbesondere in den USA. Auskunft über Empfänger und Schutzmaßnahmen erhältst du über die oben genannte Kontaktadresse."
      )}</p>
      <h2>{t("Срок хранения", "Wie lange bleiben die Daten gespeichert?")}</h2>
      <p>{t(
        "Данные аккаунта и дневника на сервере сохраняются до удаления аккаунта. Корзина и предыдущие версии позволяют восстановить записи. Перемещение в корзину не удаляет их окончательно. Локальные данные остаются до удаления данных приложения или сайта.",
        "Konto und synchronisiertes Journal bleiben bis zur Kontolöschung im aktiven System gespeichert. Einträge im Papierkorb und frühere Journalstände ermöglichen die Wiederherstellung. Das Verschieben in den Papierkorb löscht Einträge daher nicht endgültig. Lokale Daten bleiben bis zum Löschen der App- oder Websitedaten erhalten."
      )}</p>
      <h2 id="konto-loeschen">{t("Удаление аккаунта Imker Logbuch", "Konto bei Imker Logbuch löschen")}</h2>
      <p>{t(
        "В приложении выберите Настройки → Аккаунт → Удалить аккаунт и подтвердите удаление. Аккаунт, дневник, фото, версии и данные селекции на сервере удаляются без возможности восстановления. Без приложения можно отправить запрос по электронной почте.",
        "Wähle in der App Einstellungen → Konto → Konto löschen und bestätige die Löschung. Konto, Journal, Fotos, Sicherungsstände und Zuchtdaten auf dem Server werden unwiderruflich gelöscht. Ohne App kannst du die Löschung per E-Mail beantragen."
      )}</p>
      <p>{t(
        "Перед удалением можно скачать копию в разделе «Настройки → Аккаунт». Локальные копии и скачанные файлы останутся на устройствах. Для запроса по почте напишите с адреса, который вы используете для входа. Не отправляйте коды входа.",
        "Unter „Einstellungen → Konto“ kannst du vorher eine Sicherung herunterladen. Lokale Kopien und heruntergeladene Dateien bleiben auf deinen Geräten. Für die Löschung per E-Mail schreib uns von deiner Anmeldeadresse. Schick keine Anmeldecodes mit."
      )}</p>
      <a href={`mailto:imkerlogbuch@gmail.com?subject=${encodeURIComponent(t("Удаление аккаунта Imker Logbuch", "Kontolöschung Imker Logbuch"))}`}>
        {t("Запросить удаление по почте", "Löschung per E-Mail beantragen")}
      </a>
      <h2>{t("Ваши права и контакт", "Deine Rechte und Kontakt")}</h2>
      <p>{t(
        "По вопросам доступа, исправления, удаления, ограничения обработки, переноса данных, возражения или отзыва согласия напишите нам. Вы также можете обратиться в орган по защите данных.",
        "Für Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit, Widerspruch oder Widerruf deiner Einwilligung erreichst du uns per E-Mail. Du kannst dich auch bei einer Datenschutzaufsicht beschweren."
      )}</p>
      <a href="mailto:imkerlogbuch@gmail.com">imkerlogbuch@gmail.com</a>
      <p><a href="/support">{t("Помощь", "Hilfe und Kontakt")}</a></p>
      <footer>
        <a href={language === "de" ? "/" : "/ru"}>{t("На главную", "Zur Startseite")}</a>
        <a href="/app/cloud">{t("Открыть дневник", "App öffnen")}</a>
      </footer>
    </main>
  );
}
