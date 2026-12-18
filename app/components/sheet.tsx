import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Icon } from "./app-icon";

import type { Translate } from "../hooks/use-language";

export function Sheet({
  t,
  title,
  close,
  back,
  children
}: {
  t: Translate;
  title: string;
  close: () => void;
  back?: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const backdrop = useRef(false);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    // Safari can scroll the entire page to reveal an input inside a fixed
    // dialog. Freeze the page at its current position while the sheet is up.
    const body = document.body;
    const locked = !document.querySelector("dialog[open]");
    const top = window.scrollY;
    if (locked) body.style.setProperty("--sheet-top", -top + "px");
    dialog.showModal();
    const input = window.matchMedia("(hover: hover) and (pointer: fine)").matches && dialog.querySelector("input");
    (input || dialog.querySelector("h2"))?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (locked) {
        body.style.removeProperty("--sheet-top");
        window.scrollTo({ top, behavior: "instant" });
      }
    };
  }, []);
  async function dismiss() {
    const dialog = ref.current;
    if (!dialog || dialog.inert) return;
    if (back) { back(); return; }
    dialog.inert = true;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const animation = dialog.animate(
      reduced
        ? [{ opacity: 1 }, { opacity: 0 }]
        : [{ transform: "translateY(0)" }, { transform: "translateY(100%)" }],
      { duration: reduced ? 120 : 200, easing: "cubic-bezier(.32,.72,0,1)", fill: "forwards" }
    );
    await animation.finished.catch(() => undefined);
    if (dialog.isConnected) close();
  }
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        void dismiss();
      }}
      onPointerDown={(e) => {
        backdrop.current = e.target === e.currentTarget;
      }}
      onMouseDown={(e) => {
        // Keep the keyboard in place until the form's click has been sent.
        // Otherwise iOS can move the button out from under the finger.
        if (e.currentTarget.querySelector("input:focus") && (e.target as Element).closest("button"))
          e.preventDefault();
      }}
      onClick={(e) => {
        if (backdrop.current && e.target === e.currentTarget) void dismiss();
      }}
    >
      <div className="sheet">
        <header>
          <h2 tabIndex={-1}>{title}</h2>
          <button aria-label={t("Закрыть", "Schließen")} onClick={dismiss}>
            <Icon name="close" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
