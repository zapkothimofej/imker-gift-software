import { test } from "node:test";
import assert from "node:assert/strict";
test("Russian UI and dictation preserve technical IDs and do not translate user input", async () => {
  globalThis.window = {
    localStorage: {
      getItem: (k) => (k === "imker-zucht:language" ? "ru" : null),
    },
  };
  try {
    const { countProposal, statusNames } =
      await import("../public/zucht/field.js");
    const { yearColor, COLORS, queenLabel } =
      await import("../public/zucht/pedigree.js");
    const { KINDS } = await import("../public/zucht/stations.js");
    assert.equal(yearColor(2027), "gelb");
    assert.equal(COLORS.gelb, "жёлтый");
    assert.equal(KINDS.beleg.name, "Случной пункт");
    assert.equal(statusNames.lost, "Потеряна");
    assert.deepEqual(countProposal("18 принято, 4 отклонено", true), {
      yes: 18,
      no: 4,
    });
    assert.deepEqual(countProposal("3 вышло, 1 погибла", false), {
      yes: 3,
      no: 1,
    });
    assert.deepEqual(countProposal("не 3 вышло", false), {});
    const value = queenLabel(
      { pedigree: { queens: { "1-1": { stamm: { name: "Mutter Anna" } } } } },
      "1-1",
    );
    assert.equal(value, "Mutter Anna");
  } finally {
    delete globalThis.window;
  }
});

test("Russische Zahlenformen für Serien, einschließlich 11 bis 14", async () => {
  const { noun } = await import("../public/zucht/language.js");
  assert.deepEqual(
    [0, 1, 2, 5, 11, 14, 21, 24].map((n) => noun(n, "серия", "серии", "серий")),
    ["серий", "серия", "серии", "серий", "серий", "серий", "серия", "серии"],
  );
});
