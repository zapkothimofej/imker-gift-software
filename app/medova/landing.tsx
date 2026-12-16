import { InstallApp } from "../components/install-app";
import Image from "next/image";
import { Brand } from "../components/brand";
import { LanguageSelect } from "../components/language-select";
import { LoginLink } from "../components/login-link";
import { Icon } from "../components/app-icon";
import type { Language } from "../hooks/use-language";
import { Lettering } from "./lettering";
import Demo from "./demo";
import s from "./page.module.css";

const questions = {
  de: [
    ["Wie komme ich ins Logbuch?", "Melde dich mit Google oder dem Code aus deiner E-Mail an. Beim ersten Mal wird dein Konto angelegt. Solange du angemeldet bist, öffnet sich dein Journal direkt."],
    ["Kann ich auch ohne Empfang arbeiten?", "Öffne dein Journal vor der Fahrt zum Stand. Dann kannst du auch ohne Netz schreiben und speichern. Sobald du wieder Empfang hast, gleicht die App deine Einträge ab. Diktat und Übersetzung brauchen eine Verbindung."],
    ["Was passiert mit meiner Aufnahme?", "Wenn du auf das Mikrofon tippst, wird deine Stimme zur Texterkennung an ElevenLabs übertragen. Du kannst den Text vor dem Speichern korrigieren. Im Journal steht nur der Text."],
    ["Kann ich auf Russisch diktieren?", "Ja. Wähle unter „Völker → Einstellungen“ als Diktiersprache „Русский“. Die App kann dabei auf Deutsch bleiben. Auch beim Übersetzen bleibt dein russischer Originaltext erhalten."],
    ["Wo finde ich meine bisherigen Einträge?", "Öffne die App im selben Browser wie bisher. Dein lokales Journal wird beim ersten Anmelden ins Konto kopiert. Das Original bleibt auf dem Gerät. Unter „Völker → Einstellungen“ kannst du auch eine Sicherungsdatei einlesen."],
  ],
  ru: [
    ["Как открыть дневник?", "Войдите через Google или введите код из письма. При первом входе создаётся аккаунт. Пока вы в нём, дневник открывается сразу."],
    ["Можно ли работать без интернета?", "Откройте дневник перед поездкой на пасеку. Вы сможете писать и сохранять записи без сети. Когда появится интернет, приложение синхронизирует данные. Для диктовки и перевода нужна связь."],
    ["Куда отправляется запись голоса?", "Когда вы нажимаете на микрофон, звук передаётся в ElevenLabs для распознавания речи. Перед сохранением можно поправить текст. В дневнике остаётся только текст."],
    ["Можно ли диктовать по-русски?", "Да. В разделе «Пасека → Настройки» можно отдельно выбрать язык приложения и язык диктовки. Русские записи можно перевести на немецкий. Оригинал сохранится."],
    ["Как найти мои старые записи?", "Откройте приложение в том же браузере, что и раньше. При первом входе местные записи копируются в аккаунт. Оригинал остаётся на устройстве. В разделе «Пасека → Настройки» можно также загрузить резервную копию."],
  ],
};

export default function Landing({ language }: { language: Language }) {
  const de = language === "de";
  const open = (
    <LoginLink className={s.open} language={language}>
      {de ? "App öffnen" : "Открыть дневник"} <Icon name="next" size={20} />
    </LoginLink>
  );
  return (
    <main className={s.page} lang={language}>
      <div className={s.cover}>
        <header className={s.bar}>
          <Brand language={language} />
          <nav aria-label={de ? "Startseite" : "Главная"}>
            <a href="#beispiel">{de ? "So funktioniert’s" : "Как это работает"}</a>
            <a href="#fragen">{de ? "Häufige Fragen" : "Вопросы"}</a>
          </nav>
          <LanguageSelect language={language} />
          <LoginLink className={s.login} language={language}>
            {de ? "Anmelden" : "Войти"} <Icon name="next" size={17} />
          </LoginLink>
        </header>
        <div className={s.intro}>
          <h1>
            {de ? "Was war noch mal" : "Что там было"}
            <span className={s.script}>
              <span className={s.ink}>{de ? "bei Volk 3?" : "в улье № 3?"}</span>
              <Lettering russian={!de} />
              <svg className={s.trail} viewBox="0 0 170 100" aria-hidden="true">
                <path d="M5 89C38 91 103 58 79 42S46 69 83 71C102 72 118 55 130 33" stroke="currentColor" fill="none" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 7"/>
                <image href="/bee.svg" x="108" y="1" width="57" height="57" transform="rotate(-17 136 29)"/>
              </svg>
            </span>
          </h1>
          <p>{de ? <>Schreib oder diktiere, was du am Volk gemacht hast. <span>Beim nächsten Besuch siehst du deinen Plan.</span></> : "Выберите улей. Напишите или продиктуйте, что сделали и что проверить в следующий раз."}</p>
          <div className={s.actions}>
            {open}
            <InstallApp language={language} />
            <a href="#beispiel" className={s.try}><Icon name="play" size={19} />{de ? "Ohne Anmeldung Beispiel ansehen" : "Посмотреть пример без входа"}</a>
          </div>
        </div>
        <div className={s.meadow}>
          <Image src="/bienenwiese.webp" alt="" fill sizes="100vw" loading="eager" fetchPriority="high" />
        </div>
      </div>
      <section id="beispiel" className={s.example} aria-labelledby="example-title">
        <div className={s.explain}>
          <h2 id="example-title">{de ? "Eine Durchsicht bei Volk 3" : "Осмотр улья № 3"}</h2>
          <p>{de ? "Heute setzt du den Honigraum auf. In einer Woche willst du prüfen, ob die Bienen ihn annehmen. So hältst du beides im Logbuch fest." : "Сегодня вы поставили магазин. Через неделю хотите проверить, осваивают ли его пчёлы. Вот как записать и то и другое в дневник."}</p>
        </div>
        <Demo language={language} />
      </section>
      <section id="fragen" className={s.faq} aria-labelledby="question-title">
        <h2 id="question-title">{de ? "Häufige Fragen" : "Частые вопросы"}</h2>
        <div>
          {questions[language].map(([question, answer]) => (
            <details key={question}>
              <summary>{question}<Icon name="plus" size={20}/></summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
      <footer className={s.bar}>
        <Brand language={language} />
        <div className={s.footerLinks}>
          <a href="/daten">{de ? "Deine Daten" : "Ваши данные"}</a>
          <a href="mailto:imkerlogbuch@gmail.com">{de ? "Kontakt" : "Связаться с нами"}</a>
        </div>
        {open}
      </footer>
    </main>
  );
}
