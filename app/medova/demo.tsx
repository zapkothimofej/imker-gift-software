"use client";
import { useEffect, useState } from "react";
import { Icon } from "../components/app-icon";
import type { Language } from "../hooks/use-language";
import s from "./page.module.css";

const notes = {
  de: ["Honigraum aufgesetzt.", "In einer Woche prüfen, ob der Honigraum angenommen wurde."],
  ru: ["Поставил магазин.", "Через неделю проверить, начали ли пчёлы осваивать магазин."],
};

export default function Demo({ language, compact = false }: { language: Language; compact?: boolean }) {
  const de = language === "de";
  const [step, setStep] = useState<"idle" | "playing" | "review" | "saved">("idle");
  const [words, setWords] = useState(0);
  const fields = notes[language];
  const split = fields[0].split(" ").length;
  const total = split + fields[1].split(" ").length;
  const playing = step === "playing";
  const saved = step === "saved";
  useEffect(() => {
    if (!playing) return;
    if (words >= total || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStep("review");
      return;
    }
    const timer = setTimeout(() => setWords(n => n + 1), words === split ? 520 : 210);
    return () => clearTimeout(timer);
  }, [words, playing, split, total]);

  function advance() {
    if (step === "review") setStep("saved");
    else if (playing) setStep("review");
    else {
      setWords(1);
      setStep("playing");
    }
  }

  return (
    <div className={s.card} data-compact={compact}>
      <div className={s.row}>
        <strong>{saved ? (de ? "Journal" : "Журнал") : (de ? "Durchsicht" : "Осмотр")}</strong>
        <span><Icon name="hive" size={18}/>{de ? "Volk 3" : "Улей 3"}</span>
      </div>
      <div className={s.fields} data-saved={saved} aria-live="polite" aria-busy={playing}>
        {fields.map((text, i) => {
          const label = i === 0 ? (de ? "Erledigt" : "Сделано") : (de ? "Nächste Durchsicht" : "Следующий осмотр");
          const count = words - (i === 0 ? 0 : split);
          const partial = step === "idle" || count <= 0 ? "" : text.split(" ").slice(0, count).join(" ");
          return (
            <div className={s.field} key={i} data-active={playing && (words > split ? i === 1 : i === 0)}>
              <strong><Icon name={i ? "next" : "check"} size={18} />{label}</strong>
              <span className={s.sample} data-result={text}>
                <span>{step === "review" || saved ? text : partial ||
                  <span className={s.placeholder}>{i === 0 ? (de ? "Was hast du heute gemacht?" : "Что сделали сегодня?") :
                  (de ? "Was möchtest du prüfen?" : "Что нужно проверить?")}</span>}
                </span>
              </span>
            </div>
          );
        })}
      </div>
      <button type="button" className={s.open} onClick={advance}>
        <Icon name={saved ? "repeat" : playing ? "next" : step === "review" ? "book" : "mic"} size={20} />
        {saved ? (de ? "Noch einmal abspielen" : "Повторить") :
          playing ? (de ? "Zum Ergebnis" : "К результату") :
          step === "review" ? (de ? "Im Beispiel speichern" : "Сохранить в примере") :
          (de ? "Beispieldiktat starten" : "Запустить пример")}
      </button>
      <small role="status">{saved ? (de ? "Beispieleintrag für Volk 3 gespeichert" : "Пример сохранён для улья 3") :
        playing ? (de ? "Beispieldiktat läuft …" : "Идёт диктовка …") :
          step === "review" ? (de ? "Prüfe den Text vor dem Speichern." : "Проверьте текст перед сохранением.") :
        (de ? "Das Beispiel nutzt kein Mikrofon." : "Микрофон не нужен.")}</small>
    </div>
  );
}
