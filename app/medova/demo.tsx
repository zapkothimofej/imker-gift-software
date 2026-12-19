"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "../components/app-icon";
import type { Language } from "../hooks/use-language";
import s from "./demo.module.css";

const notes = {
  de: "Honigraum aufgesetzt. In einer Woche prüfen, ob die Bienen ihn annehmen.",
  ru: "Поставил магазин. Через неделю проверю, осваивают ли его пчёлы.",
};
const duration = 6400;
const review = 4700;
type Step = "idle" | "playing" | "paused" | "review" | "saved";

// One clock keeps speech, tap feedback and the journal transition in sync.
function timeline(screen: HTMLElement, language: Language) {
  const tracks: Animation[] = [];
  function track(
    target: string | Element,
    frames: Keyframe[],
    delay: number,
    length: number,
    easing = "cubic-bezier(.22,1,.36,1)",
  ) {
    const node = typeof target === "string" ? screen.querySelector(target) : target;
    if (!node) return;
    const animation = node.animate(frames, { duration: length, delay, fill: "both", easing });
    animation.pause();
    tracks.push(animation);
  }
  const fade = (selector: string, start: number) => track(selector, [{ opacity: 1 }, { opacity: 0 }], start, 160);
  const reveal = (target: string | Element, start: number) =>
    track(
      target,
      [
        { opacity: 0, transform: "translateY(6px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      start,
      220,
    );
  const tap = [
    { opacity: 0, transform: "scale(1.3)" },
    { opacity: 1, transform: "scale(.96)" },
    { opacity: 0, transform: "scale(1.5)" },
  ];
  track(
    "b > i",
    [
      ...tap.map((frame, i) => ({ ...frame, offset: [0, 0.036, 0.091][i] })),
      ...tap.map((frame, i) => ({ ...frame, offset: [0.909, 0.945, 1][i] })),
    ],
    120,
    4230,
    "linear",
  );
  track("footer > i", tap, 4970, 390, "linear");
  const recording = [{ opacity: 0 }, { opacity: 1, offset: 0.05 }, { opacity: 1, offset: 0.96 }, { opacity: 0 }];
  track("b > span", recording, 295, 4020, "linear");
  track("output", recording, 335, 4040, "linear");
  fade("aside", 555);
  const times =
    language === "ru"
      ? [730, 1080, 1710, 1980, 2340, 2880, 3110, 3370, 3810]
      : [730, 1110, 1740, 1910, 2160, 2530, 3000, 3150, 3380, 3610, 3830];
  screen.querySelectorAll("em").forEach((word, i) => reveal(word, times[i] ?? 3900));
  screen.querySelectorAll("output i").forEach((bar, j) => {
    const frames = Array.from({ length: 73 }, (_, k) => {
      const beat = Math.max(...times.map((at) => Math.exp(-(((500 + k * 56 - at) / 128) ** 2))));
      return {
        transform:
          "scaleY(" +
          (0.13 + beat * (0.48 + 0.38 * Math.sin(k * 0.77 + j * 1.41) ** 2) * (1 - Math.abs(j - 5) * 0.09)) +
          ")",
      };
    });
    track(bar, frames, 335, 4040, "linear");
  });
  fade("footer span", 4300);
  track(
    "footer",
    [
      { transform: "scale(1)", opacity: 1 },
      { transform: "scale(.97)", offset: 0.3 },
      { transform: "scale(1)", offset: 0.6 },
      { transform: "translateY(5px)", opacity: 0 },
    ],
    5030,
    420,
    "linear",
  );
  fade("section", 5180);
  fade("address", 5220);
  fade("u", 5310);
  const glide = "cubic-bezier(.36,.03,.24,1)";
  track("figure", [{ transform: "none" }, { transform: "translateY(-46px) scaleY(.405)" }], 5310, 330, glide);
  track("article", [{ transform: "none" }, { transform: "translateY(-46px)" }], 5310, 330, glide);
  reveal("blockquote", 5490);
  reveal("strong", 5590);
  track("nav i", [{ transform: "none" }, { transform: "translateX(50%)" }], 5310, 225, glide);
  track("nav span:first-of-type", [{ transform: "none" }, { transform: "translateX(-25%)" }], 5310, 225, glide);
  track("nav span:nth-of-type(2)", [{ transform: "translateX(25%)" }, { transform: "none" }], 5310, 225, glide);
  fade("nav span:first-of-type small", 5300);
  reveal("nav span:nth-of-type(2) small", 5390);
  screen.querySelectorAll("nav small").forEach((label, i) => {
    const shift = "translateX(" + (label.clientWidth + 6) / 2 + "px)";
    track(
      label.previousElementSibling!,
      [{ transform: i ? shift : "none" }, { transform: i ? "none" : shift }],
      5310,
      225,
      glide,
    );
  });
  const stamp = screen.querySelector("time")!;
  return {
    seek(ms: number) {
      for (const track of tracks) track.currentTime = ms;
      const text = "0:0" + Math.max(0, Math.floor((ms - 320) / 1000));
      if (stamp.textContent !== text) stamp.textContent = text;
    },
    cancel() {
      for (const track of tracks) track.cancel();
    },
  };
}

export default function Demo({ language, compact = false }: { language: Language; compact?: boolean }) {
  const de = language === "de";
  const [step, setStep] = useState<Step>("idle");
  const clock = useRef(0);
  const [wordCount, setWordCount] = useState(0);
  const screen = useRef<HTMLDivElement>(null);
  const film = useRef<ReturnType<typeof timeline> | null>(null);
  const playing = step === "playing";
  const saved = step === "saved";
  const hive = de ? "Volk 3" : "Улей 3";
  const last = de
    ? "Die Obstbäume blühen. Die Bienen tragen Pollen ein."
    : "Цветут плодовые деревья. Пчёлы несут пыльцу.";
  const date = de ? "10. Mai" : "10 мая";
  const save = de ? "Eintrag speichern" : "Сохранить запись";
  const text = notes[language];
  const prompt = de ? "Was hast du heute gemacht?" : "Что вы сделали сегодня?";
  const status = saved
    ? de
      ? "Beispieleintrag für Volk 3 gespeichert"
      : "Пример сохранён для улья 3"
    : de
      ? "Beispiel ohne Mikrofonzugriff"
      : "Пример без доступа к микрофону";
  function ensureFilm() {
    if (!film.current && screen.current) {
      film.current = timeline(screen.current, language);
      film.current.seek(clock.current);
    }
    return film.current;
  }
  function seek(ms: number) {
    clock.current = ms;
    ensureFilm()?.seek(ms);
  }
  function advance() {
    if (playing) {
      setStep(compact ? "review" : "paused");
      return;
    }
    ensureFilm();
    if (saved) seek(0);
    if (compact && step === "review") {
      setStep("saved");
      return;
    }
    if (compact) setWordCount(1);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const finish = step === "review" || clock.current >= review;
      seek(finish ? duration : review);
      setStep(finish ? "saved" : "review");
    } else setStep("playing");
  }

  useEffect(() => {
    if (!screen.current) return;
    const node = screen.current;
    const phone = node.parentElement!;
    const frame = phone.parentElement!;
    const resize = () => phone.style.setProperty("--scale", String(frame.getBoundingClientRect().width / 413));
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(frame);
    const mountFilm = () => {
      if (!film.current) {
        film.current = timeline(node, language);
        film.current.seek(clock.current);
      }
    };
    let io: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            mountFilm();
            io?.disconnect();
          }
        },
        { rootMargin: "200px" },
      );
      io.observe(frame);
    } else {
      mountFilm();
    }
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const pause = () => setStep((prev) => (prev === "playing" ? "paused" : prev));
    const onVisibility = () => {
      if (document.hidden) pause();
    };
    const onHash = () => {
      if (location.hash !== "#beispiel" || reduce.matches) return;
      mountFilm();
      seek(0);
      setStep("playing");
    };
    window.addEventListener("hashchange", onHash);
    document.addEventListener("visibilitychange", onVisibility);
    reduce.addEventListener("change", pause);
    onHash();
    return () => {
      io?.disconnect();
      observer.disconnect();
      film.current?.cancel();
      film.current = null;
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("visibilitychange", onVisibility);
      reduce.removeEventListener("change", pause);
    };
  }, [language]);
  useEffect(() => {
    if (!playing) return;
    if (compact) {
      const total = text.split(" ").length;
      let count = 1;
      const timer = setInterval(() => {
        setWordCount(++count);
        if (count >= total) {
          clearInterval(timer);
          setStep("review");
        }
      }, 220);
      return () => clearInterval(timer);
    }
    const start = performance.now() - clock.current;
    let frame = 0;
    function tick(now: number) {
      seek(Math.min(duration, Math.max(0, now - start)));
      if (clock.current >= duration) setStep("saved");
      else frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, compact, text]);

  const controls = (
    <div className={s.controls}>
      <button className="primary honey" type="button" onClick={advance}>
        {playing && !compact ? (
          <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor" aria-hidden="true">
            <rect x="4" y="3" width="4" height="14" rx="1" />
            <rect x="12" y="3" width="4" height="14" rx="1" />
          </svg>
        ) : (
          <Icon
            name={saved ? "repeat" : playing ? "next" : step === "review" ? "book" : compact ? "mic" : "play"}
            size={20}
          />
        )}
        {saved
          ? de
            ? "Noch einmal abspielen"
            : "Повторить"
          : playing
            ? compact
              ? de
                ? "Zum Ergebnis"
                : "К результату"
              : de
                ? "Pause"
                : "Пауза"
            : step === "paused"
              ? de
                ? "Fortsetzen"
                : "Продолжить"
              : step === "review"
                ? de
                  ? "Im Beispiel speichern"
                  : "Сохранить в примере"
                : de
                  ? "Beispieldiktat starten"
                  : "Запустить пример"}
      </button>
      {!compact && (
        <button
          className={s.reset}
          disabled={step === "idle"}
          aria-label={de ? "Zurücksetzen" : "Сначала"}
          onClick={() => {
            seek(0);
            setStep("idle");
          }}
        >
          <Icon name="repeat" />
        </button>
      )}
      <small role="status">{status}</small>
    </div>
  );

  if (compact)
    return (
      <div className={s.compact}>
        <div className={s.sample}>
          <div className={s.row}>
            {hive} · {date}
            <img src="/bee.svg" width="28" alt="" />
          </div>
          <div className={s.transcript} data-text={text}>
            <span>
              {step === "idle" ? prompt : playing ? text.split(" ").slice(0, wordCount).join(" ") : text}
            </span>
          </div>
        </div>
        {controls}
      </div>
    );

  return (
    <section id="beispiel" className={s.demo} aria-labelledby="example-title">
      <div className={s.copy}>
        <h2 id="example-title">{de ? "Vom Diktat ins Journal" : "От диктовки к записи"}</h2>
        <p>
          {de
            ? "Der Honigraum ist aufgesetzt. Was willst du nächste Woche prüfen?"
            : "Магазин поставлен. Что проверить через неделю?"}
        </p>
        {controls}
        <span className="visually-hidden">
          {hive} · {date}. {text}
        </span>
      </div>
      <div className={s.frame} aria-hidden="true">
        <div className={s.phone}>
          <div className={s.status}>
            9:41
            <i />
            <svg width="66" height="16" viewBox="0 0 66 16" fill="currentColor">
              <path d="M1 14V9h3v5zm5 0V7h3v7zm5 0V4h3v10zm5 0V2h3v12zM24 5q9-8 19 0l-2.2 2.2q-7.3-6.1-14.6 0zM28 9q5-5 11 0l-2 2q-3.5-2.8-7 0zm3.3 3.6q2-2 4.4 0L33.5 15z" />
              <rect x="47" y="3" width="18" height="11" rx="3" />
            </svg>
          </div>
          <div className={s.row}>
            <div>
              {hive} <Icon name="down" size={18} />
              <small>{de ? "Stand am Waldrand" : "Пасека у леса"}</small>
            </div>
            <Icon name="settings" />
          </div>
          <div ref={screen} className={s.screen}>
            <section>
              <div className={s.row}>
                {de ? "Letzter Besuch · 3. Mai" : "Последний осмотр · 3 мая"}
                <Icon name="down" size={17} />
              </div>
              {last}
            </section>
            <strong>
              <Icon name="check" />
              {de ? "Im Journal gespeichert" : "Запись сохранена"}
            </strong>
            <figure />
            <article>
              <div className={s.row}>
                {date}
                <img src="/bee.svg" width="30" alt="" />
              </div>
              <div className={s.writing}>
                <u />
                <aside>{prompt}</aside>
                {text.split(" ").map((word, i) => (
                  <em key={i}>{word} </em>
                ))}
              </div>
            </article>
            <address className={s.row}>
              <Icon name="camera" />
              <output>
                {Array.from({ length: 11 }, (_, i) => (
                  <i key={i} />
                ))}
                <time>0:00</time>
              </output>
              <b>
                <Icon name="mic" size={26} />
                <span />
                <i />
              </b>
            </address>
            <footer>
              {save}
              <span>{save}</span>
              <i />
            </footer>
            <blockquote>
              <div className={s.row}>{de ? "3. Mai" : "3 мая"}</div>
              {last}
            </blockquote>
            <nav>
              <i />
              <span>
                <Icon name="edit" />
                <small>{de ? "Durchsicht" : "Осмотр"}</small>
              </span>
              <span>
                <Icon name="book" />
                <small>{de ? "Journal" : "Журнал"}</small>
              </span>
              <span>
                <Icon name="hive" />
              </span>
            </nav>
          </div>
        </div>
      </div>
    </section>
  );
}
