"use client";

import { classifyDictation, summarizeDictation, visitReminder } from "../lib/classify-dictation";
import dynamic from "next/dynamic";
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { JournalSidebar } from "./journal-sidebar";
import { NoteHistory } from "./note-history";
import { HiveSelector } from "./hive-selector";
import { Translation } from "./translation";
import { EntryPhotos, SavedPhotos } from "./entry-photos";
import type { WebAccount } from "../lib/web-sync";
import { useDesktop } from "../hooks/use-desktop";
import { FirstEntry } from "./first-entry";
import { useDrafts, usePhotoDrafts, type Draft } from "../hooks/use-drafts";
import { Sheet } from "./sheet";
import { Icon } from "./app-icon";
import type { liveScribe as LiveScribeFn } from "../lib/live-scribe";
import { useKeyboardInset } from "../hooks/use-keyboard-inset";
import { useHiveManager } from "../hooks/use-hive-manager";
import { siteOf } from "../lib/site-of";
import { createId, formatDate, journalDate, type Note } from "../lib/hive-state";

const Settings = dynamic(() => import("./settings").then((m) => m.Settings), { ssr: false });
const GuestImport = dynamic(() => import("./guest-import").then((m) => m.GuestImport), { ssr: false });
const AccountStatus = dynamic(() => import("./journal-status").then((m) => m.AccountStatus), { ssr: false });
const JournalStatus = dynamic(() => import("./journal-status").then((m) => m.JournalStatus), { ssr: false });

const empty = { done: "", next: "" };

const notebookDateFormats: Partial<Record<"de" | "ru", Intl.DateTimeFormat>> = {};
function formatNotebookDate(date: Date, language: "de" | "ru") {
  let fmt = notebookDateFormats[language];
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(language === "ru" ? "ru-RU" : "de-DE", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
    notebookDateFormats[language] = fmt;
  }
  return fmt.format(date);
}

function RecordingTimer({ active }: { active: boolean }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    setSeconds(0);
    if (!active) return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [active]);
  const mins = String(Math.floor(seconds / 60)).padStart(2, "0");
  const secs = String(seconds % 60).padStart(2, "0");
  return <>{mins}:{secs}</>;
}

export default function JournalApp({ account }: { account?: WebAccount }) {
  useKeyboardInset();
  const manager = useHiveManager(account);
  const { t, speech } = manager.locale;
  const tabs = [
    ["record", t("Осмотр", "Durchsicht"), "edit"],
    ["notes", t("Журнал", "Journal"), "book"],
    ["hives", t("Пасека", "Völker"), "hive"]
  ] as const;
  const [limit, setLimit] = useState(30);
  const editTrigger = useRef<string | null>(null);
  const { hive, error, setError } = manager;
  type Tab = (typeof tabs)[number][0];
  const [requestedView, setView] = useState<Tab | "settings" | "start">("start");
  const [directAccount, setDirectAccount] = useState(false);
  const [travel, setTravel] = useState(0);
  const settingsOrigin = useRef<Tab>("hives");
  const [editing, setEditing] = useState<Note>();
  const [editDraft, setEditDraft] = useState(empty);
  const { drafts, setDrafts, unavailable } = useDrafts(account?.userId, manager.ready, manager.data.hives);
  const draft = editing ? editDraft : (Object.hasOwn(drafts, hive.id) ? drafts[hive.id] : empty);
  const dictated = !editing && drafts[hive.id]?.dictated;
  const review = dictated && !!draft.next;
  const { pictures, setPictures, photosUnavailable, photosLoaded } = usePhotoDrafts(account?.userId, manager.ready, manager.data.hives);
  const [processing, setProcessing] = useState(false);
  const photos = !editing && Object.hasOwn(pictures, hive.id) ? pictures[hive.id] : [];
  const photoLabel = t("Фото осмотра", "Foto der Durchsicht");
  const draftText = draft.done.trim() || draft.next.trim() || (photos.length ? photoLabel : "");
  const entryAction = draftText
    ? t("Продолжить черновик", "Entwurf fortsetzen")
    : t("Новая запись", "Neuer Eintrag");
  const lastInput = useRef<keyof Draft>("done");
  const [dictation, setDictation] = useState<{
    field: keyof Draft;
    phase: "pending" | "recording" | "transcribing";
  }>();
  const [planHive, setPlanHive] = useState("");
  const [draftMenu, setDraftMenu] = useState<"options" | "discard">();
  const manualPlan = !editing && planHive === hive.id;
  const [discard, setDiscard] = useState(false);
  const [saved, setSaved] = useState("");
  const [assignment, setAssignment] = useState<{ id: string; original: string; result: Draft }>();
  const [spoken, setSpoken] = useState<{ hiveId: string; original: string; result: Draft }>();
  const matchesSpeech = !editing && spoken?.hiveId === hive.id &&
    spoken.result.done === draft.done && spoken.result.next === draft.next;
  const recording = dictation?.phase === "recording";
  const transcribing = dictation?.phase === "transcribing";
  const busy = !!dictation || processing || !photosLoaded;
  const [saveErrorField, setSaveErrorField] = useState<keyof Draft>("done");
  const [recordError, setRecordError] = useState<{ field: keyof Draft; message: string }>();
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const live = useRef<ReturnType<typeof LiveScribeFn> | null>(null);
  const waveFrameRef = useRef<((history: number[], level: number) => number[]) | null>(null);
  const wave = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = wave.current;
    if (!recording || !element || !live.current?.hasMeter()) return;
    const bars = Array.from(element.querySelectorAll("span"));
    const history = Array<number>((bars.length + 1) / 2).fill(0);
    element.dataset.active = "true";
    let frameId = 0;
    let lastDraw = 0;
    const step = (now: number) => {
      if (now - lastDraw >= 55) {
        lastDraw = now;
        const wf = waveFrameRef.current;
        if (wf) {
          const frame = wf(history, live.current?.level() ?? 0);
          for (let index = 0; index < bars.length; index++) {
            bars[index].style.transform = `scaleY(${0.1 + frame[index] * 0.9})`;
            bars[index].style.opacity = String(0.45 + frame[index] * 0.55);
          }
        }
      }
      frameId = requestAnimationFrame(step);
    };
    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [recording]);
  const [preview, setPreview] = useState("");
  const [connection, setConnection] = useState<"connecting" | "live" | "fallback">("connecting");
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const pendingRequest = useRef(0);
  const [trashOpen, setTrashOpen] = useState(false);
  const inTrash = trashOpen && manager.trash.length > 0;
  const [allHives, setAllHives] = useState(false);
  const [query, setQuery] = useState("");
  const [editedResult, setEditedResult] = useState("");
  const recordStream = useRef<MediaStream | undefined>(undefined);
  const request = useRef<AbortController | undefined>(undefined);

  // Refresh open journals at local midnight and after a suspended tab wakes.
  const [calendarDay, setCalendarDay] = useState(() => new Date().toDateString());
  useEffect(() => {
    let timer: number;
    function refreshDay() {
      const now = new Date();
      setCalendarDay(now.toDateString());
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      window.clearTimeout(timer);
      timer = window.setTimeout(refreshDay, midnight.getTime() - now.getTime() + 50);
    }
    refreshDay();
    document.addEventListener("visibilitychange", refreshDay);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refreshDay);
    };
  }, []);

  const [hydrated, setHydrated] = useState(false);
  useLayoutEffect(() => {
    window.__imkerEndEarlyInput?.();
    setHydrated(true);
  }, []);

  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (field && (preview || transcribing)) field.scrollTop = field.scrollHeight;
  }, [preview, transcribing]);
  const dirty = editing && (draft.done !== editing.done || draft.next !== editing.next);
  const wide = useDesktop();
  const desktop = wide && !((dictation || processing) && !editing && requestedView === "start");
  const view = requestedView === "start" ? (desktop ? "notes" : "record") : requestedView;
  const entry = view === "record" || !!editing;
  const returnTo = useRef(0);

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").then(async () => {
        if (account?.offline) return;
        // Warm the local tools only after the worker can cache their chunks.
        await navigator.serviceWorker.ready;
        if (!navigator.serviceWorker.controller) {
          await new Promise<void>(resolve => navigator.serviceWorker.addEventListener(
            "controllerchange", () => resolve(), { once: true }
          ));
        }
        // Every lazy tool must reach the cache here, or opening it offline throws a ChunkLoadError.
        await Promise.allSettled([
          import("./settings"),
          import("./cloud-panel"),
          import("./journal-status"),
          import("./site-editor"),
          import("./map-picker"),
          import("../medova/demo"),
        ]);
      }).catch(() => undefined);
    function activateFont() { document.documentElement.dataset.allo = "1"; }
    const fontTimer = setTimeout(() => {
      if (document.documentElement.dataset.allo) return;
      const family = getComputedStyle(document.documentElement).getPropertyValue("--allo").trim();
      if (!family || !document.fonts?.load) return;
      void document.fonts.load("400 16px " + family).then(() => {
        if (document.activeElement?.matches("textarea, input")) {
          document.activeElement.addEventListener("blur", activateFont, { once: true });
        } else activateFont();
      }).catch(() => undefined);
    }, 3500);
    return () => {
      clearTimeout(fontTimer);
      pendingRequest.current++;
      request.current?.abort();
      recordStream.current?.getTracks().forEach(track => track.stop());
      live.current?.cancel();
      live.current = null;
      const recorder = mediaRecorderRef.current;
      if (recorder) {
        recorder.onstop = recorder.onerror = null;
        mediaRecorderRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!dirty && !busy && !photosUnavailable) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, busy, photosUnavailable]);

  useEffect(() => {
    if (!manager.ready && busy) cancelWait();
  }, [manager.ready, busy]);

  useLayoutEffect(() => {
    if (editing) document.querySelector<HTMLElement>(".edit-title")?.focus({ preventScroll: true });
    else if (editTrigger.current) {
      document.getElementById(editTrigger.current)?.focus({ preventScroll: true });
      editTrigger.current = null;
    }
    if (!desktop || !editing) window.scrollTo(0, view === "notes" && !editing ? returnTo.current : 0);
  }, [view, editing, desktop]);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(""), 4000);
    return () => clearTimeout(timer);
  }, [saved]);

  useEffect(() => {
    if (!recording) return;
    const stop = () => {
      if (mediaRecorderRef.current) stopRecording();
    };
    const limit = setTimeout(stop, 180000);
    const onHidden = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      clearTimeout(limit);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [recording]);

  function change(field: keyof Draft, update: (value: string) => string) {
    const apply = (current: Draft) => ({ ...current, [field]: update(current[field]) });
    if (editing) setEditDraft(apply);
    else setDrafts((all) => ({ ...all, [hive.id]: apply(Object.hasOwn(all, hive.id) ? all[hive.id] : empty) }));
  }

  function search(value: string) {
    setQuery(value);
    setLimit(30);
    setEditedResult("");
  }

  function navigate(next: typeof view) {
    if (view === next && !editing) {
      window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
      return;
    }
    if (next === "settings" && view !== "settings") {
      settingsOrigin.current = view;
      if (view === "notes") returnTo.current = window.scrollY;
    }
    setError("");
    setRecordError(undefined);
    setDiscard(false);
    setEditing(undefined);
    lastInput.current = "done";
    if (!editing && next !== view && next !== "settings" && view !== "settings") {
      returnTo.current = 0;
      setAllHives(false);
      search("");
    }
    if (next !== "settings" && view !== "settings") setTrashOpen(false);
    if (next !== "settings") setDirectAccount(false);
    setView(next);
  }

  useEffect(() => {
    if (!editing || busy || discard || !desktop) return;
    function cancel(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.isComposing || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      if (dirty) setDiscard(true);
      else navigate("notes");
    }
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [editing, busy, discard, desktop, dirty]);

  const canSave = !busy && !!draftText && (!editing || dirty);
  async function save() {
    if (!canSave) return;
    const attachment = photos.length ? { id: createId("note"), photoCount: photos.length } : undefined;
    let photoApi: typeof import("../lib/web-photos") | undefined;
    if (attachment) {
      setProcessing(true);
      try {
        photoApi = await import("../lib/web-photos");
        await photoApi.saveAlbum(account?.userId, attachment.id, photos);
      } catch {
        setError(t("Не удалось сохранить фото. Проверьте свободное место.", "Foto konnte nicht gespeichert werden. Prüfe den freien Speicher."));
        return;
      } finally {
        setProcessing(false);
      }
    }
    const done = draft.done.trim() || (!draft.next.trim() && attachment ? photoLabel : "");
    const next = draft.next.trim();
    // Respect explicit corrections and edits. Only classify the free-form notebook.
    const parts = !editing && !manualPlan && !dictated && !next && done ? classifyDictation(done, "done") : undefined;
    const result = parts?.next ? { done: parts.done, next: parts.done ? parts.next : done } : { done, next };
    const id = manager.saveNote(result.done, result.next, editing, attachment);
    if (attachment && !id && photoApi) void photoApi.removeAlbum(account?.userId, attachment.id).catch(() => undefined);
    if (attachment && id) setPictures(all => ({ ...all, [hive.id]: [] }));
    if (!id) {
      setSaveErrorField(lastInput.current);
      return;
    }
    setPlanHive("");
    if (!editing) setDrafts((all) => ({ ...all, [hive.id]: empty }));
    else if (query.trim()) setEditedResult(id);
    const original = parts?.next ? done : matchesSpeech ? spoken.original : "";
    setAssignment(original ? { id, original, result } : undefined);
    if (matchesSpeech) setSpoken(undefined);
    setSaved(id);
    navigate("notes");
  }

  const previousTranscript = useRef<{ top: number; text: string; scroll: number } | null>(null);
  useLayoutEffect(() => {
    const before = previousTranscript.current;
    previousTranscript.current = null;
    const field = document.querySelector<HTMLTextAreaElement>(".review #done");
    if (!review || !field || !before || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Move the existing lines from their live position while the plan separates.
    const delta = before.top - field.getBoundingClientRect().top;
    const slide = [{ transform: `translateY(${delta}px)` }, { transform: "translateY(0)" }];
    const timing = { duration: 290, easing: "cubic-bezier(.42,0,.2,1)" };
    const animations = [field.animate(slide, timing)];
    const page = field.parentElement!;
    const label = page.querySelector('label[for="done"]');
    const plan = page.querySelector(".entry-group");
    const reveal = (element: Element | null, delay: number, y: number) => {
      if (element) animations.push(element.animate([
        { opacity: 0, transform: `translateY(${y}px)` },
        { opacity: 1, transform: "translateY(0)" }
      ], { duration: 210, delay, fill: "backwards", easing: "cubic-bezier(.22,.61,.36,1)" }));
    };
    reveal(label, 90, -5);
    reveal(plan, 70, 12);
    reveal(page.querySelector(":scope > .field-footer"), 0, 3);

    // Crossfade the old wording on the same baseline without blocking edits.
    const copy = field.cloneNode(false) as HTMLTextAreaElement;
    copy.removeAttribute("id");
    copy.removeAttribute("aria-label");
    copy.setAttribute("aria-hidden", "true");
    copy.inert = true;
    copy.value = before.text;
    Object.assign(copy.style, {
      position: "absolute", pointerEvents: "none", backgroundColor: "var(--card)",
      top: field.offsetTop + "px", left: field.offsetLeft + "px",
      width: field.offsetWidth + "px", height: field.offsetHeight + "px"
    });
    page.append(copy);
    copy.scrollTop = before.scroll;
    animations.push(copy.animate(slide, timing));
    const fade = copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 165, easing: "ease-in-out" });
    fade.onfinish = () => copy.remove();
    const stop = () => {
      copy.remove();
      fade.cancel();
      animations.forEach(animation => animation.cancel());
    };
    page.addEventListener("pointerdown", stop, { once: true });
    return () => {
      page.removeEventListener("pointerdown", stop);
      stop();
    };
  }, [review]);

  function appendTranscript(field: keyof Draft, text: string) {
    const parts = summarizeDictation(text, field);
    const input = fieldRef.current;
    if (!editing && !draft.next && parts.next && input) {
      previousTranscript.current = { top: input.getBoundingClientRect().top, text: input.value, scroll: input.scrollTop };
    }
    if (!editing && (matchesSpeech || (!draft.next && (parts.next || parts.done !== text)))) {
      setSpoken({
        hiveId: hive.id,
        original: [matchesSpeech ? spoken.original : draft.done, text].filter(Boolean).join(" "),
        result: {
          done: [draft.done, parts.done].filter(Boolean).join(" "),
          next: [draft.next, parts.next].filter(Boolean).join(" "),
        },
      });
    }
    if (!editing) setDrafts(all => ({ ...all, [hive.id]: { ...(all[hive.id] ?? empty), dictated: true } }));
    for (const target of ["done", "next"] as const) {
      if (parts[target]) change(target, current => [current, parts[target]].filter(Boolean).join(" "));
    }
  }

  async function transcribeAudio(audio: Blob) {
    const formData = new FormData();
    formData.append("language", speech);
    formData.append("audio", audio, `recording.${audio.type.includes("mp4") ? "mp4" : "webm"}`);

    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), 30000);
    const response = await fetch("/api/transcribe", {
      method: "POST", signal: controller.signal, body: formData
    }).finally(() => clearTimeout(timer));

    if (response.status === 429) throw new Error("rate_limit");
    const result = (await response.json()) as { text?: string; error?: string };
    if (!response.ok || !result.text) {
      throw new Error(result.error ?? t("Распознавание не удалось.", "Spracherkennung fehlgeschlagen."));
    }

    return result.text;
  }

  async function startRecording(field: keyof Draft) {
    if (busy || mediaRecorderRef.current || live.current) return;
    lastInput.current = field;
    const report = (message: string) => setRecordError({ field, message });
    setRecordError(undefined);

    if (!navigator.onLine) {
      report(t("Для диктовки нужен интернет. Можно ввести текст.", "Zum Diktieren brauchst du Internet. Du kannst weiterhin tippen."));
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      report(
        t(
          "Запись голоса не поддерживается в этом браузере. Используйте текстовое поле.",
          "Dieser Browser unterstützt keine Aufnahme. Bitte den Text eintippen."
        )
      );
      return;
    }

    const capture = ++pendingRequest.current;
    setDictation({ field, phase: "pending" });
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordStream.current = stream;
      const [scribeMod, levelMod] = await Promise.all([
        import("../lib/live-scribe"),
        import("../lib/voice-level"),
      ]);
      waveFrameRef.current = levelMod.waveFrame;
      if (capture !== pendingRequest.current || document.hidden) {
        stream.getTracks().forEach(track => track.stop());
        if (capture === pendingRequest.current) setDictation(undefined);
        return;
      }
      const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 64000 });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };

      mediaRecorderRef.current = recorder;
      setConnection("connecting");
      const session = scribeMod.liveScribe(stream, { onText: setPreview, onStatus: setConnection }, speech);
      live.current = session;
      recorder.onstop = async () => {
        if (live.current !== session) return;
        setDictation({ field, phase: "transcribing" });
        const final = session.stop();
        mediaRecorderRef.current = null;
        stream?.getTracks().forEach((track) => track.stop());
        recordStream.current = undefined;
        try {
          const text = await final;
          if (live.current !== session) return;
          const transcript =
            text || (await transcribeAudio(new Blob(chunks, { type: recorder.mimeType || "audio/webm" })));
          if (live.current === session) appendTranscript(field, transcript);
        } catch (issue) {
          if (live.current !== session) return;
          const partial = session.preview();
          if (partial) appendTranscript(field, partial);
          report(
            partial
              ? t(
                  "Проверьте текст. Запись распознана не полностью.",
                  "Bitte den Text prüfen. Die Aufnahme wurde nur teilweise erkannt."
                )
              : issue instanceof Error && issue.message === "rate_limit"
              ? t("Слишком много записей. Попробуйте через минуту.", "Zu viele Aufnahmen. Versuche es in einer Minute erneut.")
              : t(
                  "Не удалось распознать речь. Проверьте соединение или введите текст.",
                  "Sprache nicht erkannt. Bitte die Verbindung prüfen oder den Text eintippen."
                )
          );
        } finally {
          if (live.current === session) {
            live.current = null;
            setPreview("");
            setDictation(undefined);
          }
        }
      };
      recorder.onerror = () => {
        if (live.current !== session) return;
        session.cancel();
        live.current = null;
        recorder.onstop = null;
        mediaRecorderRef.current = null;
        stream?.getTracks().forEach(track => track.stop());
        recordStream.current = undefined;
        if (session.preview()) appendTranscript(field, session.preview());
        setPreview("");
        setDictation(undefined);
        report(t("Запись прервалась. Проверьте текст.", "Aufnahme unterbrochen. Bitte prüfe den Text."));
      };
      recorder.start();
      setDictation({ field, phase: "recording" });
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      if (capture !== pendingRequest.current) return;
      live.current?.cancel();
      live.current = null;
      recordStream.current = undefined;
      mediaRecorderRef.current = null;
      report(t("Не удалось получить доступ к микрофону. Разрешите доступ в настройках браузера или введите текст.", "Kein Zugriff auf das Mikrofon. Erlaube den Zugriff im Browser oder tippe deinen Text ein."));
      setDictation(undefined);
    }
  }

  function stopRecording() {
    const recorder = mediaRecorderRef.current;
    if (!dictation || !recorder || recorder.state === "inactive") return;
    setDictation({ field: dictation.field, phase: "transcribing" });
    live.current?.stop();
    recorder.stop();
  }

  function cancelWait() {
    pendingRequest.current++;
    request.current?.abort();
    const partial = live.current?.preview();
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.onstop = mediaRecorderRef.current.onerror = null;
      mediaRecorderRef.current = null;
    }
    recordStream.current?.getTracks().forEach(track => track.stop());
    recordStream.current = undefined;
    live.current?.cancel();
    live.current = null;
    if (partial && dictation) appendTranscript(dictation.field, partial);
    setPreview("");
    setDictation(undefined);
  }

  function showAccount() {
    setDirectAccount(true);
    navigate("settings");
  }

  function selectHive(id: string) {
    lastInput.current = "done";
    manager.select(id);
    setTrashOpen(false);
    setAllHives(false);
    setSaved("");
    search("");
    setError("");
    setRecordError(undefined);
    returnTo.current = 0;
    if (desktop) {
      setView("notes");
      window.scrollTo(0, 0);
    }
  }

  const selectHiveRef = useRef(selectHive);
  selectHiveRef.current = selectHive;
  const handleSelectHive = useCallback((id: string) => selectHiveRef.current(id), []);
  const toggleManageRef = useRef(() => navigate(view === "hives" ? "notes" : "hives"));
  toggleManageRef.current = () => navigate(view === "hives" ? "notes" : "hives");
  const handleToggleManage = useCallback(() => toggleManageRef.current(), []);

  const last = manager.hiveNotes[0];
  const today = useMemo(() => new Date(calendarDay), [calendarDay]);
  const notebookDateLabel = useMemo(
    () => formatNotebookDate(today, manager.locale.language),
    [today, manager.locale.language],
  );
  const lastSummaryText = useMemo(
    () =>
      !last
        ? ""
        : last.next
          ? visitReminder(last.next, new Date(last.createdAt), today, manager.locale.language)
          : last.done,
    [last, today, manager.locale.language],
  );
  const lastDateLabel = useMemo(
    () => (last ? journalDate(last.createdAt, manager.locale.language, today) : ""),
    [last, today, manager.locale.language],
  );

  if (!manager.ready || manager.phase === "access") return <JournalStatus manager={manager} />;

  const singleField = !editing && !review && !manualPlan && !draft.next;
  const editedHive = editing ? manager.visible.find(item => item.id === editing.hiveId) : hive;
  const sidebar = desktop && view !== "settings";
  const journalActions = <>
    {desktop && view === "notes" && !inTrash && (
      <button className="new-inspection honey" disabled={busy} onClick={() => navigate("record")}>
        <Icon name={draftText ? "edit" : "plus"} size={18} />{entryAction}
      </button>
    )}
    {account && (
      <Suspense fallback={null}>
        <AccountStatus manager={manager} disabled={busy} open={showAccount} />
      </Suspense>
    )}
    <button type="button" className="gear" disabled={busy} aria-label={t("Настройки", "Einstellungen")}
      onPointerEnter={() => { void import("./settings"); }}
      onClick={() => navigate("settings")}>
      <Icon name="settings" />
    </button>
  </>;
  const journal = (
    <>
      {!desktop && !editing && (view === "record" || view === "notes") && (
          <header className="inspection-header">
            <h1 className={entry ? "visually-hidden" : undefined}>{view === "record" ? t("Осмотр", "Durchsicht") : inTrash ? t("Корзина", "Papierkorb") : t("Журнал", "Journal")}</h1>
            <div className="journal-context">
            <label className="picker">
              <span>
                {t("Улей", "Volk")} {manager.displayName(hive)}
                {siteOf(hive)?.name && <small>{siteOf(hive)?.name}</small>}
              </span>
              <Icon name="down" size={16} />
              <select
                aria-label={t("Выбранный улей", "Ausgewähltes Volk")}
                disabled={!hydrated || busy}
                value={hive.id}
                onChange={event => selectHive(event.target.value)}
              >
                {manager.visible.map((h) => (
                  <option key={h.id} value={h.id}>
                    {t("Улей", "Volk")} {manager.displayName(h)}
                  </option>
                ))}
              </select>
            </label>
            {journalActions}
            </div>
          </header>
      )}

      {account && !account.offline && (
        <Suspense fallback={null}>
          <GuestImport manager={manager} />
        </Suspense>
      )}
      {view === "settings" && <Settings initialAccount={directAccount} manager={manager} back={() => navigate(settingsOrigin.current)} />}
      {view === "hives" && <HiveSelector manager={manager} entryAction={entryAction} navigate={navigate} />}
      {view === "notes" && (!editing || desktop) && (
          <NoteHistory
            desktop={desktop}
            desktopActions={desktop && journalActions}
            allHives={allHives}
            scope={value => { setAllHives(value); search(query); }}
            manager={manager}
            t={t}
            draftText={draftText}
            inTrash={inTrash}
            setTrashOpen={setTrashOpen}
            query={query}
            search={search}
            editedResult={editedResult}
            limit={limit}
            more={() => setLimit((n) => n + 30)}
            saved={saved}
            assignment={assignment}
            undoAssignment={note => {
              if (assignment && manager.saveNote(assignment.original, "", note)) {
                setAssignment(undefined);
                setSaved(note.id);
              }
            }}
            entryAction={entryAction}
            create={() => navigate("record")}
            edit={(note) => {
              editTrigger.current = "edit-" + note.id;
              returnTo.current = window.scrollY;
              setSaved("");
              setEditing(note);
              setEditDraft({ done: note.done, next: note.next });
            }}
          />
      )}
    </>
  );
  const entryOptions = <button type="button" className="entry-options" disabled={busy}
    aria-label={t("Параметры записи", "Eintragsoptionen")} onClick={() => setDraftMenu("options")}>
    <img alt="" src="/bee.svg" width="30" height="30" />
  </button>;
  function renderField(field: keyof Draft): React.ReactElement {
    const label =
      field === "done" ? t("Сделано", "Erledigt") : t("Следующий осмотр", "Nächste Durchsicht");
    const active = dictation?.field === field;
    const waiting = active && !recording;
    const messages = [
      recordError?.field === field && recordError.message,
      saveErrorField === field && error
    ];
    return (
      <div key={field} className="entry-group">
        <div className={active ? "entry-field dictating" : "entry-field"}>
          {(singleField || review) && field === "done" && <div className="notebook-date" key={hydrated ? "local" : "initial"} suppressHydrationWarning>
            {notebookDateLabel}
            {entryOptions}
          </div>}
          {!singleField && <label htmlFor={field}>
            <span className={field}><Icon name={field === "done" ? "check" : "next"} size={18} /></span>
            {label}
          </label>}
          <textarea
            id={field}
            aria-label={label}
            ref={active ? fieldRef : undefined}
            value={
              active && preview
                ? [draft[field], preview].filter(Boolean).join(" ")
                : draft[field]
            }
            readOnly={!hydrated || busy}
            suppressHydrationWarning
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && !event.nativeEvent.isComposing) {
                event.preventDefault();
                save();
              }
            }}
            onFocus={() => {
              if (!busy) lastInput.current = field;
            }}
            onChange={(event) => {
              const value = event.target.value;
              change(field, () => value);
            }}
            placeholder={
              field === "done"
                ? t("Что вы сделали сегодня?", "Was hast du heute gemacht?")
                : t("Например, проверить корм", "Zum Beispiel „Futter prüfen“")
            }
          />
          {review && field === "done" && renderField("next")}
          <div className="field-footer">
            {field === "done" && (!editing ? (
              <EntryPhotos key={hive.id} t={t} busy={busy} working={setProcessing}
                images={photos} change={images => setPictures(all => ({ ...all, [hive.id]: images }))} />
            ) : editing.photoCount ? (
              <SavedPhotos id={editing.id} user={account?.userId} t={t} />
            ) : null)}
            {/[а-яё]/i.test(draft[field]) && (
              <Translation disabled={busy} key={field} text={draft[field]} t={t} />
            )}
            {active && recording && (
              <div className="field-status">
                <span className="voice-wave" ref={wave} aria-hidden="true">
                  {Array.from({ length: 9 }, (_, index) => <span key={index} />)}
                </span>
                <span className="live-status" data-connection={connection}>
                  <RecordingTimer active={recording} /> <span className={connection === "live" ? "visually-hidden" : undefined} role="status">{connection === "live"
                    ? t("Текст в реальном времени", "Live-Mitschrift")
                    : connection === "fallback"
                      ? t("Текст появится после остановки", "Text folgt nach dem Stopp")
                      : t("Подключение…", "Spracherkennung startet …")}</span>
                </span>
              </div>
            )}
            {waiting && (
              <div className="field-status">
                <span className="voice-spinner" aria-hidden="true" />
                <span className="live-status" role="status">
                  {transcribing ? t("Распознаю речь…", "Sprache wird erkannt …") : t("Подключение…", "Verbinde …")}
                </span>
              </div>
            )}
            <button
              type="button"
              className={waiting ? "cancel-recording" : active ? "field-mic recording" : "field-mic"}
              disabled={busy && !active}
              title={waiting ? t("Отмена", "Abbrechen") : undefined}
              aria-label={waiting ? t("Отмена", "Abbrechen")
                : active ? t("Завершить запись", "Aufnahme beenden")
                : field === "done"
                  ? t("Записать выполненную работу голосом", "Arbeit per Sprache erfassen")
                  : t("Записать план голосом", "Plan per Sprache erfassen")}
              onClick={waiting ? cancelWait : active ? stopRecording : () => startRecording(field)}
            >
              {waiting ? <Icon name="close" size={24} /> : active ? <b /> : <Icon name="mic" size={26} />}
            </button>
          </div>
        </div>
        {messages.map(message => message && (
          <p key={message} className="field-error" role="alert">
            <Icon name="alert" size={18} />{message}
          </p>
        ))}
      </div>
    );
  }

  const composer = (
    <>
      {editing && (
        <>
          <header>
            <button disabled={busy} onClick={() => (dirty ? setDiscard(true) : navigate("notes"))}>
              {t("Отмена", "Abbrechen")}
            </button>
            <strong className="hive-name">
              {t("Улей", "Volk")} {editedHive ? manager.displayName(editedHive) : "…"}
            </strong>
          </header>
          <h1 className="edit-title" tabIndex={-1}>{t("Изменить запись", "Eintrag bearbeiten")}</h1>
          <p className="date">{formatDate(editing.createdAt)}</p>
        </>
      )}
      {entry && !editing && (singleField || review) && manager.data.notes.length === 0 && (
        <FirstEntry language={manager.locale.language} disabled={busy}
          onWrite={() => document.getElementById(lastInput.current)?.focus()} />
      )}
      {entry && !editing && last && (
        <details className="last-plan" key={hive.id}>
          <summary>
            <strong>{last.next ? t("План с прошлого осмотра", "Beim letzten Mal geplant") : t("Последний осмотр", "Letzter Besuch")} · {lastDateLabel}</strong>
            <span>{lastSummaryText}</span>
            <Icon name="down" size={18} />
          </summary>
        </details>
      )}
      {entry && (
        <section className={review ? "recorder notebook review" : singleField ? "recorder notebook" : "recorder"}>
          {!editing && !singleField && !review && <div className="notebook-date">
            {t("Осмотр", "Durchsicht")}{entryOptions}
          </div>}
          {renderField("done")}
          {!singleField && !review && renderField("next")}
          {(unavailable || photosUnavailable) && !editing && <p role="status">{t("Сохраните запись перед выходом.", "Speichere den Eintrag, bevor du die Seite verlässt.")}</p>}
          {!canSave && (
            <span id="entry-hint" hidden>
              {processing ? t("Обработка фото…", "Foto wird verarbeitet …") : busy ? t("Дождитесь окончания диктовки.", "Warte, bis das Diktat abgeschlossen ist.")
                : editing && !dirty ? t("Сначала измените текст.", "Ändere zuerst den Text.")
                : t("Добавьте текст или фото.", "Füge Text oder ein Foto hinzu.")}
            </span>
          )}
          <button
            className="primary honey"
            aria-describedby={canSave ? undefined : "entry-hint"}
            disabled={!canSave}
            onClick={save}
          >
            {editing
              ? t("Сохранить изменения", "Änderungen speichern")
              : t("Сохранить запись", "Eintrag speichern")}
          </button>
        </section>
      )}
    </>
  );
  return (
    <main className={"shell journal-shell" + (editing ? " editing" : "") + (sidebar ? " desktop-journal" : "")}>
      {sidebar && <JournalSidebar manager={manager} select={handleSelectHive} managing={view === "hives"}
        manage={handleToggleManage} disabled={!!editing || busy} />}
      {sidebar ? (
        <>
          <div className="journal-workspace" inert={!!editing}>
            {view === "record" && <div className="desktop-inspection">
              <header>
                <button className="gear" disabled={busy} aria-label={t("Назад", "Zurück")} onClick={() => navigate("notes")}>
                  <Icon name="back" />
                </button>
                <h1>{t("Улей", "Volk")} {manager.displayName(hive)}</h1>
              </header>
              {composer}
            </div>}
            {journal}
          </div>
          {editing && <div className="entry-workspace">{composer}</div>}
        </>
      ) : <>{journal}{composer}</>}
      {draftMenu === "options" && <Sheet t={t} title={t("Параметры записи", "Eintragsoptionen")} close={() => setDraftMenu(undefined)}>
        <button className="primary honey" onClick={() => {
          setPlanHive(hive.id);
          setDraftMenu(undefined);
          requestAnimationFrame(() => document.getElementById("next")?.focus());
        }}>{t("Следующий осмотр", "Nächste Durchsicht")}</button>
        {draftText && <button className="danger" onClick={() => setDraftMenu("discard")}>
          {t("Удалить черновик", "Entwurf verwerfen")}
        </button>}
      </Sheet>}
      {draftMenu === "discard" && <Sheet t={t} title={t("Удалить черновик?", "Entwurf verwerfen?")} close={() => setDraftMenu(undefined)}>
        <p>{t("Текст и фотографии черновика будут удалены.", "Text und Fotos dieses Entwurfs werden entfernt.")}</p>
        <button className="secondary" onClick={() => setDraftMenu(undefined)}>{t("Отмена", "Abbrechen")}</button>
        <button className="danger" onClick={() => {
          setDrafts(all => ({ ...all, [hive.id]: empty }));
          setPictures(all => ({ ...all, [hive.id]: [] }));
          setSpoken(undefined);
          setPlanHive("");
          setDraftMenu(undefined);
          setRecordError(undefined);
          setError("");
        }}>{t("Удалить", "Verwerfen")}</button>
      </Sheet>}
      {discard && (
        <Sheet
          t={t}
          title={t("Отменить изменения?", "Änderungen verwerfen?")}
          close={() => setDiscard(false)}
        >
          <p>{t("В журнале останется прежняя запись.", "Der bisherige Eintrag bleibt im Journal.")}</p>
          <button className="primary" onClick={() => setDiscard(false)}>
            {t("Продолжить редактирование", "Weiter bearbeiten")}
          </button>
          <button className="danger" onClick={() => navigate("notes")}>
            {t("Не сохранять", "Verwerfen")}
          </button>
        </Sheet>
      )}
      {!desktop && !editing && view !== "settings" && (
        <nav className="bottom-nav" data-view={view} data-travel={travel} aria-label={t("Основные разделы", "Hauptnavigation")}>
          <span className="dock-mark" aria-hidden="true" />
          {tabs.map(([id, label, icon]) => (
            <button
              key={id}
              disabled={busy}
              aria-current={view === id ? "page" : undefined}
              data-tab={id}
              onClick={event => {
                const distance = Math.abs(tabs.findIndex(tab => tab[0] === view) - tabs.findIndex(tab => tab[0] === id));
                setTravel(event.detail === 0 ? 0 : distance === 2 ? 245 : 205);
                navigate(id);
              }}
            >
              <i><Icon name={icon} /><span>{label}</span></i>
            </button>
          ))}
        </nav>
      )}
    </main>
  );
}
