import { useLayoutEffect, useRef } from "react";

// A short flight into the hive replaces the blocking full-screen intro. The
// fields are usable from the first paint, even if the image is still loading.
export function MedovaIntro() {
  const bee = useRef<HTMLImageElement>(null);
  useLayoutEffect(() => {
    if (!bee.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    try {
      if (sessionStorage.getItem("medova.intro.seen")) return;
      sessionStorage.setItem("medova.intro.seen", "1");
    } catch { return; }
    bee.current.classList.add("flying");
  }, []);

  return <img ref={bee} src="/bee.svg" className="intro-bee" width="38" height="38" alt="" />;
}
