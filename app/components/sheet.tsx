import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "./app-icon";

import type { Translate } from "../hooks/use-language";

export function Sheet({
  t,
  title,
  close,
  children
}: {
  t: Translate;
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    const input = window.matchMedia("(pointer: fine)").matches && dialog.querySelector("input");
    (input || dialog.querySelector("h2"))?.focus({ preventScroll: true });
    return () => dialog.close();
  }, []);
  async function dismiss() {
    const dialog = ref.current;
    if (!dialog || dialog.inert) return;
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
      onClick={(e) => {
        if (e.target === e.currentTarget) void dismiss();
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
