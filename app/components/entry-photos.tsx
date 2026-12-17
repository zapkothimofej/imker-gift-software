import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Translate } from "../hooks/use-language";
import { readAlbum } from "../lib/web-photos";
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
  const [large, show] = useState("");
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    if (!large) return;
    const dialog = ref.current!;
    const top = window.scrollY;
    document.body.style.setProperty("--sheet-top", -top + "px");
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.removeProperty("--sheet-top");
      window.scrollTo({ top, behavior: "instant" });
    };
  }, [large]);
  if (!images.length) return null;
  return (
    <div className={styles.strip}>
      {images.map((url, i) => (
        <div key={i}>
          <button
            className={styles.thumb}
            aria-label={t("Открыть фото", "Foto öffnen") + " " + (i + 1)}
            onClick={() => show(url)}
          >
            <img alt="" src={url} />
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
      {large && (
        <dialog
          ref={ref}
          className={styles.viewer}
          aria-label={t("Фото", "Foto")}
          onClose={() => show("")}
          onClick={() => ref.current?.close()}
        >
          <button aria-label={t("Закрыть", "Schließen")}>
            <Icon name="close" size={26} />
          </button>
          <img src={large} alt={t("Фото осмотра", "Foto der Durchsicht")} />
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
  const [images, setImages] = useState<string[]>();
  useEffect(() => {
    let active = true;
    const load = () =>
      readAlbum(user, id)
        .then((album) => {
          if (active) setImages(album?.images ?? []);
        })
        .catch(() => {
          if (active) setImages([]);
        });
    void load();
    const update = (e: Event) => {
      if ((e as CustomEvent).detail === id) void load();
    };
    window.addEventListener("imker-photo", update);
    return () => {
      active = false;
      window.removeEventListener("imker-photo", update);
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
