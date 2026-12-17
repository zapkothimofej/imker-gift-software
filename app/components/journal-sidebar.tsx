import { memo, useMemo, useLayoutEffect, useRef } from "react";
import type { HiveManager } from "../hooks/use-hive-manager";
import { siteOf } from "../lib/site-of";
import { Brand } from "./brand";
import { Icon } from "./app-icon";
import s from "./journal-sidebar.module.css";

export { useDesktop } from "../hooks/use-desktop";

function fly(bee: HTMLImageElement, from: DOMRect) {
  const to = bee.getBoundingClientRect();
  const dx = from.left - to.left;
  const dy = from.top - to.top;
  const arc = Math.min(32, 12 + Math.abs(dy) * 0.1);
  const frames = Array.from({ length: 25 }, (_, i) => {
    const t = i / 24;
    const wave = Math.sin(2 * Math.PI * t);
    const x = dx * (1 - t) - arc * Math.sin(t * Math.PI);
    const y = dy * (1 - t) - 6 * wave;
    return { transform: "translate(" + x + "px," + y + "px) rotate(" + Math.sign(dy) * 15 * wave + "deg)" };
  });
  bee.animate(frames, {
    delay: 145,
    duration: 400 + Math.min(240, Math.abs(dy) * 0.81),
    easing: "cubic-bezier(.36,0,.24,1)",
    fill: "backwards",
  });
}

export const JournalSidebar = memo(function JournalSidebar({
  manager,
  select,
  manage,
  managing,
  disabled,
}: {
  manager: HiveManager;
  select: (id: string) => void;
  manage: () => void;
  managing: boolean;
  disabled: boolean;
}) {
  const {
    visible,
    hive,
    displayName,
    locale: { t, language },
  } = manager;
  const bee = useRef<HTMLImageElement>(null);
  const origin = useRef<DOMRect | null>(null);
  const groups = useMemo(() => {
    const map = new Map<string, typeof visible>();
    for (const item of visible) {
      const site = siteOf(item)?.name ?? "";
      if (!map.has(site)) map.set(site, []);
      map.get(site)!.push(item);
    }
    return map;
  }, [visible]);
  useLayoutEffect(() => {
    const marker = bee.current;
    const from = origin.current;
    origin.current = null;
    if (!marker) return;
    const group = marker.closest("details");
    if (group) group.open = true;
    if (from?.width && !matchMedia("(prefers-reduced-motion: reduce)").matches) fly(marker, from);
    else marker.scrollIntoView({ block: "nearest" });
  }, [hive.id]);

  return (
    <aside className={s.sidebar}>
      <Brand language={language} />
      <div className={s.list}>
        {Array.from(groups, ([name, items]) => {
          const label = name || (groups.size === 1 ? t("Ульи", "Völker") : t("Без места", "Ohne Standort"));
          return (
            <details key={name}>
              <summary>
                {label}
                <Icon name="down" size={16} />
              </summary>
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  aria-current={item.id === hive.id ? "page" : undefined}
                  onClick={(event) => {
                    origin.current =
                      event.detail && item.id !== hive.id ? (bee.current?.getBoundingClientRect() ?? null) : null;
                    select(item.id);
                  }}
                >
                  <span>
                    {t("Улей", "Volk")} {displayName(item)}
                  </span>
                  {item.id === hive.id && <img ref={bee} src="/bee.svg" alt="" width="24" height="24" />}
                </button>
              ))}
            </details>
          );
        })}
      </div>
      <button className={s.manage} disabled={disabled} onClick={manage}>
        <Icon name={managing ? "book" : "hive"} size={19} />
        {managing ? t("Журнал", "Journal") : t("Управление ульями", "Völker verwalten")}
      </button>
    </aside>
  );
}, (prev, next) =>
  prev.managing === next.managing &&
  prev.disabled === next.disabled &&
  prev.select === next.select &&
  prev.manage === next.manage &&
  prev.manager.visible === next.manager.visible &&
  prev.manager.hive === next.manager.hive &&
  prev.manager.displayName === next.manager.displayName &&
  prev.manager.locale.language === next.manager.locale.language
);
