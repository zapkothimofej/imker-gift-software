import { useEffect } from "react";

// iOS pans the visual viewport. Android may resize the whole page instead.
export function useKeyboardInset() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    let restingWidth = window.innerWidth;
    let restingHeight = window.innerHeight;
    let active: Element | null = null;
    let space = 0;
    let revealTimer = 0;
    let blurFrame = 0;

    const cancelReveal = () => {
      clearTimeout(revealTimer);
      revealTimer = 0;
    };
    const reset = () => {
      cancelReveal();
      if (!active) return;
      active = null;
      space = 0;
      root.removeAttribute("data-keyboard");
      for (const key of ["--visible-bottom", "--keyboard-space", "--visible-height"]) {
        root.style.removeProperty(key);
      }
    };
    const positionSheet = () => {
      // Safari's pan only affects fixed dialogs. Never relayout the recorder on scroll.
      if (!active?.closest("dialog")) return;
      // The visual viewport and innerHeight can shrink independently. Anchor
      // to the actual visible edge, including Safari's automatic pan.
      root.style.setProperty("--visible-bottom", viewport.offsetTop + viewport.height + "px");
      root.style.setProperty("--visible-height", viewport.height + "px");
    };
    const reveal = () => {
      revealTimer = 0;
      if (!active || active !== document.activeElement) return;
      const rect = active.getBoundingClientRect();
      const top = viewport.offsetTop + 12;
      const bottom = viewport.offsetTop + viewport.height - 12;
      if (rect.height > bottom - top) return;
      if (rect.bottom > bottom) window.scrollBy(0, rect.bottom - bottom);
      else if (rect.top < top) window.scrollBy(0, rect.top - top);
    };
    const update = () => {
      cancelAnimationFrame(blurFrame);
      const field = document.activeElement;
      const covered = Math.max(0, window.innerHeight - viewport.height);
      // A height from portrait cannot tell us whether the landscape keyboard
      // is open. The field can keep focus even after the keyboard closes.
      if (restingWidth !== window.innerWidth) {
        restingWidth = window.innerWidth;
        restingHeight = window.innerHeight;
      }
      if (!field?.matches("textarea, input") || viewport.scale !== 1) {
        // Focus can briefly leave the field while Android still has the IME open.
        if (viewport.scale === 1 && !active) restingHeight = window.innerHeight;
        reset();
        return;
      }
      restingHeight = Math.max(restingHeight, window.innerHeight);
      if (covered <= 100 && restingHeight - window.innerHeight <= 100) {
        reset();
        return;
      }
      const changed = active !== field;
      const mode = covered <= 100 ? "resize" : "overlay";
      if (root.dataset.keyboard !== mode) root.dataset.keyboard = mode;
      // Browser bars move during a swipe. Only reallocate space for a substantial
      // keyboard change (e.g. rotation), never for each frame of that swipe.
      if (!active || Math.abs(covered - space) > 80) {
        space = covered;
        root.style.setProperty("--keyboard-space", space + "px");
      }
      active = field;
      positionSheet();
      // Let the browser finish revealing the caret first. Once the keyboard is
      // open, resize events must not drag the user back to an offscreen field.
      if (changed || revealTimer) {
        cancelReveal();
        // With resizes-content Chrome already scrolls the caret into view.
        if (mode === "overlay" && field.matches(".entry-field textarea")) {
          revealTimer = window.setTimeout(reveal, 120);
        }
      }
    };
    let updateFrame = 0;
    let sheetFrame = 0;
    const scheduleUpdate = () => {
      if (updateFrame) return;
      updateFrame = requestAnimationFrame(() => {
        updateFrame = 0;
        update();
      });
    };
    const scheduleSheet = () => {
      if (sheetFrame) return;
      sheetFrame = requestAnimationFrame(() => {
        sheetFrame = 0;
        positionSheet();
      });
    };
    const blur = () => {
      cancelReveal();
      blurFrame = requestAnimationFrame(update);
    };
    window.addEventListener("resize", scheduleUpdate, { passive: true });
    viewport.addEventListener("resize", scheduleUpdate, { passive: true });
    viewport.addEventListener("scroll", scheduleSheet, { passive: true });
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", blur);
    document.addEventListener("touchmove", cancelReveal, { passive: true });
    document.addEventListener("wheel", cancelReveal, { passive: true });
    return () => {
      cancelAnimationFrame(blurFrame);
      cancelAnimationFrame(updateFrame);
      cancelAnimationFrame(sheetFrame);
      window.removeEventListener("resize", scheduleUpdate);
      viewport.removeEventListener("resize", scheduleUpdate);
      viewport.removeEventListener("scroll", scheduleSheet);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", blur);
      document.removeEventListener("touchmove", cancelReveal);
      document.removeEventListener("wheel", cancelReveal);
      reset();
    };
  }, []);
}
