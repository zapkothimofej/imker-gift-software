import { ru } from "./language.js";
// Rückwärtsplanung Königinnenzucht: Ziel -> Eilage -> Kästchen -> Zellen -> Umlarven.
const check = (name, v, min, max = Infinity) => {
  if (!Number.isInteger(v) || v < min || v > max)
    throw new RangeError(
      `${name}${ru ? " требуется целое число " : " muss ganzzahlig "}${min}..${max} sein`,
    );
};
// Ganzzahliges Aufrunden von n / (pct/100), ohne Gleitkommafehler.
const up = (n, pct) => Math.floor((n * 100 + pct - 1) / pct);

export function planQuantity({
  goal,
  acceptance,
  hatch,
  laying,
  reserve,
  freeBoxes,
}) {
  check("goal", goal, 1, 999);
  check("acceptance", acceptance, 1, 100);
  check("hatch", hatch, 1, 100);
  check("laying", laying, 1, 100);
  check("reserve", reserve, 0, 999);
  check("freeBoxes", freeBoxes, 0);
  const eggs = goal + reserve;
  const boxes = up(eggs, laying);
  const cells = up(boxes, hatch);
  const grafts = up(cells, acceptance);
  return {
    eggs,
    boxes,
    cells,
    grafts,
    missingBoxes: Math.max(0, boxes - freeBoxes),
  };
}
