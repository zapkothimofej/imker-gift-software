import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Translate } from "../hooks/use-language";
import { getCachedAlbum, readAlbum, subscribeAlbum } from "../lib/web-photos";
import { Icon } from "./app-icon";
import { Sheet } from "./sheet";
import styles from "./entry-photos.module.css";

function encode(source: HTMLVideoElement | ImageBitmap) {
  const width =
    source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const height =
    source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  const scale = Math.min(1, 1440 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx || !canvas.width || !canvas.height) throw new Error();
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.8, 0.65, 0.5]) {
    const url = canvas.toDataURL("image/jpeg", quality);
    if (url.startsWith("data:image/jpeg;base64,") && url.length <= 2000023)
      return url;
  }
  throw new Error();
}

function Strip({
  images,
  t,
  remove,
}: {
  images: string[];
  t: Translate;
  remove?: (index: number) => void;
}) {
  const [index, show] = useState(-1);
  const [scale, setScale] = useState(1);
  const zoom = scale > 1;
  const pinch = useRef(0);
  const pinchFrame = useRef(0);
  const pendingScale = useRef(1);
  const anchor = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  useEffect(() => () => cancelAnimationFrame(pinchFrame.current), []);
  const open = !!images[index];
  function move(step: number) {
    if (!images[index + step]) return;
    setScale(1);
    show(index + step);
  }
  useLayoutEffect(() => {
    const box = viewport.current;
    if (!box) return;
    const point = anchor.current;
    box.scrollLeft = point ? point.x * box.scrollWidth - point.left : (box.scrollWidth - box.clientWidth) / 2;
    box.scrollTop = point ? point.y * box.scrollHeight - point.top : (box.scrollHeight - box.clientHeight) / 2;
    anchor.current = null;
  }, [scale, index]);
  function distance(touches: React.TouchList) {
    return Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
  }
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const dialog = ref.current!;
    const top = window.scrollY;
    document.body.style.setProperty("--sheet-top", -top + "px");
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.removeProperty("--sheet-top");
      window.scrollTo({ top, behavior: "instant" });
    };
  }, [open]);
  if (!images.length) return null;
  return (
    <div className={styles.strip}>
      {images.map((url, i) => (
        <div key={i}>
          <button
            className={styles.thumb}
            aria-label={t("Открыть фото", "Foto öffnen") + " " + (i + 1)}
            onClick={() => { setScale(1); show(i); }}
          >
            <img alt="" src={url} loading="lazy" decoding="async" />
          </button>
          {remove && (
            <button
              className={styles.remove}
              onClick={() => remove(i)}
              aria-label={t("Убрать фото", "Foto entfernen") + " " + (i + 1)}
            >
              <Icon name="close" size={17} />
            </button>
          )}
        </div>
      ))}
      {open && (
        <dialog
          ref={ref}
          className={styles.viewer}
          aria-label={t("Фото", "Foto")}
          onClose={() => show(-1)}
          onKeyDown={event => {
            if (zoom) return;
            if (event.key === "ArrowLeft") move(-1);
            if (event.key === "ArrowRight") move(1);
          }}
        >
          <div className={styles.viewport} ref={viewport}
            onTouchStart={event => {
              pinch.current = event.touches.length === 2 ? distance(event.touches) / scale : 0;
              const touch = event.touches[0];
              swipe.current = !zoom && event.touches.length === 1
                ? { x: touch.clientX, y: touch.clientY } : null;
            }}
            onTouchMove={event => {
              if (event.touches.length !== 2 || !pinch.current) return;
              const box = event.currentTarget;
              const [a, b] = [event.touches[0], event.touches[1]];
              const left = (a.clientX + b.clientX) / 2;
              const top = (a.clientY + b.clientY) / 2;
              anchor.current = { left, top, x: (box.scrollLeft + left) / box.scrollWidth,
                y: (box.scrollTop + top) / box.scrollHeight };
              pendingScale.current = Math.max(1, Math.min(5, distance(event.touches) / pinch.current));
              if (!pinchFrame.current) {
                pinchFrame.current = requestAnimationFrame(() => {
                  pinchFrame.current = 0;
                  setScale(pendingScale.current);
                });
              }
            }}
            onTouchEnd={event => {
              pinch.current = 0;
              const start = swipe.current;
              swipe.current = null;
              if (!start) return;
              const touch = event.changedTouches[0];
              const dx = touch.clientX - start.x;
              if (Math.abs(dx) > Math.max(48, Math.abs(touch.clientY - start.y))) {
                event.preventDefault();
                move(dx < 0 ? 1 : -1);
              }
            }}
            onClick={() => zoom ? setScale(1) : ref.current?.close()}
          >
            <img className={zoom ? styles.enlarged : undefined} src={images[index]} decoding="async"
              style={zoom ? { width: scale * 100 + "vw", height: scale * 100 + "dvh" } : undefined}
              alt={t("Фото осмотра", "Foto der Durchsicht")} />
          </div>
          <button className={styles.close} onClick={() => ref.current?.close()}
            aria-label={t("Закрыть", "Schließen")}>
            <Icon name="close" size={26} />
          </button>
          <div className={styles.controls}>
            {zoom && <input type="range" min="1" max="5" step="0.01" value={scale}
              aria-label={t("Масштаб", "Vergrößerung")} onChange={event => setScale(Number(event.target.value))} />}
            {images.length > 1 && <>
              <button disabled={!index} onClick={() => move(-1)}
                aria-label={t("Предыдущее фото", "Vorheriges Foto")}><Icon name="back" /></button>
              <span aria-live="polite">{index + 1} / {images.length}</span>
              <button disabled={index === images.length - 1} onClick={() => move(1)}
                aria-label={t("Следующее фото", "Nächstes Foto")}><Icon name="next" /></button>
            </>}
            <button onClick={() => setScale(zoom ? 1 : 2.5)}
              aria-label={zoom ? t("Уменьшить", "Verkleinern") : t("Увеличить", "Vergrößern")}>
              {zoom ? "−" : <Icon name="plus" />}
            </button>
          </div>
        </dialog>
      )}
    </div>
  );
}

export function SavedPhotos({
  id,
  user,
  t,
}: {
  id: string;
  user?: string;
  t: Translate;
}) {
  const [images, setImages] = useState<string[] | undefined>(() => getCachedAlbum(user, id));
  useEffect(() => {
    let active = true;
    const cached = getCachedAlbum(user, id);
    if (cached !== undefined) setImages(cached);
    const load = () =>
      readAlbum(user, id)
        .then((album) => {
          if (active) setImages(album?.images ?? []);
        })
        .catch(() => {
          if (active) setImages([]);
        });
    if (cached === undefined) void load();
    const unsubscribe = subscribeAlbum(id, () => void load());
    return () => {
      active = false;
      unsubscribe();
    };
  }, [user, id]);
  return images?.length ? (
    <Strip images={images} t={t} />
  ) : (
    <p className={styles.message}>
      {images
        ? t("Фото пока недоступно", "Foto noch nicht verfügbar")
        : t("Загрузка фото…", "Foto wird geladen …")}
    </p>
  );
}

export function EntryPhotos({
  images,
  change,
  t,
  busy,
  working,
}: {
  images: string[];
  change: (images: string[]) => void;
  t: Translate;
  busy: boolean;
  working: (value: boolean) => void;
}) {
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream>();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const label = t("Сделать фото", "Foto aufnehmen");
  const failed = t(
    "Не удалось добавить фото. Выберите другое изображение.",
    "Foto konnte nicht hinzugefügt werden. Wähle ein anderes Bild.",
  );
  useEffect(() => {
    if (!stream) return;
    if (video.current) video.current.srcObject = stream;
    return () => stream.getTracks().forEach((track) => track.stop());
  }, [stream]);
  async function start() {
    setError("");
    if (
      matchMedia("(pointer: coarse)").matches &&
      "capture" in camera.current!
    ) {
      camera.current?.click();
      return;
    }
    working(true);
    try {
      setReady(false);
      setStream(
        await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1440 } },
          audio: false,
        }),
      );
    } catch {
      setError(
        t(
          "Камера недоступна. Разрешите доступ или выберите фото.",
          "Kamera nicht verfügbar. Erlaube den Zugriff oder wähle ein Bild aus.",
        ),
      );
    } finally {
      working(false);
    }
  }
  async function pick(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (!files.length) return;
    setError("");
    if (files.length + images.length > 3) {
      setError(
        t(
          "До трёх фото на запись.",
          "Pro Eintrag sind bis zu drei Fotos möglich.",
        ),
      );
      return;
    }
    working(true);
    try {
      const next = [...images];
      for (const file of files) {
        if (!file.type.startsWith("image/") || file.type === "image/svg+xml")
          throw new Error();
        const bitmap = await createImageBitmap(file);
        try {
          next.push(encode(bitmap));
        } finally {
          bitmap.close();
        }
      }
      change(next);
    } catch {
      setError(failed);
    } finally {
      working(false);
    }
  }
  return (
    <div className={styles.photos}>
      <Strip
        t={t}
        images={images}
        remove={
          busy
            ? undefined
            : (i) => {
                change(images.filter((_, index) => index !== i));
                setError("");
              }
        }
      />
      {images.length < 3 && (
        <div className={styles.actions}>
          <input
            hidden
            ref={camera}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => pick(e.currentTarget)}
          />
          <input
            hidden
            ref={library}
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => pick(e.currentTarget)}
          />
          <button
            aria-label={label}
            title={label}
            disabled={busy}
            onClick={start}
          >
            <Icon name="camera" size={21} />
          </button>
          <button
            title={t("Выбрать фото", "Foto wählen")}
            aria-label={t("Выбрать фото", "Foto wählen")}
            disabled={busy}
            onClick={() => library.current?.click()}
          >
            <Icon name="image" size={20} />
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className={styles.message}>
          {error}
        </p>
      )}
      {stream && (
        <Sheet title={label} t={t} close={() => setStream(undefined)}>
          <video
            className={styles.video}
            ref={video}
            muted
            autoPlay
            playsInline
            onCanPlay={() => setReady(true)}
          />
          <button
            className="primary honey"
            disabled={!ready}
            onClick={() => {
              try {
                change([...images, encode(video.current!)]);
              } catch {
                setError(failed);
              }
              setStream(undefined);
            }}
          >
            {label}
          </button>
        </Sheet>
      )}
    </div>
  );
}
