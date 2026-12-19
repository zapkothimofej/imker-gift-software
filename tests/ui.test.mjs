import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import test from "node:test";
import { chromium, devices, webkit } from "@playwright/test";

const PORT = 3210;
const BASE_URL = new URL("/app", process.env.PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:${PORT}`).href;
const ARTIFACT_DIR = ".ui-test-artifacts";
const IPHONE_14_PRO = devices["iPhone 14 Pro"];
const IPHONE_14_PRO_LANDSCAPE = devices["iPhone 14 Pro landscape"];
const DESKTOP = { viewport: { width: 1440, height: 960 } };

async function waitForServer(url, child, logs = [], timeoutMs = 30_000) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    if (child && child.exitCode !== null) {
      throw new Error(`Server exited before becoming ready:\n${logs.join("")}`);
    }

    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }

  throw new Error(`Server did not become ready at ${url}:\n${logs.join("")}`);
}

async function withServer(run) {
  if (process.env.PLAYWRIGHT_BASE_URL) {
    await waitForServer(BASE_URL);
    return run();
  }

  const child = spawn("npm", ["run", "start", "--", "--hostname", "127.0.0.1", "--port", String(PORT)], {
    stdio: ["ignore", "pipe", "pipe"]
  });
  const logs = [];
  child.stdout.on("data", (chunk) => logs.push(chunk.toString()));
  child.stderr.on("data", (chunk) => logs.push(chunk.toString()));

  try {
    await waitForServer(BASE_URL, child, logs);
    return await run();
  } finally {
    child.kill("SIGTERM");
  }
}

// Existing two-field drafts must still support both microphones and save without data loss.
async function seedPlanDraft(page) {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("imker-drafts:local")) {
      sessionStorage.setItem("imker-drafts:local", JSON.stringify({ "hive-1": { done: "", next: "Plan" } }));
    }
  });
}

async function newPage(browser, profile = IPHONE_14_PRO, options = {}) {
  const { mockMediaRecorder = true, mockTranscription = true, transcript = "матка есть" } = options;
  const context = await browser.newContext({
    ...profile,
    permissions: browser.browserType() === webkit ? [] : ["microphone"],
    reducedMotion: "reduce"
  });

  await context.addInitScript(
    ({ mockMediaRecorder, mockTranscription, transcript }) => {
      if (!localStorage.getItem("imker-language")) localStorage.setItem("imker-language", "ru");
      if (!localStorage.getItem("imker-speech")) localStorage.setItem("imker-speech", "ru");
      const originalFetch = window.fetch.bind(window);

      window.fetch = (input, init) => {
        const url = typeof input === "string" ? input : input instanceof Request ? input.url : String(input);
        if (mockTranscription && url.includes("/api/transcribe")) {
          return Promise.resolve(
            new Response(JSON.stringify({ text: transcript }), {
              status: 200,
              headers: { "content-type": "application/json" }
            })
          );
        }

        return originalFetch(input, init);
      };

      if (!mockMediaRecorder) {
        Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: undefined });
        Object.defineProperty(window, "MediaRecorder", { configurable: true, value: undefined });
        return;
      }

      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: {
          getUserMedia: async () => ({
            getTracks: () => [{ stop() {} }]
          })
        }
      });

      class FakeMediaRecorder {
        constructor() {
          this.mimeType = "audio/webm";
        }

        start() {}

        stop() {
          const event = new Event("dataavailable");
          Object.defineProperty(event, "data", {
            value: new Blob(["voice"], { type: "audio/webm" })
          });
          this.ondataavailable?.(event);
          this.onstop?.();
        }
      }

      window.MediaRecorder = FakeMediaRecorder;
    },
    { mockMediaRecorder, mockTranscription, transcript }
  );

  const page = await context.newPage();
  const runtimeErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") runtimeErrors.push(message.text());
  });
  page.on("pageerror", (error) => runtimeErrors.push(error.message));

  return { context, page, runtimeErrors };
}

test("iPhone 14 Pro portrait gift flow is usable without layout or runtime regressions", async () => {
  await withServer(async () => {
    await mkdir(ARTIFACT_DIR, { recursive: true });
    const browser = await chromium.launch();
    const { context, page, runtimeErrors } = await newPage(browser, IPHONE_14_PRO);

    try {
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      await page.evaluate(() => localStorage.clear());
      await page.reload({ waitUntil: "networkidle" });

      await assert.equal(await page.locator("h1").textContent(), "Осмотр");
      await assert.equal(await page.getByRole("combobox", { name: "Выбранный улей" }).count(), 1);
      await assertNoHorizontalOverflow(page);
      await assertTouchTargets(page);
      await assert.equal(await page.getByRole("button", { name: "Сохранить запись" }).isDisabled(), true);
      await page.screenshot({ path: `${ARTIFACT_DIR}/iphone-14-pro-home.png`, fullPage: true });

      assert.equal(await page.locator(".recorder textarea").count(), 1);
      await page.getByLabel("Сделано").fill("Осмотрел рамки");
      await page.getByRole("button", { name: "Записать выполненную работу голосом" }).click();
      await page.getByRole("button", { name: "Завершить запись" }).click();
      await waitForValue(page.locator("#done"), /Осмотрел рамки матка есть/);
      await assert.equal(await page.getByRole("button", { name: "Сохранить запись" }).isEnabled(), true);
      await page.getByRole("button", { name: "Сохранить запись" }).scrollIntoViewIfNeeded();
      await assertInViewport(page.getByRole("button", { name: "Сохранить запись" }));
      await assertNotCoveredByBottomNav(page.getByRole("button", { name: "Сохранить запись" }));

      await page.getByRole("button", { name: "Сохранить запись" }).click();
      await page.locator("article").waitFor();
      assert.equal(await page.locator("article").count(), 1);
      await assert.equal(await page.getByText("Осмотрел рамки").isVisible(), true);

      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Журнал" }).click();
      await assert.equal(await page.locator("h1").textContent(), "Журнал");
      await assertPageAtTop(page);
      await assert.equal(await page.getByText("Осмотрел рамки").isVisible(), true);
      await assert.equal(await page.getByText("матка есть").isVisible(), true);
      await assert.equal(await page.locator("article time").isVisible(), true);
      await page.screenshot({ path: `${ARTIFACT_DIR}/iphone-14-pro-history.png`, fullPage: true });

      await page.getByRole("button", { name: "Пасека" }).click();
      await assert.equal(await page.locator("h1").textContent(), "Пасека");
      await assertPageAtTop(page);
      await assert.equal(await page.getByRole("combobox", { name: "Выбранный улей" }).count(), 0);
      await page.getByRole("button", { name: "Новый улей" }).click();
      await page.getByLabel("Название нового улья").fill("9");
      await page.getByRole("button", { name: "Добавить" }).click();

      const added = page.getByRole("button", { name: "Улей 9, Пока нет записей", exact: true });
      assert.equal(await added.getAttribute("aria-pressed"), "true");

      await page.getByRole("button", { name: "Новый улей" }).click();
      await page.getByLabel("Название нового улья").fill("9");
      await page.getByRole("button", { name: "Добавить" }).click();
      await assert.equal(await page.getByText("Улей с таким номером уже есть.").isVisible(), true);

      await page.getByRole("button", { name: "Закрыть" }).click();
      await added.click();
      await page.getByRole("heading", { name: "Улей 9", exact: true }).waitFor();
      await page.getByRole("button", { name: "Переименовать" }).click();
      await waitForValue(page.getByLabel("Переименовать выбранный улей"), /^9$/);
      await page.getByLabel("Переименовать выбранный улей").fill("Северный участок пасеки 9");
      await page.getByRole("button", { name: "Сохранить" }).click();
      const renamed = page.getByRole("button", { name: "Улей Северный участок пасеки 9, Пока нет записей", exact: true });
      assert.equal(await renamed.getAttribute("aria-pressed"), "true");
      await assertClampedHiveTiles(page);
      await assertNoHorizontalOverflow(page);

      await renamed.click();
      await page.getByRole("heading", { name: "Северный участок пасеки 9", exact: true }).waitFor();
      await page.getByRole("button", { name: "Удалить улей" }).click();
      await page.getByRole("dialog", { name: /Удалить улей Северный участок пасеки 9/ }).waitFor();
      await page.getByRole("button", { name: "Отмена" }).click();
      assert.ok(await renamed.isVisible());
      // The confirmation returns focus to the tile. The toolbar now precedes the grid.
      assert.ok(await renamed.evaluate(element => element === document.activeElement));
      await page.keyboard.press("Tab");
      assert.ok(await page.getByRole("button", { name: "Осмотр", exact: true }).evaluate(el => el === document.activeElement));

      await page.screenshot({ path: `${ARTIFACT_DIR}/iphone-14-pro-hives.png`, fullPage: true });
      assert.deepEqual(runtimeErrors, []);
    } finally {
      await context.close();
      await browser.close();
    }
  });
});

test("iPhone 14 Pro landscape keeps every primary view usable", async () => {
  await withServer(async () => {
    await mkdir(ARTIFACT_DIR, { recursive: true });
    const browser = await chromium.launch();
    const { context, page, runtimeErrors } = await newPage(browser, IPHONE_14_PRO_LANDSCAPE);

    try {
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      await page.evaluate(() => localStorage.clear());
      await page.reload({ waitUntil: "networkidle" });

      for (const label of ["Осмотр", "Журнал", "Пасека", "Настройки"]) {
        await page.getByRole("button", { name: label }).click();
        await assertNoHorizontalOverflow(page);
        await assertTouchTargets(page);
        await assertPageAtTop(page);
      }

      await page.screenshot({ path: `${ARTIFACT_DIR}/iphone-14-pro-landscape.png`, fullPage: true });
      assert.deepEqual(runtimeErrors, []);
    } finally {
      await context.close();
      await browser.close();
    }
  });
});

test("iPhone 14 Pro handles missing microphone support with manual entry", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    const { context, page, runtimeErrors } = await newPage(browser, IPHONE_14_PRO, {
      mockMediaRecorder: false
    });

    try {
      await seedPlanDraft(page);
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      await page.evaluate(() => localStorage.clear());
      await page.reload({ waitUntil: "networkidle" });

      await page.getByRole("button", { name: "Записать выполненную работу голосом" }).click();
      await assert.equal(
        await page
          .getByText("Запись голоса не поддерживается в этом браузере. Используйте текстовое поле.")
          .isVisible(),
        true
      );
      await page.locator(".entry-group:has(#done) > [role=alert]").waitFor();
      await page.getByRole("button", { name: "Записать план голосом" }).click();
      await page.locator(".entry-group:has(#next) > [role=alert]").waitFor();
      assert.equal(await page.locator(".entry-group:has(#done) > [role=alert]").count(), 0);
      await page.getByLabel("Сделано").fill("Проверил семью без диктовки");
      await page.getByRole("button", { name: "Сохранить запись" }).click();
      await page.locator("article").waitFor();
      assert.equal(await page.locator("article").count(), 1);
      await assert.equal(await page.getByText("Проверил семью без диктовки").isVisible(), true);
      assert.deepEqual(runtimeErrors, []);
    } finally {
      await context.close();
      await browser.close();
    }
  });
});

test("iPhone 14 Pro protects hive deletion edge cases", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    const { context, page, runtimeErrors } = await newPage(browser, IPHONE_14_PRO);

    try {
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      await page.evaluate(() => {
        localStorage.setItem(
          "imker-pwa-state-v1",
          JSON.stringify({
            hives: [{ id: "hive-1", name: "1" }],
            notes: []
          })
        );
      });
      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Пасека" }).click();

      page.on("dialog", (dialog) => {
        throw new Error(`Unexpected dialog for last hive deletion: ${dialog.message()}`);
      });
      const last = page.getByRole("button", { name: "Улей 1, Пока нет записей", exact: true });
      await last.click();
      await page.getByRole("button", { name: "Удалить улей" }).click();
      await assert.equal(await page.getByText("Нельзя удалить последний улей.").isVisible(), true);
      await page.getByRole("button", { name: "Закрыть" }).click();
      await page.getByRole("dialog").waitFor({ state: "detached" });
      assert.ok(await last.isVisible());
      assert.deepEqual(runtimeErrors, []);
    } finally {
      await context.close();
      await browser.close();
    }
  });
});

test("desktop layout keeps controls visible", async () => {
  await withServer(async () => {
    await mkdir(ARTIFACT_DIR, { recursive: true });
    const browser = await chromium.launch();
    const { context, page, runtimeErrors } = await newPage(browser, DESKTOP);

    try {
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      await assertNoHorizontalOverflow(page);
      await assertTouchTargets(page);
      await page.screenshot({ path: `${ARTIFACT_DIR}/desktop-home.png`, fullPage: true });
      const action = name => page.getByRole("button", {name, exact:true});
      await action("Новая запись").click();
      await page.fill("#done", "Heute gefüttert");
      await action("Назад").click();
      await action("Продолжить черновик").click();
      assert.equal(await page.inputValue("#done"), "Heute gefüttert");
      await page.locator("input[type=file][multiple]").setInputFiles("public/icon-512.png");
      await action("Открыть фото 1").waitFor();
      await assertNoHorizontalOverflow(page);
      await action("Сохранить запись").click();
      await page.locator("article img").waitFor();
      await page.locator("article").getByText("Heute gefüttert").waitFor();
      assert.deepEqual(runtimeErrors, []);
    } finally {
      await context.close();
      await browser.close();
    }
  });
});

async function assertNoHorizontalOverflow(page) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }));

  assert.ok(
    overflow.scrollWidth <= overflow.clientWidth + 1,
    `Horizontal overflow: scrollWidth=${overflow.scrollWidth}, clientWidth=${overflow.clientWidth}`
  );
}

async function waitForValue(locator, pattern, timeoutMs = 5000) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    if (pattern.test(await locator.inputValue())) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  assert.match(await locator.inputValue(), pattern);
}

async function assertTouchTargets(page) {
  const smallTargets = await page.locator("button, input:not([hidden]), select, textarea").evaluateAll((elements) =>
    elements
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          label:
            element.getAttribute("aria-label") ??
            element.textContent?.trim() ??
            element.getAttribute("placeholder") ??
            element.tagName,
          width: Math.round(rect.width),
          height: Math.round(rect.height)
        };
      })
      .filter((target) => target.width < 44 || target.height < 44)
  );

  assert.deepEqual(smallTargets, []);
}

async function assertInViewport(locator) {
  const box = await locator.boundingBox();
  assert.ok(box, "Expected element to have a bounding box");

  const viewport = locator.page().viewportSize();
  assert.ok(viewport, "Expected viewport size");
  assert.ok(
    box.y >= 0 && box.y + box.height <= viewport.height,
    `Element is outside viewport: ${JSON.stringify(box)}`
  );
}

async function assertNotCoveredByBottomNav(locator) {
  const [box, navBox] = await Promise.all([
    locator.boundingBox(),
    locator.page().locator(".bottom-nav").boundingBox()
  ]);
  assert.ok(box, "Expected element to have a bounding box");
  assert.ok(navBox, "Expected bottom navigation to have a bounding box");
  assert.ok(
    box.y + box.height <= navBox.y,
    `Element overlaps bottom nav: ${JSON.stringify({ box, navBox })}`
  );
}

async function assertPageAtTop(page) {
  await page.waitForFunction(() => window.scrollY === 0);
  assert.equal(await page.evaluate(() => window.scrollY), 0);
}

async function assertClampedHiveTiles(page) {
  const labels = await page.locator("[data-hive-id] button > span:first-child").evaluateAll(items => items.map(label => {
    const style = getComputedStyle(label);
    return {
      lines: Math.round(label.getBoundingClientRect().height / parseFloat(style.lineHeight)),
      clamp: style.webkitLineClamp,
      overflow: style.overflow,
      ellipsis: style.textOverflow
    };
  }));
  assert.ok(labels.length > 0);
  assert.ok(labels.every(label => label.lines <= 2 && label.clamp === "2" &&
    label.overflow === "hidden" && label.ellipsis === "ellipsis"), JSON.stringify(labels));
  assert.equal(labels.at(-1).lines, 2);
}

test("v1 journal edits preserve identity, other hives, drafts and the downloadable backup", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    const { page, runtimeErrors } = await newPage(browser);
    const original = {
      hives: [
        { id: "b", name: "Сад" },
        { id: "a", name: "1" }
      ],
      notes: ["a", "b", "b"].map((hiveId, i) => ({
        id: "n" + i,
        hiveId,
        done: "Рамки " + i,
        next: "Корм",
        createdAt: new Date(1700000000000 - i * 10000).toISOString()
      }))
    };
    const read = () => page.evaluate(() => localStorage.getItem("imker-pwa-state-v1"));
    const tap = (name) => page.getByRole("button", { name, exact: true }).click();
    try {
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      await page.evaluate(
        (data) => localStorage.setItem("imker-pwa-state-v1", JSON.stringify(data)),
        original
      );
      await page.reload({ waitUntil: "networkidle" });
      assert.equal(await read(), JSON.stringify(original));
      await page.getByLabel("Сделано").fill("Черновик");
      await tap("Журнал");
      const edit = page.getByRole("button", { name: "Изменить", exact: true }).last();
      await edit.click();
      assert.equal(await page.getByLabel("Сделано").inputValue(), "Рамки 2");
      assert.ok(await page.getByText("Сохранить изменения").isDisabled());
      await page.getByLabel("Сделано").fill("Отменить");
      await tap("Отмена");
      await tap("Продолжить редактирование");
      await tap("Отмена");
      await tap("Не сохранять");
      assert.equal(await read(), JSON.stringify(original));
      await edit.click();
      await page.getByLabel("Сделано").fill("Новая заметка");
      await page.getByLabel("Следующий осмотр").click();
      await tap("Записать план голосом");
      await page.getByRole("button", { name: /Завершить запись/ }).click();
      // A present-tense observation belongs in work even when dictated from the plan.
      await waitForValue(page.getByLabel("Сделано"), /Новая заметка матка есть/);
      assert.equal(await page.getByLabel("Следующий осмотр").inputValue(), "Корм");
      await page.screenshot({ path: ARTIFACT_DIR + "/edit.png" });
      await tap("Сохранить изменения");
      await page.getByText("Сохранено").waitFor();
      const expected = structuredClone(original);
      expected.notes[2].done = "Новая заметка матка есть";
      assert.deepEqual(JSON.parse(await read()), expected);
      await tap("Осмотр");
      assert.equal(await page.getByLabel("Сделано").inputValue(), "Черновик");
      await page.reload({ waitUntil: "networkidle" });
      await tap("Журнал");
      await page.getByText("Новая заметка").waitFor();
      await tap("Пасека");
      await tap("Настройки");
      await page.getByRole("button", { name: /Аккаунт/ }).click();
      const download = page.waitForEvent("download");
      await tap("Скачать резервную копию");
      const { readFile } = await import("node:fs/promises");
      assert.deepEqual(JSON.parse(await readFile(await (await download).path(), "utf8")), expected);
      assert.deepEqual(runtimeErrors, []);
    } finally {
      await browser.close();
    }
  });
});

test("unreadable, changed or full storage cannot silently overwrite the journal", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    const { page } = await newPage(browser);
    try {
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      const read = () => page.evaluate(() => localStorage.getItem("imker-pwa-state-v1"));
      for (const raw of ["{broken", '{"hives":[{"id":"a","name":"1"}]}']) {
        await page.evaluate((value) => localStorage.setItem("imker-pwa-state-v1", value), raw);
        await page.reload({ waitUntil: "networkidle" });
        await page.getByText(/Не удалось прочитать данные/).waitFor();
        assert.equal(await read(), raw);
        assert.equal(await page.locator("textarea").count(), 0);
      }
      await page.evaluate(() => localStorage.removeItem("imker-pwa-state-v1"));
      await page.reload({ waitUntil: "networkidle" });
      await page.getByLabel("Сделано").fill("Черновик");
      await page.evaluate(() => {
        Storage.prototype.setItem = () => {
          throw new Error("QuotaExceededError");
        };
      });
      await page.getByText("Сохранить запись").click();
      await page.getByText(/Не удалось сохранить/).waitFor();
      assert.equal(await read(), null);
      assert.equal(await page.getByLabel("Сделано").inputValue(), "Черновик");
      await page.reload({ waitUntil: "networkidle" });
      await page.evaluate(() => localStorage.setItem("imker-pwa-state-v1", "other tab"));
      await page.getByLabel("Сделано").fill("Черновик");
      await page.getByText("Сохранить запись").click();
      await page.getByText(/другом окне/).waitFor();
      assert.equal(await read(), "other tab");
    } finally {
      await browser.close();
    }
  });
});

test("small touch viewport keeps sorting, editing and long journals usable", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    const { page } = await newPage(browser, { ...IPHONE_14_PRO, viewport: { width: 320, height: 568 } });
    const tap = (name) => page.getByRole("button", { name, exact: true }).click();
    try {
      page.setDefaultTimeout(5000);
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      await page.evaluate(() => {
        const hives = [
          { id: "a", name: "Северный сад" },
          { id: "b", name: "2" }
        ];
        const notes = Array.from({ length: 205 }, (_, i) => ({
          id: String(i),
          hiveId: "a",
          done: "Заметка " + i,
          next: "",
          createdAt: new Date().toISOString()
        }));
        localStorage.setItem("imker-pwa-state-v1", JSON.stringify({ hives, notes }));
      });
      await page.reload({ waitUntil: "networkidle" });
      const save = page.getByRole("button", { name: "Сохранить запись" });
      await assertInViewport(save);
      await assertNotCoveredByBottomNav(save);
      await assertNoHorizontalOverflow(page);
      await tap("Журнал");
      assert.equal(await page.locator("article").count(), 30);
      await tap("Показать ещё");
      await page.locator("#edit-32").click();
      await tap("Отмена");
      await page.waitForFunction(() => document.activeElement?.id === "edit-32");
      await assertInViewport(page.locator("#edit-32"));
      await tap("Пасека");
      const selected = page.getByRole("button", { name: "Улей Северный сад, Сегодня", exact: true });
      assert.equal(await selected.getAttribute("aria-pressed"), "true");
      const tile = await selected.evaluate(button => {
        const name = button.querySelector("span").getBoundingClientRect();
        const tick = button.querySelector("svg").getBoundingClientRect();
        const count = button.querySelector("small");
        const line = count.getBoundingClientRect();
        return {
          text: count.textContent,
          clipped: count.scrollWidth > count.clientWidth || tick.bottom > line.top,
          offset: (tick.top + tick.bottom - name.top - name.bottom) / 2,
          clickable: button.contains(document.elementFromPoint(line.left + 5, line.top + line.height / 2)),
        };
      });
      assert.equal(tile.text, "Сегодня");
      assert.ok(Math.abs(tile.offset) <= 2 && !tile.clipped && tile.clickable, JSON.stringify(tile));
      await tap("Порядок");
      assert.equal(await page.getByRole("button", { name: "Новый улей" }).count(), 0);
      const handles = page.locator("[data-handle]");
      const box = await handles.first().boundingBox();
      assert.ok(box.width >= 44 && box.height >= 44);
      await handles.first().dragTo(handles.last());
      assert.equal(await page.locator("[data-hive-id]").first().getAttribute("data-hive-id"), "b");
      await tap("Готово");
      await tap("Новый улей");
      assert.notEqual(await page.evaluate(() => document.activeElement.tagName), "INPUT");
      await page.getByLabel("Название нового улья").focus();
      await page.evaluate(() => {
        Object.defineProperty(visualViewport, "height", { configurable: true, value: 300 });
        visualViewport.dispatchEvent(new Event("resize"));
      });
      const dialog = await page.locator("dialog").boundingBox();
      assert.ok(dialog.y + dialog.height <= 301);
      await assertNoHorizontalOverflow(page);
      await assertTouchTargets(page);
    } finally {
      await browser.close();
    }
  });
});

test("Scribe Live replaces partials, commits once and falls back on disconnect", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage(IPHONE_14_PRO);
      await page.addInitScript(() => {
        localStorage.setItem("imker-language", "ru");
        if (!localStorage.getItem("imker-speech")) localStorage.setItem("imker-speech", "ru");
      });
      page.setDefaultTimeout(8000);
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "mediaDevices", {
          value: {
            getUserMedia: async () => {
              const ctx = new AudioContext();
              const source = ctx.createOscillator();
              const output = ctx.createMediaStreamDestination();
              window.micGain = ctx.createGain();
              source.connect(window.micGain).connect(output);
              source.start();
              return output.stream;
            }
          }
        });
      });
      let batch = 0;
      let connections = 0;
      let sendPartial;
      await page.route("**/api/scribe-token", (route) => route.fulfill({ json: { token: "test" } }));
      await page.route("**/api/transcribe", (route) => {
        batch++;
        assert.match(route.request().postDataBuffer().toString(), new RegExp('name="language"\\s+' + (batch === 1 ? "ru" : "de")));
        return route.fulfill({ json: { text: batch === 1 ? "Запасной текст" : "Запасной текст. Morgen Futter prüfen." } });
      });
      await page.routeWebSocket("wss://api.elevenlabs.io/**", (socket) => {
        const url = new URL(socket.url());
        assert.equal(url.searchParams.get("model_id"), "scribe_v3_live");
        const german = connections === 2;
        assert.equal(url.searchParams.get("language_code"), german ? "de" : "ru");
        assert.equal(url.searchParams.get("token"), "test");
        const fallback = ++connections >= 2;
        socket.send(JSON.stringify({ message_type: "session_started" }));
        sendPartial = (text) => socket.send(JSON.stringify({ message_type: "partial_transcript", text }));
        let frames = 0;
        socket.onMessage((raw) => {
          const message = JSON.parse(raw);
          assert.equal(message.message_type, "input_audio_chunk");
          assert.ok(message.audio_base_64.length > 0);
          const hint = german ? "Durchsicht am Bienenstand." : "Осмотр улья на пасеке.";
          assert.equal(message.previous_text, frames === 0 ? hint : undefined);
          if (message.commit) {
            socket.send(JSON.stringify({ message_type: "committed_transcript", text: "Проверил рамки. Завтра дать сироп." }));
          } else if (++frames < 3) {
            socket.send(
              JSON.stringify({
                message_type: "partial_transcript",
                text: frames === 1 ? "Проверка" : "Проверил рамки"
              })
            );
          } else if (fallback) socket.close();
        });
      });
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      const field = page.locator("#done");
      await field.fill("Завтра");
      const dictate = page.getByRole("button", { name: "Записать выполненную работу голосом" });
      const stop = page.getByRole("button", { name: /Завершить запись/ });
      await dictate.click();
      await waitForValue(field, /^Завтра Проверил рамки$/);
      sendPartial("Проверю рамки на следующей неделе");
      await page.waitForTimeout(150);
      assert.equal(await field.inputValue(), "Завтра Проверил рамки");
      sendPartial("Проверил рамки печатного расплода пе-");
      sendPartial("Проверил рамки печатного расплода сегодня");
      await waitForValue(field, /^Завтра Проверил рамки печатного расплода$/);
      sendPartial("Проверил");
      sendPartial("");
      await page.waitForTimeout(700);
      assert.equal(await field.inputValue(), "Завтра Проверил рамки печатного расплода");
      assert.equal(await page.locator(".recorder textarea").count(), 1);
      assert.ok(await page.getByText("Сохранить запись").isDisabled());
      await stop.click();
      await waitForValue(field, /^Завтра Проверил рамки\.$/);
      await waitForValue(page.locator("#next"), /^Завтра \(\d{2}\.\d{2}\.\d{4}\) дать сироп\.$/);
      assert.equal(batch, 0);
      await dictate.click();
      await page.getByText("Текст появится после остановки").waitFor();
      await page.waitForFunction(() => document.querySelector(".voice-wave > :nth-child(5)")?.getBoundingClientRect().height > 25);
      const center = await page.locator(".voice-wave > span").nth(4).boundingBox();
      const status = await page.locator(".live-status").boundingBox();
      assert.ok(center.x + center.width < status.x);
      assert.ok(Math.abs(center.y + center.height / 2 - status.y - status.height / 2) <= 1);
      await page.evaluate(() => { window.micGain.gain.value = 0; });
      await page.waitForFunction(() => [...document.querySelectorAll(".voice-wave > span")].every(bar => bar.getBoundingClientRect().height < 5));
      await stop.click();
      await waitForValue(field, /^Завтра Проверил рамки\. Запасной текст$/);
      assert.equal(batch, 1);
      assert.equal(await field.isEditable(), true);
      await page.getByRole("button", { name: "Пасека" }).click();
      await page.getByRole("button", { name: "Настройки" }).click();
      await page.getByLabel("Язык диктовки").selectOption("de");
      await page.getByRole("button", { name: "Назад", exact: true }).click();
      await page.getByRole("button", { name: "Осмотр", exact: true }).click();
      await page.getByRole("button", { name: "Записать выполненную работу голосом" }).click();
      await page.getByText("Текст появится после остановки").waitFor();
      await stop.click();
      await waitForValue(field, /Запасной текст Запасной текст\.$/);
      await waitForValue(page.locator("#next"), /^Завтра \(\d{2}\.\d{2}\.\d{4}\) дать сироп\. Morgen \(\d{2}\.\d{2}\.\d{4}\) Futter prüfen\.$/);
      assert.equal(batch, 2);
      await assertNoHorizontalOverflow(page);
      await page.screenshot({path: ARTIFACT_DIR + "/dictation-split.png"});
      await assertNotCoveredByBottomNav(page.locator(".recorder > .primary"));
      await page.getByText("Сохранить запись", { exact: true }).click();
      await page.locator("article").filter({ hasText: "Проверил рамки." }).filter({ hasText: /Завтра \([\d.]+\) дать сироп\. Morgen \([\d.]+\) Futter prüfen\./ }).waitFor();
    } finally {
      await browser.close();
    }
  });
});

test("German UI keeps Russian dictation and translations separate from the original", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    const { page } = await newPage(browser, IPHONE_14_PRO);
    try {
      await mkdir(ARTIFACT_DIR, { recursive: true });
      const sent = [];
      await page.route("**/api/translate", (route) => {
        sent.push(route.request().postDataJSON());
        return sent.length === 1
          ? route.fulfill({ status: 502 })
          : route.fulfill({ json: { translation: route.request().postDataJSON().text === "Проверить корм" ? "Futter prüfen" : "Königin vorhanden" } });
      });
      const click = (name) => page.getByRole("button", { name, exact: true }).click();
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      await click("Пасека");
      await click("Настройки");
      await page.getByLabel("Язык / Sprache").selectOption("de");
      assert.equal(await page.getByLabel("Diktiersprache").inputValue(), "ru");
      await assertNoHorizontalOverflow(page);
      await page.getByLabel("Diktiersprache").scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.screenshot({ path: ARTIFACT_DIR + "/languages-de.png" });
      await page.reload({ waitUntil: "networkidle" });
      assert.equal(await page.locator("html").getAttribute("lang"), "de");
      await click("Arbeit per Sprache erfassen");
      await page.getByRole("button", { name: "Aufnahme beenden" }).click();
      const field = page.getByLabel("Erledigt");
      await waitForValue(field, /матка есть/);
      const heading = await page.locator("h1").boundingBox();
      await click("Auf Deutsch übersetzen");
      assert.equal(sent.length, 0);
      await click("Übersetzen");
      await page.getByRole("alert").filter({ hasText: "Übersetzung nicht verfügbar" }).waitFor();
      assert.equal(await field.inputValue(), "матка есть");
      await click("Auf Deutsch übersetzen");
      await click("Übersetzen");
      await page.getByText("Königin vorhanden").waitFor();
      assert.deepEqual(await page.locator("h1").boundingBox(), heading);
      await assertNotCoveredByBottomNav(page.getByText("Eintrag speichern"));
      await page.screenshot({ path: ARTIFACT_DIR + "/translation-de.png" });
      await field.fill("матка есть!");
      assert.equal(await page.getByText("Königin vorhanden").count(), 0);
      await click("Eintrag speichern");
      const read = () => page.evaluate(() => localStorage.getItem("imker-pwa-state-v1"));
      const original = await read();
      assert.equal(JSON.parse(original).notes[0].done, "матка есть!");
      await click("Auf Deutsch übersetzen");
      await click("Übersetzen");
      await page.getByText("Königin vorhanden").waitFor();
      await click("Übersetzung ausblenden");
      assert.deepEqual(sent, [{ text: "матка есть" }, { text: "матка есть" }, { text: "матка есть!" }]);
      assert.equal(await read(), original);
      await click("Bearbeiten");
      await page.fill("#next", "Проверить корм");
      await click("Änderungen speichern");
      const card = page.locator("article");
      assert.equal(await card.locator(".translation > button").count(), 1);
      const edited = await read();
      await click("Auf Deutsch übersetzen");
      assert.equal(sent.length, 3);
      await click("Übersetzen");
      await card.getByText("Futter prüfen").waitFor();
      assert.deepEqual(await card.locator("p + p[lang=de]").allInnerTexts(), ["Königin vorhanden", "Futter prüfen"]);
      assert.deepEqual(sent.slice(3).map(item => item.text).sort(), ["матка есть!", "Проверить корм"].sort());
      await click("Übersetzung ausblenden");
      assert.equal(await card.locator("p[lang=de]").count(), 0);
      await click("Auf Deutsch übersetzen");
      assert.equal(await card.locator("p[lang=de]").count(), 2);
      assert.equal(sent.length, 5);
      assert.equal(await read(), edited);
      await click("Völker");
      await click("Einstellungen");
      await page.getByLabel("Diktiersprache").selectOption("de");
      await page.getByLabel("Sprache / Язык").selectOption("ru");
      await page.reload({ waitUntil: "networkidle" });
      await click("Пасека");
      await click("Настройки");
      assert.equal(await page.getByLabel("Язык диктовки").inputValue(), "de");
    } finally {
      await browser.close();
    }
  });
});

test("landing opens the account and the journal remembers explicit language choices", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage(IPHONE_14_PRO);
      await page.goto(new URL("/", BASE_URL).href);
      assert.match(await page.title(), /^Imker Logbuch/);
      const links = page.getByRole("link", { name: "App öffnen" });
      assert.deepEqual(await links.evaluateAll(items => items.map(a => a.pathname)), ["/app/cloud", "/app/cloud"]);
      await page.goto(BASE_URL);
      await page.getByRole("button", { name: "Völker" }).click();
      await page.getByRole("button", { name: "Einstellungen" }).click();
      assert.equal(await page.getByLabel("Diktiersprache").inputValue(), "de");
      await page.getByLabel("Sprache / Язык").selectOption("ru");
      await page.reload();
      await page.getByRole("button", { name: "Пасека" }).click();
      await page.getByRole("button", { name: "Настройки" }).click();
      assert.equal(await page.title(), "Дневник пчеловода");
      assert.equal(await page.locator('meta[name="apple-mobile-web-app-title"]').getAttribute("content"), "Дневник пчеловода");
      assert.equal(await page.locator('link[rel="manifest"]').getAttribute("href"), "/manifest.ru.webmanifest");
      await page.getByLabel("Язык / Sprache").selectOption("de");
      await page.reload();
      await page.getByRole("button", { name: "Völker" }).click();
      await page.getByRole("button", { name: "Einstellungen" }).click();
      assert.equal(await page.title(), "Imker Logbuch");
    } finally {
      await browser.close();
    }
  });
});

test("backup import preserves divergent notes, repeated imports and previous state", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: {width: 390, height: 844} });
      const state = { hives: [{ id: "hive-1", name: "1" }], notes: [{
        id: "shared", hiveId: "hive-1", done: "Original", next: "", createdAt: "2026-01-02T00:00:00Z"
      }] };
      await page.goto(BASE_URL);
      await page.evaluate(data => {
        localStorage.setItem("imker-pwa-state-v1", JSON.stringify(data));
      }, state);
      await page.reload();
      await page.getByRole("button", { name: "Völker" }).click();
      await page.getByRole("button", { name: "Einstellungen" }).click();
      await page.getByRole("button", { name: /Daten und Sicherungen/ }).click();
      const imported = structuredClone(state);
      imported.notes[0].done = "Alternative";
      for (let i=0; i<2; i++) {
        await page.locator('input[type=file]').setInputFiles({
          name: "backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(imported))
        });
        await page.getByRole("button", { name: "Übernehmen" }).click();
        const read = await page.evaluate(() => ["",":previous"].map(s => JSON.parse(localStorage.getItem("imker-pwa-state-v1"+s))));
        assert.deepEqual(read[0].notes.map(n => n.done), ["Original","Alternative"]);
        if (!i) assert.deepEqual(read[1],state);
      }
    } finally { await browser.close(); }
  });
});

test("old web link hands off a copy and remembers the first account", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ serviceWorkers: "block" });
      const old = "https://imker-gift-software.vercel.app";
      const cloud = "https://imker.thimofej.de";
      // Keep both origins isolated in the browser, serve everything locally.
      await context.route("**/*", async route => {
        const url = new URL(route.request().url());
        if (url.origin === cloud) return route.fulfill({ contentType: "text/html", body: "<title>Account</title>" });
        if (url.origin !== old) return route.abort();
        const response = await route.fetch({ url: new URL(url.pathname + url.search, BASE_URL).href });
        await route.fulfill({ response });
      });
      const page = await context.newPage();
      await page.goto(old, { waitUntil: "networkidle" });
      const original = JSON.stringify({ hives: [{ id: "1", name: "Sommer" }], notes: [] });
      await page.evaluate(raw => localStorage.setItem("imker-pwa-state-v1", raw), original);
      for (const [userId, trusted] of [["first",true], ["second",false], ["first",true]]) {
        const opened = page.waitForEvent("popup", { timeout: 5000 });
        await page.getByRole("link", { name: "App öffnen" }).first().click();
        const account = await opened;
        await account.waitForLoadState();
        assert.equal(account.url(), cloud + "/app/cloud?legacy=1");
        const reply = await account.evaluate(({old,userId}) => new Promise((resolve,reject) => {
          const timer = setTimeout(() => reject(Error("Missing handoff")), 3000);
          window.addEventListener("message", event => {
            if (event.origin === old && event.source === opener) {
              clearTimeout(timer);
              resolve(event.data);
            }
          });
          opener.postMessage({ type: "medova-request", userId }, old);
        }), {old,userId});
        assert.deepEqual(reply, { type: "medova-guest", data: JSON.parse(original), trusted, userId });
        await account.close();
        assert.equal(await page.evaluate(() => localStorage.getItem("imker-pwa-state-v1")), original);
      }
    } finally { await browser.close(); }
  });
});

test("trash keeps the entry across reloads, supports cancellation and restores it", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({viewport:{width:360,height:720}});
      page.setDefaultTimeout(5000);
      await page.goto(BASE_URL);
      const click = name => page.getByRole("button",{name}).click();
      await page.getByLabel("Erledigt").fill("Testdurchsicht");
      await click("Eintrag speichern");
      await click("Löschen");
      assert.equal(await page.locator("dialog strong").innerText(), await page.locator("article time").innerText());
      await click("Abbrechen");
      await page.getByText("Testdurchsicht").waitFor();
      await click("Löschen");
      await click("In den Papierkorb");
      await page.getByText("Alle Einträge im Papierkorb").waitFor();
      assert.equal(await page.getByText("Noch keine Einträge").count(), 0);
      await page.reload();
      await click("Journal");
      await click("Papierkorb (1)");
      assert.equal(await page.locator("h1").innerText(), "Papierkorb");
      assert.equal(await page.locator("article header button").count(), 0);
      assert.equal(await page.getByRole("searchbox").count(), 0);
      await click("Zurück zu den Einträgen");
      assert.equal(await page.locator("h1").innerText(), "Journal");
      await click("Papierkorb (1)");
      await page.getByText("Testdurchsicht").waitFor();
      await click("Wiederherstellen");
      await click("Bearbeiten");
      await page.getByLabel("Erledigt").fill("Korrigiert");
      await click("Änderungen speichern");
      await page.getByText("Korrigiert").waitFor();
      await page.locator("summary").click();
      await click("Diese Version wiederherstellen");
      assert.equal(await page.locator("article > p").first().innerText(),"Testdurchsicht");
      await assertNoHorizontalOverflow(page);
    } finally { await browser.close(); }
  });
});

test("inspection keeps the last visit per hive, fits landscape and reacts to a software keyboard", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const { page } = await newPage(browser, IPHONE_14_PRO);
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      const plan = "Futtervorrat " + "kontrollieren ".repeat(20).trim();
      await page.locator("#done").fill(plan);
      await page.locator(".recorder .primary").click();
      await page.locator("article").waitFor();
      await page.locator(".bottom-nav button").first().click();
      assert.equal(await page.locator(".last-plan span").textContent(), plan);
      await page.locator(".last-plan summary").click();
      await assertNoHorizontalOverflow(page);
      await page.locator(".picker select").selectOption("hive-2");
      assert.equal(await page.locator(".last-plan").count(), 0);
      await page.locator(".picker select").selectOption("hive-1");
      assert.equal(await page.locator(".last-plan[open]").count(), 0);
      const field = page.locator("#done");
      await field.focus();
      await page.evaluate(() => {
        Object.defineProperty(visualViewport, "height", { configurable: true, value: 330 });
        visualViewport.dispatchEvent(new Event("resize"));
      });
      await page.waitForFunction(() => document.querySelector("#done").getBoundingClientRect().bottom <= 330);
      assert.equal(await page.locator(".bottom-nav").isVisible(), false);
      await page.evaluate(() => {
        delete visualViewport.height;
        document.activeElement.blur();
        window.scrollTo(0, 0);
      });
      for (const [width, height] of [[320,568],[375,667],[390,844],[844,390],[980,900]]) {
        await page.setViewportSize({ width, height });
        await assertNoHorizontalOverflow(page);
        await assertNotCoveredByBottomNav(page.locator(".recorder .primary"));
        assert.equal(await page.locator(".recorder textarea").count(), 1);
      }
    } finally {
      await browser.close();
    }
  });
});

for (const engine of [chromium, webkit]) {
  test(engine.name() + " system colors change without losing the inspection draft", async () => {
    await withServer(async () => {
      const browser = await engine.launch();
      try {
        const { page } = await newPage(browser);
        await page.goto(BASE_URL, { waitUntil: "networkidle" });
        assert.match(await page.locator('meta[name="viewport"]').getAttribute("content"),
          /interactive-widget=resizes-content/);
        const field = page.locator("#done");
        await field.fill("Kontrolle");
        for (const colorScheme of ["dark", "light"]) {
          await page.emulateMedia({ colorScheme });
          const dark = colorScheme === "dark";
          const ink = dark ? "rgb(255, 243, 222)" : "rgb(57, 38, 22)";
          const card = dark ? "rgb(48, 42, 35)" : "rgb(255, 254, 250)";
          assert.equal(await field.evaluate(el => getComputedStyle(el).color), ink);
          assert.equal(await field.evaluate(el => getComputedStyle(el.closest(".entry-field")).backgroundColor), card);
          await page.waitForFunction(() =>
            getComputedStyle(document.querySelector(".recorder .primary")).color === "rgb(57, 38, 22)",
            undefined, {timeout: 1500});
          assert.equal(await field.inputValue(), "Kontrolle");
        }
      } finally {
        await browser.close();
      }
    });
  });

  test(engine.name() + " touch controls record into the tapped field and keep sheets in view", async () => {
    await withServer(async () => {
      const browser = await engine.launch();
      try {
        // A neutral phrase stays in the tapped field, even when the plan is open.
        const { page } = await newPage(browser, IPHONE_14_PRO, { transcript: "пчёлы" });
        page.setDefaultTimeout(4500);
        await seedPlanDraft(page);
        await page.goto(BASE_URL, { waitUntil: "networkidle" });
        await assertTouchTargets(page);
        if (engine === chromium) {
          // Simulate Android resizing the layout viewport, including a direct field switch.
          await page.locator("#done").tap();
          await page.setViewportSize({ width: 393, height: 430 });
          await page.waitForSelector("html[data-keyboard]");
          assert.equal(await page.locator(".journal-shell").evaluate(el => getComputedStyle(el).paddingBottom), "22px");
          await page.locator("#next").tap();
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          assert.equal(await page.locator(".bottom-nav").isVisible(), false);
          await page.setViewportSize(IPHONE_14_PRO.viewport);
          await page.locator("#next").blur();
          await page.locator(".bottom-nav").waitFor();
        }

        for (const index of [1, 0]) {
          await page.locator(index ? "#next + .field-footer > .field-mic" : "#done ~ .field-footer > .field-mic").tap();
          await page.locator(".recording").waitFor();
          assert.equal(await page.evaluate(() => document.activeElement.tagName === "TEXTAREA"), false);
          await page.locator(index ? "#next + .field-footer > .field-mic" : "#done ~ .field-footer > .field-mic").tap();
          await waitForValue(page.locator("textarea").nth(index), index === 1 ? /^Plan пчёлы$/ : /^пчёлы$/);
          if (index === 1) assert.equal(await page.locator("#done").inputValue(), "");
        }
        await page.locator(".recorder .primary").tap();
        await page.locator("article").waitFor();
        assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY), "none");
        await page.getByRole("button", { name: "Пасека", exact: true }).tap();
        await page.getByRole("button", { name: "Новый улей" }).tap();
        await page.locator("dialog").waitFor();
        assert.notEqual(await page.evaluate(() => document.activeElement.tagName), "INPUT");
        await page.locator("dialog input").tap();
        await page.evaluate(() => {
          Object.defineProperties(visualViewport, {
            height: { configurable: true, value: 315 },
            offsetTop: { configurable: true, value: 0 }
          });
          visualViewport.dispatchEvent(new Event("resize"));
          Object.defineProperty(visualViewport, "offsetTop", { configurable: true, value: 55 });
          visualViewport.dispatchEvent(new Event("scroll"));
        });
        const sheet = await page.locator("dialog").boundingBox();
        assert.ok(sheet.y >= 54 && Math.abs(sheet.y + sheet.height - 370) <= 1, JSON.stringify(sheet));
        await page.locator("dialog header button").tap();
        await page.locator("dialog").waitFor({ state: "detached" });
        await page.waitForFunction(() => !document.documentElement.hasAttribute("data-keyboard"));
      } finally {
        await browser.close();
      }
    });
  });
}

for (const engine of [chromium, webkit]) {
  test(engine.name() + " keyboard resize during manual scrolling does not pull the page back to the field", async () => {
    await withServer(async () => {
      const browser = await engine.launch();
      try {
        const { page } = await newPage(browser);
        await seedPlanDraft(page);
        await page.goto(BASE_URL, { waitUntil: "networkidle" });
        await page.locator("#done").fill("Kontrolle\n".repeat(35));
        const result = await page.evaluate(async () => {
          const waitFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
          const resize = height => {
            Object.defineProperty(visualViewport, "height", { configurable: true, value: height });
            visualViewport.dispatchEvent(new Event("resize"));
          };
          const geometry = () => ["#done", "#next", "#done + .field-footer .field-mic", "#next + .field-footer .field-mic", ".recorder .primary"].map(selector => {
            const rect = document.querySelector(selector).getBoundingClientRect();
            return [rect.x, rect.y + scrollY, rect.width, rect.height].map(Math.round);
          });
          const before = geometry();
          resize(330);
          await waitFrame();
          // A swipe during keyboard opening also cancels the pending reveal.
          document.dispatchEvent(new Event("touchmove"));
          window.scrollTo(0, 205);
          const initial = scrollY;
          if (initial < 190) throw new Error("Expected scrollable inspection");
          await new Promise(resolve => setTimeout(resolve, 250));
          const positions = [[scrollY - initial, 0]];
          for (const [field, y] of [["done", 205], ["next", 0]]) {
            document.getElementById(field).focus();
            await new Promise(resolve => setTimeout(resolve, 250));
            window.scrollTo(0, y);
            await waitFrame();
            const start = scrollY;
            const height = document.documentElement.scrollHeight;
            for (const h of [331, 337, 324, 330]) {
              resize(h);
              visualViewport.dispatchEvent(new Event("scroll"));
              await waitFrame();
              positions.push([scrollY - start, document.documentElement.scrollHeight - height]);
            }
            await new Promise(resolve => setTimeout(resolve, 250));
            positions.push([scrollY - start, document.documentElement.scrollHeight - height]);
          }
          return { positions, before, after: geometry() };
        });
        assert.deepEqual(result.after, result.before);
        assert.ok(result.positions.every(([dy, dh]) => Math.abs(dy) <= 1 && Math.abs(dh) <= 1), JSON.stringify(result.positions));
      } finally {
        await browser.close();
      }
    });
  });
}

test("the microphone stays put and the plan leaves room for recording and saving", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const { page } = await newPage(browser);
      page.setDefaultTimeout(6000);
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      await page.fill("#done", "Проверить кормовой запас и осмотреть крайние рамки.");
      await page.locator(".recorder > .primary").click();
      await page.waitForSelector("article");
      await page.locator(".bottom-nav button").first().click();
      await page.waitForSelector(".last-plan");
      await page.evaluate(async () => {
        await document.fonts.ready;
        const getStream = navigator.mediaDevices.getUserMedia;
        navigator.mediaDevices.getUserMedia = () => new Promise(resolve => {
          window.allowMic = () => resolve(getStream());
        });
        window.AudioContext = undefined;
      });
      const controls = async () => {
        const points = [];
        for (const [width, height] of [[320,568], [640,360], [390,844], [980,900]]) {
          await page.setViewportSize({ width, height });
          const layout = await page.evaluate(async () => {
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            const box = selector => document.querySelector(selector)?.getBoundingClientRect();
            const mics = [...document.querySelectorAll(".field-mic, .cancel-recording")].map(el => el.getBoundingClientRect());
            const save = box(".recorder > .primary");
            const status = box(".live-status");
            const nav = box(".bottom-nav");
            return {
              centers: mics.map(mic => [mic.x + mic.width / 2, mic.y + mic.height / 2]),
              sizes: mics.map(mic => [mic.width, mic.height]),
              gap: nav.top - save.bottom,
              overlap: mics.some(mic => mic.bottom > save.top) ||
                (status && (status.right > mics[0].left || status.bottom > mics[0].bottom || status.top < mics[0].top)),
              pageHeight: document.documentElement.scrollHeight
            };
          });
          assert.deepEqual(layout.sizes, [[56, 56]]);
          assert.ok(layout.gap >= 4 && !layout.overlap,
            JSON.stringify({ width, height, ...layout }));
          if (width === 390) assert.equal(layout.pageHeight, height);
          points.push(layout.centers);
        }
        return points;
      };
      const idle = await controls();
      await page.getByRole("button", { name: "Записать выполненную работу голосом" }).click();
      await page.waitForSelector("#done + .field-footer .cancel-recording");
      assert.equal(await page.locator(".recorder textarea").count(), 1);
      assert.ok(await page.locator(".picker select").isDisabled());
      assert.equal(await page.locator(".bottom-nav button:enabled").count(), 0);
      assert.deepEqual(await controls(), idle);
      await page.evaluate(() => window.allowMic());
      await page.waitForSelector("#done + .field-footer .recording");
      assert.equal(await page.getByRole("button", { name: "Завершить запись" }).count(), 1);
      assert.deepEqual(await controls(), idle);
      await page.locator(".recording").click();
      await waitForValue(page.locator("#done"), /^матка есть$/);
    } finally { await browser.close(); }
  });
});

test("the landing example works without microphone access in both languages and keeps account links", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: {width: 320, height: 568}, reducedMotion:"reduce" });
      page.setDefaultTimeout(6000);
      const positions = () => page.evaluate(async () => {
        await document.fonts.ready;
        return ["#beispiel button", "#fragen"].map(selector =>
          Math.round(document.querySelector(selector).getBoundingClientRect().top + scrollY)
        );
      });
      const unwanted = [];
      page.on("request", r => {
        if (r.url().includes("/api/") || r.url().includes("clerk.")) unwanted.push(new URL(r.url()).pathname);
      });
      await page.goto(new URL("/", BASE_URL).href);
      assert.match(await page.locator("h1").innerText(),/Volk 3/);
      await page.getByRole("link",{name:"Beispiel ansehen"}).click();
      const german = await positions();
      await page.getByRole("button",{name:"Beispieldiktat starten"}).click();
      await page.locator("#beispiel em").first().waitFor();
      assert.equal(await page.locator("#beispiel em").first().evaluate(el=>getComputedStyle(el).opacity), "1");
      assert.deepEqual(await positions(), german);
      await page.getByRole("button",{name:"Im Beispiel speichern"}).click();
      await page.getByText("Beispieleintrag für Volk 3 gespeichert").waitFor();
      assert.deepEqual(await positions(), german);
      await page.getByRole("button",{name:"Noch einmal abspielen"}).click();
      await page.getByRole("button",{name:"Im Beispiel speichern"}).waitFor();
      await page.getByLabel("Sprache / Язык").selectOption("ru");
      await page.waitForURL(/\/ru/);
      await page.getByRole("button",{name:"Запустить пример"}).waitFor();
      const russian = await positions();
      await page.getByRole("button", {name:"Запустить пример"}).click();
      await page.getByRole("button", {name:"Сохранить в примере"}).click();
      await page.getByText("Пример сохранён для улья 3").waitFor();
      assert.deepEqual(await positions(), russian);
      assert.equal(await page.locator("html").getAttribute("lang"),"ru");
      assert.equal(await page.getByRole("link",{name:"Открыть дневник"}).first().getAttribute("href"),"/app/cloud?lang=ru");
      await page.locator("summary").first().click();
      assert.equal(await page.locator("details[open]").count(),1);
      await page.goto(new URL("/", BASE_URL).href);
      await page.waitForURL(/\/ru/);
      await page.getByLabel("Sprache / Язык").selectOption("de");
      await page.waitForURL(url=>url.pathname==="/");
      for(const size of [[320,568],[375,667],[768,1024],[844,390],[1280,720],[1440,900]]){
        await page.setViewportSize({width:size[0],height:size[1]});
        await assertNoHorizontalOverflow(page);
      }
      assert.equal(await page.evaluate(()=>localStorage.getItem("imker-pwa-state-v1")),null);
      assert.deepEqual(unwanted,[]);
    } finally { await browser.close(); }
  });
});

test("unsaved fields survive reload per hive and Ctrl+Enter stores the selected inspection exactly once",async()=>{
  await withServer(async()=>{
    const browser=await chromium.launch();
    try{
      const page=await browser.newPage({viewport:{width:375,height:667}});
      await page.goto(BASE_URL);
      await page.fill("#done","Wiese");
      await page.selectOption(".picker select","hive-3");
      await page.fill("#done","Rähmchen prüfen");
      await page.reload();
      await page.waitForSelector("#done");
      assert.equal(await page.locator(".picker select").inputValue(),"hive-3");
      assert.equal(await page.locator("#done").inputValue(),"Rähmchen prüfen");
      assert.equal(await page.evaluate(()=>localStorage.getItem("imker-pwa-state-v1")),null);
      await page.locator("#done").press("Control+Enter");
      await page.waitForSelector("article");
      await page.reload();
      await page.waitForSelector("#done");
      assert.equal(await page.locator("#done").inputValue(),"");
      await page.selectOption(".picker select","hive-1");
      assert.equal(await page.locator("#done").inputValue(),"Wiese");
      const data=await page.evaluate(()=>JSON.parse(localStorage.getItem("imker-pwa-state-v1")));
      assert.equal(data.notes.length,1);
      assert.equal(data.notes[0].hiveId,"hive-3");
      assert.equal(data.notes[0].done,"");
      assert.equal(data.notes[0].next,"Rähmchen prüfen");
    }finally{await browser.close();}
  });
});

test("search reaches older notes, keeps edits scoped and handles a search without results",async()=>{
  await withServer(async()=>{
    const browser=await chromium.launch();
    try{
      const page=await browser.newPage({viewport:{width:320,height:568}});
      page.setDefaultTimeout(5500);
      await page.goto(BASE_URL);
      await page.evaluate(()=>{
        const hives=[{id:"1",name:"3"},{id:"2",name:"4"}];
        const notes=Array.from({length:156},(_,i)=>({id:String(i),hiveId:i===120?"2":"1",createdAt:new Date(1730000000000-i*3600000).toISOString(),done:i>=120?"Königin "+i:"Futter "+i,next:""}));
        localStorage.setItem("imker-pwa-state-v1",JSON.stringify({hives,notes}));
      });
      await page.reload();
      await page.getByRole("button",{name:"Journal",exact:true}).click();
      await page.getByRole("button", { name: "Einträge durchsuchen" }).click();
      const search=page.getByRole("searchbox");
      const date = page.locator("article time").nth(12);
      const label = await date.innerText();
      const numeric = await date.getAttribute("title");
      await search.fill(numeric);
      assert.equal(await page.locator("article").count(), 1);
      assert.equal(await page.locator("article time").innerText(), label);
      await search.fill(label);
      assert.ok(await page.locator("article").count() > 1);
      assert.ok((await page.locator("article time").allInnerTexts()).every(date => date === label));
      await page.getByRole("button", { name: "Suche leeren" }).click();
      assert.equal(await search.inputValue(), "");
      assert.ok(await search.evaluate(el => el === document.activeElement));
      await search.fill("KÖNIGIN");
      assert.equal(await page.locator("article").count(),30);
      await page.getByRole("button",{name:"Mehr anzeigen"}).click();
      assert.equal(await page.locator("article").count(),35);
      await page.locator("#edit-155").click();
      await page.getByRole("button",{name:"Abbrechen"}).click();
      assert.equal(await search.inputValue(),"KÖNIGIN");
      await page.locator("#edit-155").waitFor();
      await search.fill("Nicht gefunden");
      await page.getByRole("button",{name:"Suche zurücksetzen"}).click();
      assert.equal(await page.locator("article").count(),30);
      await search.fill("Königin 120");
      await page.getByText("Keine passenden Einträge.").waitFor();
      await page.selectOption(".picker select","2");
      await page.getByText("Königin 120").waitFor();
      await assertNoHorizontalOverflow(page);
    }finally{await browser.close();}
  });
});

test("recognition and cancellation stay in the tapped field even after focusing the other one", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const { page } = await newPage(browser, { viewport: { width: 320, height: 844 } }, { mockTranscription: false });
      page.setDefaultTimeout(5000);
      await page.addInitScript(() => { window.AudioContext = undefined; });
      await page.route("**/api/transcribe", route => route.fulfill({ status: 429, json: {} }));
      await seedPlanDraft(page);
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      await page.fill("#next", "Корм");
      await page.focus("#done");
      const next = page.locator(".entry-field:has(#next)");
      const link = next.locator(".translation > button");
      assert.ok(await link.isVisible());
      await next.locator(".field-mic").click();
      assert.ok(await link.isHidden());
      await next.locator(".recording").click();
      await page.locator(".entry-group:has(#next) > [role=alert]").filter({ hasText: "Слишком много записей" }).waitFor();
      assert.ok(await link.isVisible());
      const request = page.waitForRequest("**/api/transcribe");
      let held;
      await page.route("**/api/transcribe", route => { held = route; });
      await next.locator(".field-mic").click();
      await next.locator(".recording").click();
      const cancel = next.locator(".cancel-recording");
      await cancel.waitFor();
      await request;
      assert.ok(await link.isHidden());
      assert.ok(await next.getByRole("status").isVisible());
      assert.ok(await page.locator("#done").evaluate(el => el.readOnly));
      assert.ok(await page.locator(".picker select").isDisabled());
            assert.ok(await page.locator(".recorder > .primary").isDisabled());
      await assertNoHorizontalOverflow(page);
      await cancel.click();
      await held.fulfill({ json: { text: "Поздний ответ" } });
      assert.ok(await link.isVisible());
      assert.equal(await page.inputValue("#next"), "Корм");
      assert.equal(await page.inputValue("#done"), "");
      assert.ok(await page.locator("#done").isEditable());
      assert.ok(await page.locator(".recorder > .primary").isEnabled());
    } finally { await browser.close(); }
  });
});

test("a cancelled microphone request releases a late result without blocking typing",async()=>{
  await withServer(async()=>{
    const browser=await chromium.launch();
    try{
      const page=await browser.newPage({viewport:{width:375,height:667}});
      page.setDefaultTimeout(5000);
      await page.addInitScript(()=>{
        Object.defineProperty(navigator,"mediaDevices",{value:{getUserMedia:()=>new Promise(resolve=>{
          window.grant=()=>resolve({ getTracks:()=>[{stop(){window.stopped=true;}}] });
        })}});
      });
      await page.goto(BASE_URL);
      await page.getByRole("button", { name: "Arbeit per Sprache erfassen" }).click();
      await page.locator(".cancel-recording").click();
      await page.evaluate(()=>window.grant());
      await page.waitForFunction(()=>window.stopped);
      await page.fill("#done","Manuell");
      assert.equal(await page.locator(".recording").count(),0);
      await page.locator(".recorder>.primary").click();
      await page.getByText("Manuell").waitFor();
    }finally{await browser.close();}
  });
});

test("an installed local journal reopens offline without caching private account or API responses",async()=>{
  if(process.env.PLAYWRIGHT_BASE_URL && !["localhost","127.0.0.1"].includes(new URL(BASE_URL).hostname)) return;
  await withServer(async()=>{
    const browser=await chromium.launch();
    try{
      const context=await browser.newContext({viewport:{width:375,height:667}});
      const page=await context.newPage();
      page.setDefaultTimeout(9000);
      const local=new URL("/app?local=1",BASE_URL).href;
      await page.goto(local);
      await page.fill("#done","Lokaler Stand");
      await page.locator(".recorder>.primary").click();
      await page.waitForSelector("article");
      await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
      await context.setOffline(true);
      await page.reload();
      await page.getByRole("button",{name:"Journal",exact:true}).click();
      await page.getByText("Lokaler Stand").waitFor();
      await page.goto(new URL("/app/cloud",BASE_URL).href);
      await page.getByText("Du bist offline").waitFor();
      assert.equal(await page.locator("article").count(),0);
      const paths=await page.evaluate(async()=> {
        const cache=(await caches.keys()).find(k=>k.startsWith("imker-pwa-"));
        return (await (await caches.open(cache)).keys()).map(q=>new URL(q.url).pathname);
      });
      assert.ok(paths.some(p=>p.startsWith("/_next/static/")&&p.endsWith(".js")));
      assert.ok(!paths.some(p=>p.startsWith("/api/")||p.startsWith("/app/cloud")));
      await page.getByText("Lokales Journal öffnen").click();
      await page.getByRole("button",{name:"Journal",exact:true}).click();
      await page.getByText("Lokaler Stand").waitFor();
    }finally{await browser.close();}
  });
});

test("short screens keep both actions legible, with a way back from data and missing pages", async () => {
  await withServer(async () => {
    const browser = await webkit.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 320, height: 568 }, reducedMotion: "reduce" });
      page.setDefaultTimeout(7500);
      for (const [pathname, demo] of [["/", "Beispiel ansehen"], ["/ru", "Посмотреть пример"]]) {
        await page.goto(new URL(pathname, BASE_URL).href);
        await page.evaluate(() => document.fonts.ready);
        for (const [width, height] of [[320,568], [360,640], [393,852], [525,740], [640,360], [844,390]]) {
          await page.setViewportSize({ width, height });
          const bounds = await page.getByRole("link", { name:demo }).boundingBox();
          const meadow = await page.locator('img[src*="bienenwiese"]').first().boundingBox();
          assert.ok(bounds.y + bounds.height <= height, "The button must fit the first view");
          assert.ok(width > height || bounds.y + bounds.height <= meadow.y, "The tree must not cover the link");
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width);
        }
      }
      await page.setViewportSize({ width: 320, height: 568 });
      await page.getByRole("link",{name:"Ваши данные"}).click();
      await page.getByRole("heading",{name:"Политика конфиденциальности · Дневник пчеловода"}).waitFor();
      await page.locator("select").selectOption("de");
      await page.getByRole("heading",{name:"Wie lange bleiben die Daten gespeichert?"}).waitFor();
      assert.ok(await page.locator("a[href='mailto:imkerlogbuch@gmail.com']").count() >= 1);
      await page.getByRole("link",{name:"Zur Startseite"}).click();
      await page.getByRole("link",{name:"Beispiel ansehen"}).waitFor();
      const missing = await page.goto(new URL("/alter-link-ohne-ziel", BASE_URL).href);
      assert.equal(missing.status(),404);
      await page.getByText("Diese Seite gibt es nicht").waitFor();
      assert.equal(await page.getByRole("link",{name:"App öffnen"}).getAttribute("href"),"/app/cloud");
    } finally { await browser.close(); }
  });
});

test("the keyboard cannot move a hive form button out from under a tap or scroll the list behind it", async () => {
  await withServer(async () => {
    const browser = await webkit.launch();
    try {
      const page = await browser.newPage({ viewport:{width:402,height:874}, isMobile:true, hasTouch:true, reducedMotion:"reduce" });
      page.setDefaultTimeout(7500);
      await page.goto(BASE_URL);
      await page.getByRole("button",{name:"Völker",exact:true}).tap();
      await page.getByRole("button",{name:"Neues Volk"}).tap();
      const input=page.getByRole("textbox",{name:"Name des neuen Volkes"});
      await input.tap();
      await input.fill("Obstgarten");
      await page.evaluate(()=>{
        // WebKit can change innerHeight independently from the layout viewport
        // while it pans to the focused control over a software keyboard.
        Object.defineProperty(window,"innerHeight",{configurable:true,value:655});
        Object.defineProperties(visualViewport,{
          height:{configurable:true,value:384}, offsetTop:{configurable:true,value:59},
        });
        visualViewport.dispatchEvent(new Event("resize"));
        visualViewport.dispatchEvent(new Event("scroll"));
      });
      const confirm=page.getByRole("button",{name:"Hinzufügen",exact:true});
      const bounds=await confirm.boundingBox();
      assert.ok(bounds.y>=59 && bounds.y+bounds.height<=443,JSON.stringify(bounds));
      await confirm.tap();
      await page.getByRole("dialog").waitFor({state:"detached"});
      await page.evaluate(()=>{
        delete visualViewport.height;
        delete visualViewport.offsetTop;
        delete window.innerHeight;
        visualViewport.dispatchEvent(new Event("resize"));
      });
      await page.waitForFunction(()=>!document.documentElement.hasAttribute("data-keyboard"));
      const selected=page.getByRole("button",{name:"Volk Obstgarten, Noch kein Eintrag",exact:true});
      assert.equal(await selected.getAttribute("aria-pressed"),"true");
      assert.equal(await page.evaluate(()=>window.scrollY),0);
      await page.getByRole("button",{name:"Durchsicht",exact:true}).tap();
      assert.equal(await page.locator(".picker span").innerText(),"Volk Obstgarten");
      await page.reload();
      await page.getByText("Volk Obstgarten",{exact:true}).first().waitFor();
      assert.equal(await page.locator(".picker span").innerText(),"Volk Obstgarten");
    } finally { await browser.close(); }
  });
});

test("saving a search result that lost its keyword keeps the row and focus until the next search", async () => {
  await withServer(async () => {
    for (const engine of [chromium, webkit]) {
      const browser = await engine.launch();
      try {
        const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true });
        page.setDefaultTimeout(6000);
        await page.goto(BASE_URL);
        await page.evaluate(() => {
          const hives = [{ id: "one", name: "Obstwiese am südlichen Waldrand" }];
          const notes = Array.from({ length: 142 }, (_, i) => ({
            id: String(i), hiveId: "one", createdAt: new Date(1730000000000 - i * 3600000).toISOString(),
            done: i === 141 ? "Königin gesucht" : "Honigraum " + i, next: "",
          }));
          localStorage.setItem("imker-pwa-state-v1", JSON.stringify({ hives, notes }));
        });
        await page.reload();
        await page.getByRole("button", { name: "Journal", exact: true }).click();
        await page.getByRole("button", { name: "Einträge durchsuchen" }).click();
        const search = page.getByRole("searchbox");
        await search.fill("Königin");
        await page.locator("#edit-141").click();
        await page.fill("#done", "Weisel gesehen.");
        await page.getByRole("button", { name: "Änderungen speichern" }).click();
        await page.getByText(/Gespeichert.*passt nicht mehr zur Suche/).waitFor();
        assert.equal(await page.locator("article").count(), 1);
        assert.equal(await search.inputValue(), "Königin");
        assert.equal(await page.evaluate(() => document.activeElement?.id), "edit-141");
        await assertInViewport(page.locator("#edit-141"));
        await assertNoHorizontalOverflow(page);
        await search.fill("Königin gesucht");
        await page.getByText("Keine passenden Einträge.").waitFor();
        assert.equal(await page.locator("article").count(), 0);
        await search.fill("Weisel");
        await page.getByText("Weisel gesehen.").waitFor();
        assert.equal(await page.locator(".search-updated").count(), 0);
      } finally { await browser.close(); }
    }
  });
});

test("the login screen reuses the landscape already fetched by the homepage", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
      const landscape = () => page.locator('img[srcset*="bienenwiese"]').first().evaluate(img => img.currentSrc);
      await page.goto(new URL("/", BASE_URL).href);
      const cover = await landscape();
      assert.match(cover, /bienenwiese/);
      await page.goto(new URL("/app/cloud", BASE_URL).href);
      assert.equal(await landscape(), cover);
      // The preload scanner can download a smaller variant even when the
      // final <img> reuses the larger, already decoded image.
      const bytes = await page.evaluate(() => performance.getEntriesByType("resource")
        .filter(r => r.name.includes("bienenwiese")).reduce((sum, r) => sum + r.transferSize, 0));
      assert.equal(bytes, 0);
    } finally { await browser.close(); }
  });
});

test("links to both homepages use their own cover and never download it during a visit", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      const base = "https://imker.thimofej.de";
      const downloads = [];
      page.on("request", r => {
        if (/\/logbuch-(de|ru)\.png/.test(r.url())) downloads.push(r.url());
      });
      for (const [path, lang] of [["/", "de"], ["/ru", "ru"]]) {
        const response = await page.goto(new URL(path, BASE_URL).href);
        assert.equal(response.status(), 200);
        const image = base + "/logbuch-" + lang + ".png";
        const canonical = await page.locator("link[rel=canonical]").getAttribute("href");
        assert.equal(new URL(canonical).href, base + path);
        assert.equal(await page.locator('meta[property="og:image"]').getAttribute("content"), image);
        assert.equal(await page.locator('meta[name="twitter:image"]').getAttribute("content"), image);
        assert.equal(await page.locator('meta[property="og:image:width"]').getAttribute("content"), "1200");
      }
      assert.deepEqual(downloads, []);
      const sitemap = await (await page.request.get(new URL("/sitemap.xml", BASE_URL).href)).text();
      assert.equal((sitemap.match(/<loc>/g) ?? []).length, 2);
      assert.ok(sitemap.includes("<loc>" + base + "/ru</loc>"));
      assert.ok(!sitemap.includes("/app/"));
      for (const path of ["/app", "/app/cloud", "/app/transfer"]) {
        const response = await page.request.get(new URL(path, BASE_URL).href);
        assert.match(response.headers()["x-robots-tag"], /noindex/);
      }
    } finally { await browser.close(); }
  });
});

test("installation offers device instructions, consumes a prompt once and hides after installation", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      for (const [profile, path, title, step] of [
        [IPHONE_14_PRO, "/", "App installieren", "Zu Home-Bildschirm hinzufügen"],
        [devices["Pixel 7"], "/ru", "Установить приложение", "Chrome"],
      ]) {
        const page = await browser.newPage({ ...profile, reducedMotion: "reduce" });
        page.setDefaultTimeout(5000);
        await page.goto(new URL(path, BASE_URL).href);
        assert.equal(await page.getByRole("button", { name: title, exact: true }).count(), 0);
        await page.evaluate(lang => localStorage.setItem("imker-language",lang), path === "/ru" ? "ru":"de");
        await page.goto(BASE_URL + "?local=1");
        await page.getByRole("button", {name: /Einstellungen|Настройки/}).click();
        const install = page.getByRole("button", { name: title, exact: true });
        await page.evaluate(() => { delete window.imkerPrompt; });
        await install.click();
        const dialog = page.getByRole("dialog", { name: title });
        await dialog.getByText(step).waitFor();
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
        await page.evaluate(() => {
          window.calls = 0;
          window.dispatchEvent(Object.assign(new Event("beforeinstallprompt"), {
            prompt: async () => { window.calls++; },
            userChoice: Promise.resolve({ outcome: "dismissed" }),
          }));
        });
        await install.click();
        assert.equal(await page.evaluate(() => window.calls), 1);
        await install.click();
        await dialog.waitFor();
        await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
        await dialog.waitFor({ state: "hidden" });
        await install.waitFor({ state: "hidden" });
        await page.close();
      }
    } finally {
      await browser.close();
    }
  });
});

test("small phones show the saved message and named actions, installed journals omit installation", async () => {
  await withServer(async () => {
    const browser = await webkit.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 320, height: 568 }, reducedMotion: "reduce" });
      page.setDefaultTimeout(5000);
      await page.goto(BASE_URL);
      await page.fill("#done", "Honigraum aufgesetzt");
      await page.getByRole("button", { name: "Eintrag speichern" }).click();
      const saved = page.locator("article small");
      await saved.waitFor();
      assert.equal(await saved.innerText(), "Gespeichert");
      assert.ok(await saved.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 16));
      const header = page.locator("article header");
      assert.deepEqual(await header.getByRole("button").evaluateAll(buttons => buttons.map(b => b.ariaLabel)),
        ["Bearbeiten", "Löschen"]);
      for (const name of ["Bearbeiten", "Löschen"]) {
        const action = header.getByRole("button", { name, exact: true });
        assert.equal(await action.count(), 1);
        assert.equal(await action.innerText(), "");
        const box = await action.boundingBox();
        assert.ok(box.width >= 44 && box.height >= 44);
      }
      assert.equal(await page.getByRole("button", { name: "Neuer Eintrag" }).count(), 0);
      assert.match(await header.locator("time").innerText(), /^Heute, \d\d:\d\d$/);
      assert.match(await header.locator("time").getAttribute("title"), /^\d{2}\.\d{2}\.\d{4}, \d{2}:\d{2}$/);
      await assertNoHorizontalOverflow(page);
      await page.getByRole("button", { name: "Völker" }).click();
      await page.getByRole("button", { name: "Einstellungen" }).click();
      const install = page.getByRole("button", { name: "App installieren" });
      await install.waitFor();
      await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
      await page.goto(BASE_URL + "?local=1");
      await page.getByRole("button", { name: "Völker" }).click();
      await page.getByRole("button", { name: "Einstellungen" }).click();
      await page.getByRole("button", { name: /Daten und Sicherungen/ }).click();
      await page.getByText("Lokales Journal", { exact: true }).waitFor();
      await install.waitFor({ state: "hidden" });
    } finally {
      await browser.close();
    }
  });
});

test("choosing a hive reveals the next actions and keeps drafts separate", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 320, height: 568 }, reducedMotion: "reduce" });
      page.setDefaultTimeout(5000);
      const button = name => page.getByRole("button", { name, exact: true });
      await page.goto(BASE_URL);
      await page.fill("#done", "Erste Wabe");
      await button("Völker").click();
      const third = button("Volk 3, Noch kein Eintrag");
      const position = await third.boundingBox();
      await third.click();
      const sheet = page.getByRole("dialog", { name: "Volk 3", exact: true });
      await sheet.waitFor();
      assert.ok(await sheet.locator("h2").evaluate(el => el === document.activeElement));
      assert.deepEqual(await third.boundingBox(), position);
      await assertNotCoveredByBottomNav(sheet.getByRole("button", { name: "Journal", exact: true }));
      await assertInViewport(button("Neuer Eintrag"));
      await button("Neuer Eintrag").click();
      assert.equal(await page.locator("#done").inputValue(), "");
      await page.fill("#done", "Futter prüfen");
      await button("Eintrag speichern").click();
      await page.getByText("Futter prüfen", { exact: true }).waitFor();
      await button("Durchsicht").click();
      const draft = "Winterfutter".repeat(30);
      await page.fill("#done", draft);
      await button("Journal").click();
      assert.equal(await button("Entwurf fortsetzen").locator("span").textContent(), draft);
      await assertNoHorizontalOverflow(page);
      await button("Entwurf fortsetzen").click();
      assert.equal(await page.inputValue("#done"), draft);
      await button("Völker").click();
      await button("Volk 1, Noch kein Eintrag").click();
      const actions = page.getByRole("dialog", { name: "Volk 1" });
      assert.ok(await actions.getByRole("button", { name: "Entwurf fortsetzen" }).isVisible());
      await actions.getByRole("button", { name: "Journal", exact: true }).click();
      await button("Entwurf fortsetzen").click();
      assert.equal(await page.locator("#done").inputValue(), "Erste Wabe");
      await button("Journal").click();
      await page.selectOption(".picker select", "hive-2");
      await button("Neuer Eintrag").click();
      assert.equal(await page.inputValue("#done"), "");
      await assertNoHorizontalOverflow(page);
    } finally {
      await browser.close();
    }
  });
});

test("first inspection example leaves the selected hive and real draft untouched", async () => {
  await withServer(async () => {
    const browser = await webkit.launch();
    try {
      for (const language of ["de", "ru"]) {
        const page = await browser.newPage({ viewport: { width: 320, height: 568 }, reducedMotion: "reduce" });
        page.setDefaultTimeout(5000);
        await page.addInitScript(lang => {
          localStorage.setItem("imker-language", lang);
          window.micCalls = 0;
          Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia() { window.micCalls++; } } });
        }, language);
        await page.goto(BASE_URL);
        await page.locator(".picker select").selectOption("hive-2");
        await page.fill("#done", "Wabe prüfen");
        await page.getByRole("button", { name: language === "de" ? "So geht eine Durchsicht" : "Как сделать запись" }).click();
        const dialog = page.getByRole("dialog");
        await dialog.getByRole("button", { name: /Beispieldiktat starten|Запустить пример/ }).click();
        await dialog.getByRole("button", { name: /Im Beispiel speichern|Сохранить в примере/ }).click();
        await assertNoHorizontalOverflow(page);
        assert.equal(await page.evaluate(() => window.micCalls), 0);
        await dialog.getByRole("button", { name: /Loslegen|Начать/ }).click();
        assert.equal(await page.evaluate(() => document.activeElement.id), "done");
        assert.equal(await page.locator(".picker select").inputValue(), "hive-2");
        assert.equal(await page.locator("#done").inputValue(), "Wabe prüfen");
        await page.click(".recorder .primary");
        await page.waitForSelector("article");
        assert.equal(await page.locator("article").count(), 1);
        await page.reload();
        await page.waitForSelector(".recorder");
        assert.equal(await page.locator(".first-entry").count(), 0);
        await page.close();
      }
    } finally { await browser.close(); }
  });
});

test("settings separate language, help and backups from hives and preserve drafts", async () => {
  await withServer(async () => {
    const browser = await webkit.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 320, height: 568 }, reducedMotion: "reduce" });
      page.setDefaultTimeout(5000);
      await page.goto(BASE_URL);
      const nav = page.locator(".bottom-nav");
      await page.fill("#done", "Erste Wabe");
      await nav.getByRole("button", { name: "Völker" }).click();
      assert.equal(await page.locator(".cloud-panel, .settings-action, select").count(), 0);
      assert.equal(await nav.getByRole("button").count(), 3);
      await page.getByRole("button", { name: "Einstellungen", exact: true }).click();
      assert.equal(await page.locator("[data-hive-id]").count(), 0);
      await page.getByText("Durchsicht ausprobieren").click();
      await page.getByText("Zurück zu den Einstellungen").click();
      await page.getByLabel("Sprache / Язык").selectOption("ru");
      assert.equal(await nav.count(), 0);
      await page.getByRole("button", { name: /Аккаунт/ }).click();
      await page.getByText("Скачать резервную копию").waitFor();
      await assertNoHorizontalOverflow(page);
      await page.getByRole("button", { name: "Назад", exact: true }).click();
      await page.getByRole("button", { name: "Назад", exact: true }).click();
      assert.equal((await nav.locator("[aria-current]").innerText()).trim(), "Пасека");
      await nav.getByRole("button", { name: "Осмотр" }).click();
      assert.equal(await page.locator("#done").inputValue(), "Erste Wabe");
    } finally { await browser.close(); }
  });
});

for (const engine of [chromium, webkit]) {
  test(engine.name() + " installed journal keeps all tabs tappable when the large viewport exceeds the screen", async () => {
    await withServer(async () => {
      const browser = await engine.launch();
      try {
        const page = await browser.newPage({ ...IPHONE_14_PRO, reducedMotion: "reduce" });
        page.setDefaultTimeout(5000);
        // Headless browsers have no installed mode and normally equate lvh and dvh.
        await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
        await page.route("**/*.css*", async route => {
          const response = await route.fetch();
          const body = (await response.text())
            .replaceAll(/\(display-mode:\s*standalone\)/g, "all")
            .replaceAll("100lvh", "calc(100dvh + 96px)");
          await route.fulfill({ response, body });
        });
        await page.goto(BASE_URL + "?local=1");
        await page.addStyleTag({ content: ":root { --safe: 34px; }" });
        const nav = page.locator(".bottom-nav");
        await nav.waitFor();
        for (const [width, height] of [[320, 568], [844, 390], [390, 844]]) {
          await page.setViewportSize({ width, height });
          await page.screenshot({ path: ARTIFACT_DIR + "/installed-" + engine.name() + "-" + width + ".png" });
          for (const index of [1, 2, 0]) {
            await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
            const box = await nav.boundingBox();
            assert.ok(Math.abs(box.y + box.height + 34 + 18 - height) < 1, JSON.stringify(box));
            const tab = nav.locator("button").nth(index);
            const target = await tab.boundingBox();
            assert.ok(target.height >= 44 && target.y + target.height <= height - 34);
            await page.touchscreen.tap(target.x + target.width / 2, target.y + target.height / 2);
            await tab.and(nav.locator("[aria-current]")).waitFor();
            assert.equal(await tab.getAttribute("aria-current"), "page");
          }
        }
        const field = page.locator("#done");
        const top = (await field.boundingBox()).y;
        await field.tap();
        for (const height of [710, 620, 480, 844]) {
          await page.setViewportSize({ width: 390, height });
          await page.waitForFunction(open => document.documentElement.hasAttribute("data-keyboard") === open, height < 844);
          assert.equal((await field.boundingBox()).y, top);
          assert.equal(await nav.isVisible(), height === 844);
          if (height === 480) {
            const save = await page.locator(".recorder .primary").boundingBox();
            assert.ok(Math.abs(height - save.y - save.height - 22) <= 1);
            assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollPaddingBottom), "12px");
          }
        }
        await page.setViewportSize({ width: 390, height: 420 });
        await page.waitForSelector("html[data-keyboard]");
        // Rotation and keyboard dismissal can leave the text field focused.
        await page.setViewportSize({ width: 844, height: 390 });
        await nav.waitFor();
      } finally { await browser.close(); }
    });
  });
}

test("a position stays provisional until applied and saved, and survives address edits", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      page.setDefaultTimeout(6000);
      await page.route("https://tile.openstreetmap.org/**", route => route.abort());
      await page.addInitScript(() => {
        let n = 0;
        navigator.geolocation.getCurrentPosition = success => {
          success({ coords: { latitude: 51 + n++, longitude: 10, accuracy: 6 } });
        };
      });
      const click = name => page.getByRole("button", { name, exact: true }).click();
      await page.goto(BASE_URL + "?local=1");
      await click("Völker");
      await click("Volk 1, Noch kein Eintrag");
      await click("Standort hinzufügen");
      await page.getByPlaceholder("z. B. Garten").fill("Wald");
      await click("Position hinzufügen");
      await click("Hier bin ich");
      await click("Übernehmen");
      await page.getByLabel("Adresse", { exact: true }).fill("Mühlweg");
      await click("Position ändern");
      await click("Hier bin ich");
      await click("Schließen");
      await click("Speichern");
      await page.reload();
      await click("Völker");
      await click("Volk 1, Wald, Noch kein Eintrag");
      await click("Standort · Wald");
      await click("Mehr");
      await page.getByText("Standortverlauf").click();
      const history = await page.locator("dialog details").innerText();
      assert.match(history, /Mühlweg/);
      assert.match(history, /51\.00000, 10\.00000/);
      assert.doesNotMatch(history, /52\.00000/);
    } finally {
      await browser.close();
    }
  });
});

test("locations can be reused, filtered and changed without losing history", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: {width: 375, height: 812} });
      const click = name => page.getByRole("button", {name, exact:true}).click();
      await page.goto(BASE_URL + "?local=1");
      await page.getByText("Völker",{exact:true}).click();
      await click("Volk 1, Noch kein Eintrag");
      await click("Standort hinzufügen");
      const name = page.getByPlaceholder("z. B. Garten");
      await name.fill("Garten");
      await click("Speichern");
      await click("Volk 2, Noch kein Eintrag");
      await click("Standort hinzufügen");
      await page.getByLabel("Standort auswählen").selectOption("0");
      await click("Speichern");
      const filter = page.getByRole("group", { name: "Standort", exact: true });
      const chip = name => filter.getByRole("button", { name, exact: true });
      assert.equal(await chip("Alle").getAttribute("aria-pressed"), "true");
      await chip("Garten").click();
      assert.equal(await chip("Garten").getAttribute("aria-pressed"), "true");
      assert.equal(await page.locator("[data-hive-id=hive-2] button").getAttribute("aria-pressed"), "true");
      assert.equal(await page.locator("[data-hive-id]").count(),2);
      await click("Volk 1, Garten, Noch kein Eintrag");
      assert.equal(await page.getByRole("button", { name: "Route starten" }).count(), 0);
      await click("Standort · Garten");
      await click("Bearbeiten");
      await name.fill("Wald");
      await click("Speichern");
      await page.reload();
      await page.getByText("Völker",{exact:true}).click();
      await chip("Wald").click();
      assert.equal(await page.locator("[data-hive-id]").count(),1);
      await click("Volk 1, Wald, Noch kein Eintrag");
      await click("Standort · Wald");
      await click("Mehr");
      await page.getByText("Standortverlauf").click();
      assert.match(await page.locator("dialog details").innerText(),/Wald[\s\S]*Garten/);
    } finally {
      await browser.close();
    }
  });
});

test("nine hives fit above navigation, show the latest active plan and keep selection after dismissal", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
      page.setDefaultTimeout(5000);
      const button = name => page.getByRole("button", { name, exact: true });
      await page.goto(BASE_URL + "?local=1");
      await page.evaluate(() => {
        const at = new Date().toISOString();
        const hives = Array.from({ length: 10 }, (_, i) => ({
          id: "h" + i, name: String(i + 1),
          changes: i === 9 ? [{ id: "archive", sequence: 1, at, kind: "archive" }] : [{
            id: "site" + i, sequence: 1, at, kind: "move",
            site: { name: i < 4 ? "Garten" : "Wald", address: "", point: { lat: 52, lng: 13 } }
          }]
        }));
        const previous = new Date();
        previous.setDate(previous.getDate() - 1);
        const notes = [
          { id: "removed", hiveId: "h1", createdAt: at, done: "", next: "Entfernt",
            changes: [{ id: "delete", sequence: 1, at, kind: "delete" }] },
          { id: "active", hiveId: "h1", createdAt: previous.toISOString(), done: "", next: "Alt",
            changes: [{ id: "edit", sequence: 1, at, kind: "edit", done: "", next: "Futter prüfen" }] }
        ];
        localStorage.setItem("imker-pwa-state-v1", JSON.stringify({ hives, notes }));
      });
      await page.reload();
      await page.evaluate(() => { window.open = url => { window.routeUrl = url; }; });
      await button("Völker").tap();
      assert.equal(await page.locator("[data-hive-id]").count(), 9);
      await assertPageAtTop(page);
      await assertNotCoveredByBottomNav(button("Neues Volk"));
      await assertNotCoveredByBottomNav(button("Sortieren"));
      const tile = button("Volk 2, Garten, Gestern");
      await tile.tap();
      const sheet = page.getByRole("dialog", { name: "Volk 2", exact: true });
      await sheet.getByText("Garten · zuletzt gestern", { exact: true }).waitFor();
      await sheet.getByText("Nächste Durchsicht").waitFor();
      assert.match(await sheet.innerText(), /Futter prüfen/);
      await button("Route starten").tap();
      assert.equal(await page.evaluate(() => window.routeUrl), "https://www.google.com/maps/dir/?api=1&destination=52%2C13");
      await button("Schließen").tap();
      await sheet.waitFor({ state: "detached" });
      assert.equal(await tile.getAttribute("aria-pressed"), "true");
      assert.ok(await tile.evaluate(el => el === document.activeElement));
      await assertPageAtTop(page);
      await button("Neues Volk").tap();
      await page.fill("#hive-name", " 2 ");
      await button("Hinzufügen").tap();
      assert.equal(await page.getByRole("dialog").getByRole("alert").innerText(), "Dieses Volk gibt es bereits.");
      await page.keyboard.press("Escape");
      await page.locator("dialog").waitFor({ state: "detached" });
      // Local copies can also contain colonies archived on an account.
      await page.getByText("Archiv (1)").click();
      await button("Wiederherstellen").click();
      const restored = button("Volk 10, Noch kein Eintrag");
      assert.equal(await restored.getAttribute("aria-pressed"), "true");
      assert.equal(await page.locator("details").count(), 0);
      await restored.tap();
      await button("Volk löschen").tap();
      await button("Löschen").tap();
      assert.equal(await restored.count(), 0);
      assert.equal(await page.locator("[data-hive-id]").count(), 9);
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("imker-pwa-state-v1")).hives.length), 9);
    } finally { await browser.close(); }
  });
});

test("inspection photos survive a reload, stay with their colony and open at full size", async () => {
  await withServer(async () => {
    for (const engine of [chromium, webkit]) {
      const browser = await engine.launch();
      try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: "de-DE" });
        page.setDefaultTimeout(6000);
        const button = name => page.getByRole("button", { name, exact: true });
        await page.goto(BASE_URL + "?local=1");
        await page.waitForSelector("#done");
        await page.evaluate(() => document.fonts.ready);
        const positions = () => page.locator(".entry-field, .field-mic, .recorder > .primary")
          .evaluateAll(items => items.map(item => item.getBoundingClientRect().toJSON()));
        const before = await positions();
        const choose = page.locator('input[type=file][multiple]');
        await choose.setInputFiles("public/bienenwiese.webp");
        await button("Foto öffnen 1").waitFor();
        assert.deepEqual(await positions(), before);
        for (const [width, height] of [[320,568],[390,844]]) {
          await page.setViewportSize({width,height});
          await button("Foto öffnen 1").click();
          await page.locator("dialog[open] img").evaluate(img => img.decode());
          await page.keyboard.press("Escape");
          await page.locator("dialog[open]").waitFor({state:"detached"});
        }
        await button("Foto entfernen 1").click();
        assert.equal(await button("Eintrag speichern").isDisabled(), true);
        await choose.setInputFiles(["public/bienenwiese.webp", "public/icon-512.png"]);
        await button("Foto öffnen 2").waitFor();
        await page.reload();
        await button("Foto öffnen 2").waitFor();
        const select = page.locator(".picker select");
        await select.selectOption("hive-2");
        assert.equal(await button("Eintrag speichern").isDisabled(), true);
        await select.selectOption("hive-1");
        await button("Eintrag speichern").click();
        await page.locator("article img").nth(1).waitFor();
        await page.reload();
        await button("Journal").click();
        await button("Foto öffnen 2").click();
        const photo = page.locator("dialog[open] img");
        const second = await photo.getAttribute("src");
        await button("Vorheriges Foto").click();
        assert.notEqual(await photo.getAttribute("src"), second);
        await button("Vergrößern").click();
        assert.ok((await photo.boundingBox()).width > 390);
        await button("Verkleinern").click();
        await button("Nächstes Foto").click();
        assert.equal(await photo.getAttribute("src"), second);
        await page.locator("dialog[open] img").evaluate(img => img.decode());
        await page.keyboard.press("Escape");
        await page.locator("article dialog img").waitFor({state:"detached"});
        assert.equal(await page.locator("article img").count(), 2);
      } finally {
        await browser.close();
      }
    }
  });
});

test("hive actions stay above a long list and a new colony is visible after saving", async () => {
  await withServer(async () => {
    const browser = await webkit.launch();
    try {
      const page = await browser.newPage(IPHONE_14_PRO);
      const button = name => page.getByRole("button", { name, exact: true });
      await page.goto(BASE_URL + "?local=1");
      await page.waitForSelector("#done");
      await page.evaluate(() => {
        const hives = Array.from({ length: 24 }, (_, i) => ({ id: "hive-" + i, name: String(i + 1) }));
        localStorage.setItem("imker-pwa-state-v1", JSON.stringify({ hives, notes: [] }));
      });
      await page.reload();
      await button("Völker").tap();
      const first = await page.locator("[data-hive-id]").first().boundingBox();
      for (const name of ["Neues Volk", "Sortieren"]) {
        const box = await button(name).boundingBox();
        assert.ok(box.y >= 0 && box.y + box.height <= first.y);
      }
      await button("Neues Volk").tap();
      await page.fill("#hive-name", "25");
      await button("Hinzufügen").tap();
      const added = button("Volk 25, Noch kein Eintrag");
      await added.waitFor();
      await page.waitForFunction(() => document.activeElement?.getAttribute("aria-pressed") === "true");
      await assertNotCoveredByBottomNav(added);
      assert.equal(await added.getAttribute("aria-pressed"), "true");
    } finally {
      await browser.close();
    }
  });
});

test("desktop switches sites with delayed bee and edits a cross-hive match in context", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage(DESKTOP);
      page.setDefaultTimeout(5000);
      await page.goto(BASE_URL);
      await page.evaluate(() => {
        const at = new Date().toISOString();
        const hives = ["Wald", "Wald", "Garten", "Garten"].map((name, i) => ({
          id: "h" + i, name: String(i + 1),
          changes: [{id:"m" + i, at, sequence:1, kind:"move", site:{name, address:"", point:null}}]
        }));
        const notes = ["Drohnenrahmen", "Futtervorrat prüfen", "Futter prüfen", "Futter prüfen"].map((done,i) => ({
          id:"n" + i, hiveId:"h" + i, done, next:"", createdAt:at,
          ...(i===2 ? {changes:[{id:"deleted",kind:"delete",at,sequence:1}]} : {})
        }));
        hives[3].changes.push({id:"archived",kind:"archive",at,sequence:2});
        localStorage.setItem("imker-pwa-state-v1", JSON.stringify({hives,notes}));
      });
      await page.reload();
      const sidebar=page.locator(".desktop-journal > aside");
      await sidebar.waitFor();
      assert.equal(await sidebar.locator("details[open]").count(),1);
      assert.equal(await page.locator(".bottom-nav,.recorder").count(),0);
      await sidebar.getByText("Garten").click();
      await sidebar.getByRole("button",{name:"Volk 3"}).click();
      await page.locator("h1").getByText("Volk 3").waitFor();
      const bee=sidebar.locator("[aria-current] img");
      const timing=await bee.evaluate(el=>el.getAnimations()[0]?.effect.getTiming());
      assert.equal(timing.delay,145);
      assert.ok(timing.duration>=400 && timing.duration<=640);
      await page.emulateMedia({reducedMotion:"reduce"});
      await sidebar.getByRole("button",{name:"Volk 1"}).click();
      assert.equal(await bee.evaluate(el=>el.getAnimations().length),0);
      await page.keyboard.press("Control+f");
      const search=page.getByRole("searchbox");
      assert.ok(await search.evaluate(el=>el===document.activeElement));
      await search.fill("Futter prüfen");
      await page.getByText("Keine passenden Einträge.").waitFor();
      await page.getByRole("button",{name:"Alle Völker"}).click();
      assert.equal(await page.locator("article").count(),1);
      await page.locator("article").getByText("Volk 2").waitFor();
      await page.click("#edit-n1");
      assert.equal(await page.locator("article").count(),1);
      assert.equal(await page.locator(".entry-workspace textarea").count(),2);
      await page.fill("#next", "Waben prüfen");
      await page.locator(".entry-workspace").getByText("Volk 2").waitFor();
      await page.fill("#done","Vorrat reicht");
      await page.keyboard.press("Escape");
      await page.getByRole("button",{name:"Weiter bearbeiten"}).click();
      await page.locator("#done").press("Control+Enter");
      await page.getByText("Vorrat reicht").waitFor();
      assert.equal(await search.inputValue(),"Futter prüfen");
      assert.equal(await page.locator(".recorder").count(),0);
      const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem("imker-pwa-state-v1")).notes);
      assert.equal(stored[1].hiveId,"h1");
      assert.equal(stored[1].done,"Vorrat reicht");
      assert.equal(stored[1].next,"Waben prüfen");
      assert.equal(stored[0].done,"Drohnenrahmen");
      await page.setViewportSize({width:393,height:852});
      await page.waitForSelector(".bottom-nav");
      await page.getByRole("button",{name:"Durchsicht",exact:true}).click();
      await page.fill("#done","Mobiler Entwurf");
      await page.setViewportSize(DESKTOP.viewport);
      await sidebar.waitFor();
      assert.equal(await page.inputValue(".desktop-inspection #done"),"Mobiler Entwurf");
      await page.setViewportSize({width:393,height:852});
      await page.waitForSelector("#done");
      assert.equal(await page.inputValue("#done"),"Mobiler Entwurf");
    } finally { await browser.close(); }
  });
});

test("landing runs one proportional phone timeline and can pause, resume and reset", async () => {
  await withServer(async () => {
    const browser=await webkit.launch();
    try {
      const page=await browser.newPage({viewport:{width:393,height:852}});
      page.setDefaultTimeout(5000);
      await page.goto(new URL("/",BASE_URL).href);
      assert.equal(await page.locator("header a[href*='/app/cloud']").count(),0);
      await page.getByRole("link",{name:"Beispiel ansehen"}).click();
      const demo=page.locator("#beispiel");
      await demo.getByRole("button",{name:"Pause"}).click();
      const time=()=>demo.locator("em").first().evaluate(el=>el.getAnimations()[0].currentTime);
      const paused=await time();
      await page.waitForTimeout(140);
      assert.equal(await time(),paused);
      for (const width of [320,393,1280]) {
        await page.setViewportSize({width,height:852});
        await page.waitForTimeout(100);
        const box=await demo.locator("div[aria-hidden=true] > div").boundingBox();
        assert.ok(Math.abs(box.width/box.height - 413/872)<.001);
        assert.ok(box.x>=0 && box.x+box.width<=width+1);
        await assertNoHorizontalOverflow(page);
      }
      await demo.getByRole("button",{name:"Fortsetzen"}).click();
      await demo.getByText("Beispieleintrag für Volk 3 gespeichert").waitFor({timeout:9500});
      await demo.getByRole("button",{name:"Zurücksetzen"}).click();
      assert.equal(await time(),0);
    } finally { await browser.close(); }
  });
});

test("mobile search from an empty hive finds another hive and preserves its own draft", async () => {
  await withServer(async () => {
    const browser = await webkit.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 320, height: 568 }, reducedMotion: "reduce" });
      page.setDefaultTimeout(5000);
      await page.goto(BASE_URL);
      await page.fill("#done", "Futtervorrat prüfen");
      await page.click(".recorder > .primary");
      await page.waitForSelector("article");
      await page.selectOption(".picker select","hive-2");
      await page.getByRole("button",{name:"Durchsicht",exact:true}).click();
      await page.fill("#done","Wabe markiert");
      await page.getByRole("button",{name:"Journal",exact:true}).click();
      await page.click(".open-search");
      await page.getByRole("searchbox").fill("Futter prüfen");
      await page.getByRole("button",{name:"Alle Völker"}).click();
      await page.locator("article").getByText("Volk 1").waitFor();
      await page.getByRole("button",{name:"Bearbeiten",exact:true}).click();
      assert.equal(await page.locator(".hive-name").innerText(),"Volk 1");
      // The initial text was classified as a plan. Remove the matching plan as well.
      assert.equal(await page.inputValue("#next"), "Futtervorrat prüfen");
      await page.fill("#next", "");
      await page.fill("#done","Futter geprüft");
      await page.getByRole("button",{name:"Änderungen speichern"}).click();
      await page.locator(".search-updated").waitFor();
      await assertNoHorizontalOverflow(page);
      assert.equal(await page.locator(".picker select").inputValue(),"hive-2");
      await page.getByRole("button",{name:"Durchsicht",exact:true}).click();
      assert.equal(await page.inputValue("#done"),"Wabe markiert");
    } finally { await browser.close(); }
  });
});

for (const engine of [chromium, webkit]) {
  test(engine.name() + " protects per-hive drafts while startup scripts are delayed", async () => {
    await withServer(async () => {
      const browser = await engine.launch();
      try {
        for (const existing of [true, false]) {
          const context = await browser.newContext({ ...IPHONE_14_PRO, serviceWorkers: "block" });
          const page = await context.newPage();
          page.setDefaultTimeout(7000);
          const errors = [];
          page.on("pageerror", error => errors.push(error.message));
          page.on("console", msg => {
            if (engine === webkit && msg.text() === 'Viewport argument key "interactive-widget" not recognized and ignored.') return;
            if (msg.type() === "error") errors.push(msg.text());
          });
          const drafts = {
            "hive-1": { done: "Erster Entwurf", next: "Plan 1" },
            "hive-2": { done: "Zweiter Entwurf", next: "Plan 2" }
          };
          if (existing) await page.addInitScript(saved => {
            sessionStorage.setItem("imker-selection:local", "hive-2");
            sessionStorage.setItem("imker-drafts:local", JSON.stringify(saved));
          }, drafts);
          let release;
          const gate = new Promise(resolve => { release = resolve; });
          await page.route("**/_next/static/**/*.js*", async route => {
            await gate;
            await route.continue();
          });
          const field = page.locator("#done");
          try {
            await page.goto(BASE_URL, { waitUntil: "commit" });
            await page.waitForFunction(() => document.readyState !== "loading");
            await field.waitFor();
            if (existing) {
              assert.equal(await field.isEditable(), false);
            } else {
              assert.equal(await field.isEditable(), true);
              await field.fill("Frühe Eingabe");
            }
            assert.ok(await page.locator(".picker select").isDisabled());
            assert.ok(await page.locator(".recorder > .primary").isDisabled());
          } finally {
            release();
          }
          await page.waitForFunction(() => !document.querySelector("#done")?.readOnly &&
            !window.__imkerEndEarlyInput && !document.querySelector(".recorder > .primary")?.disabled);
          assert.equal(await field.inputValue(), existing ? drafts["hive-2"].done : "Frühe Eingabe");
          if (existing) assert.equal(await page.locator("#next").inputValue(), "Plan 2");
          assert.equal(await page.evaluate(() => localStorage.getItem("imker-pwa-state-v1")), null);
          if (existing) {
            assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("imker-drafts:local"))), drafts);
          } else {
            await page.locator(".recorder > .primary").click();
            await page.waitForFunction(() => localStorage.getItem("imker-pwa-state-v1"));
            const notes = await page.evaluate(() => JSON.parse(localStorage.getItem("imker-pwa-state-v1")).notes);
            assert.deepEqual(notes.map(n => [n.hiveId, n.done]), [["hive-1", "Frühe Eingabe"]]);
          }
          assert.deepEqual(errors, []);
          await context.close();
        }
      } finally {
        await browser.close();
      }
    });
  });
}

test("typed plans can be restored to the original note after saving", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const { page } = await newPage(browser);
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      const original = "Königin markiert und zwei Waben eingehängt. In drei Tagen Futter prüfen.";
      await page.locator("#done").fill(original);
      await page.locator(".recorder .primary").click();
      assert.equal(await page.locator("article > p").innerText(), "Königin markiert und zwei Waben eingehängt.");
      assert.equal(await page.locator(".note-plan p").innerText(), "In drei Tagen Futter prüfen.");
      await assertNoHorizontalOverflow(page);
      await page.getByRole("button", { name: "Отменить распределение" }).click();
      assert.equal(await page.locator("article > p").innerText(), original);
      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Журнал" }).click();
      assert.equal(await page.locator("article > p").innerText(), original);
      assert.equal(await page.locator(".note-plan").count(), 0);
    } finally {
      await browser.close();
    }
  });
});

test("dictation review keeps the notebook and controls in place", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const { page } = await newPage(browser, { viewport: { width: 390, height: 844 } }, { mockTranscription: false });
      await page.addInitScript(() => {
        localStorage.setItem("imker-language", "de");
        localStorage.setItem("imker-speech", "de");
      });
      await page.route("**/api/transcribe", route => route.fulfill({ json: {
        text: "Königin gesehen. Zwei Waben eingehängt. In drei Tagen Futter prüfen."
      } }));
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      await page.getByLabel("Arbeit per Sprache erfassen").click();
      const anchors = () => page.evaluate(() =>
        [".notebook-date", ".recorder > .primary", "#done ~ .field-footer > button"].map(selector => {
          const {x, y} = document.querySelector(selector).getBoundingClientRect();
          return [x, y];
        }));
      const before = await anchors();
      await mkdir(ARTIFACT_DIR, { recursive: true });
      await page.screenshot({path: ARTIFACT_DIR + "/record-de.png"});
      const liveTop = (await page.locator("#done").boundingBox()).y;
      await page.evaluate(() => {
        const input = document.querySelector("#done");
        const observer = new MutationObserver(() => {
          if (!input.closest(".review")) return;
          observer.disconnect();
          window.reviewStart = input.getBoundingClientRect().top;
        });
        observer.observe(document.querySelector(".recorder"), { attributes: true });
      });
      await page.getByLabel("Aufnahme beenden").click();
      await page.locator(".review").waitFor();
      assert.equal(await page.evaluate(() => window.reviewStart), liveTop);
      await page.locator("#done").evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
      assert.ok((await page.locator("#done").boundingBox()).y > liveTop);
      assert.equal(await page.locator(".review textarea").count(), 2);
      await assertNoHorizontalOverflow(page);
      await page.screenshot({path: ARTIFACT_DIR + "/review-de.png"});
      assert.deepEqual(await anchors(), before);
      assert.equal(await page.locator("#done").inputValue(), "Königin gesehen. 2 Waben eingehängt");
      assert.match(await page.locator("#next").inputValue(), /^In drei Tagen \(\d{2}\.\d{2}\.\d{4}\) Futter prüfen\.$/);
      await page.locator("#next").fill("Morgen Futter prüfen.");
      await page.reload({waitUntil:"networkidle"});
      await page.getByText("Eintrag speichern").click();
      assert.equal(await page.locator(".note-plan p").innerText(), "Morgen Futter prüfen.");
    } finally {
      await browser.close();
    }
  });
});

test("manual plans and draft pictures survive tab closure and can be discarded together", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ viewport: {width:390,height:844} });
      context.setDefaultTimeout(7500);
      let page = await context.newPage();
      const button = name => page.getByRole("button", {name,exact:true});
      const local = BASE_URL + "?local=1";
      await page.goto(local);
      await page.fill("#done","Waben geprüft");
      await button("Eintragsoptionen").click();
      await button("Nächste Durchsicht").click();
      await page.fill("#next","Futter wiegen");
      await page.locator("input[type=file][multiple]").setInputFiles("public/icon-512.png");
      await button("Foto öffnen 1").click();
      await button("Vergrößern").click();
      await page.getByRole("slider").press("End");
      assert.equal(await page.getByRole("slider").inputValue(), "5");
      assert.equal((await page.locator("dialog img").boundingBox()).width, 1950);
      await button("Schließen").click();
      await page.close();
      page = await context.newPage();
      await page.goto(local);
      await button("Foto öffnen 1").waitFor();
      assert.equal(await page.inputValue("#done"),"Waben geprüft");
      assert.equal(await page.inputValue("#next"),"Futter wiegen");
      await button("Eintragsoptionen").click();
      await button("Entwurf verwerfen").click();
      await button("Abbrechen").click();
      assert.equal(await page.inputValue("#next"),"Futter wiegen");
      await button("Eintragsoptionen").click();
      await button("Entwurf verwerfen").click();
      await button("Verwerfen").click();
      await page.reload();
      await button("Eintragsoptionen").waitFor();
      await page.waitForFunction(()=>!document.querySelector(".entry-options").disabled);
      assert.equal(await page.inputValue("#done"),"");
      assert.equal(await page.locator("#next").count(),0);
      assert.equal(await button("Foto öffnen 1").count(),0);
    } finally { await browser.close(); }
  });
});

test("restore a compacted recording with no plan after saving", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const transcript = "Hallo. Heute habe ich zwei Liter Sirup gegeben.";
      const { page } = await newPage(browser, IPHONE_14_PRO, { transcript });
      await page.addInitScript(() => localStorage.setItem("imker-language", "de"));
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      await page.getByLabel("Arbeit per Sprache erfassen").click();
      await page.getByLabel("Aufnahme beenden").click();
      await waitForValue(page.locator("#done"), /^2 l Sirup gegeben$/);
      await page.locator(".recorder .primary").click();
      await page.getByRole("button", { name: "Originaltext wiederherstellen" }).click();
      assert.equal(await page.locator("article > p").innerText(), transcript);
      assert.equal(await page.locator(".note-plan").count(), 0);
      await assertNoHorizontalOverflow(page);
    } finally {
      await browser.close();
    }
  });
});

test("Russian inspection keeps corrections and resolved dates after saving and reopening", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const transcript = "Три дня назад я дал два, нет, три литра сиропа. В следующую пятницу хочу проверить корм. Через четырнадцать дней осмотреть улей.";
      const { page } = await newPage(browser, { ...IPHONE_14_PRO, timezoneId: "Europe/Berlin" }, { transcript });
      await page.clock.setFixedTime(new Date("2026-12-18T12:00:00+01:00"));
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      await page.getByLabel("Записать выполненную работу голосом").click();
      await page.getByLabel("Завершить запись").click();
      const done = "Три дня назад (15.12.2026) дал 3 л сиропа";
      const next = "В следующую пятницу (25.12.2026) проверить корм. Через четырнадцать дней (01.01.2027) осмотреть улей.";
      await page.locator(".review #next").waitFor();
      assert.equal(await page.locator("#done").inputValue(), done);
      assert.equal(await page.locator("#next").inputValue(), next);
      await assertNoHorizontalOverflow(page);
      await mkdir(ARTIFACT_DIR, { recursive: true });
      await page.screenshot({path: ARTIFACT_DIR + "/ru-inspection-dates.png"});
      await page.getByRole("button", { name: "Сохранить запись", exact: true }).click();
      await page.locator("article").filter({ hasText: done }).waitFor();
      await page.clock.setFixedTime(new Date("2026-12-21T12:00:00+01:00"));
      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Журнал" }).click();
      assert.equal(await page.locator("article > p").innerText(), done);
      assert.equal(await page.locator(".note-plan p").innerText(), next);
    } finally {
      await browser.close();
    }
  });
});

test("earlier plans show their target day and remain searchable without changing the note", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 375, height: 812 }, timezoneId: "Europe/Berlin" });
      page.setDefaultTimeout(6000);
      await page.clock.setFixedTime(new Date("2026-12-19T12:00:00+01:00"));
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      const stored = JSON.stringify({ hives: [{ id: "1", name: "1" }], notes: [
        { id: "1", hiveId: "1", done: "Drei Kilogramm Zucker", next: "Morgen Futter prüfen.", createdAt: "2026-12-18T13:00:00Z" },
        { id: "2", hiveId: "1", done: "13 kg Zucker", next: "", createdAt: "2026-12-16T13:00:00Z" },
      ] });
      await page.evaluate(data => localStorage.setItem("imker-pwa-state-v1", data), stored);
      await page.reload({ waitUntil: "networkidle" });
      assert.equal(await page.locator(".last-plan span").innerText(), "Heute (19.12.2026) Futter prüfen.");
      await assertNoHorizontalOverflow(page);
      await mkdir(ARTIFACT_DIR, { recursive: true });
      await page.screenshot({path: ARTIFACT_DIR + "/plan-today.png"});
      assert.match(await page.locator(".notebook-date").innerText(), /Samstag, 19. Dezember/);
      await page.getByRole("button", { name: "Journal", exact: true }).click();
      await page.getByRole("button", { name: "Einträge durchsuchen" }).click();
      for (const q of ["3 kg", "19.12.2026", "heute"]) {
        await page.getByRole("searchbox").fill(q);
        assert.equal(await page.locator("article").count(), 1);
        assert.equal(await page.locator(".note-plan .plan-dates").innerText(), "19.12.2026");
      }
      await page.screenshot({path: ARTIFACT_DIR + "/search-today.png"});
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("imker-pwa-state-v1")).notes), JSON.parse(stored).notes);
    } finally {
      await browser.close();
    }
  });
});
