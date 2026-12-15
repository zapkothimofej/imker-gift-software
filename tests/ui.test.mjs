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

async function newPage(browser, profile = IPHONE_14_PRO, options = {}) {
  const { mockMediaRecorder = true, mockTranscription = true } = options;
  const context = await browser.newContext({
    ...profile,
    permissions: browser.browserType() === webkit ? [] : ["microphone"],
    reducedMotion: "reduce"
  });

  await context.addInitScript(
    ({ mockMediaRecorder, mockTranscription }) => {
      if (!localStorage.getItem("imker-language")) localStorage.setItem("imker-language", "ru");
      if (!localStorage.getItem("imker-speech")) localStorage.setItem("imker-speech", "ru");
      const originalFetch = window.fetch.bind(window);

      window.fetch = (input, init) => {
        const url = typeof input === "string" ? input : input instanceof Request ? input.url : String(input);
        if (mockTranscription && url.includes("/api/transcribe")) {
          return Promise.resolve(
            new Response(JSON.stringify({ text: "матка есть" }), {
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
    { mockMediaRecorder, mockTranscription }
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

      await page.getByLabel("Следующий осмотр").click();
      await page.getByRole("button", { name: "Диктовать" }).click();
      await page.getByRole("button", { name: "Остановить" }).click();
      const nextTextarea = page
        .locator(".entry-field")
        .filter({ hasText: "Следующий осмотр" })
        .locator("textarea");
      await waitForValue(nextTextarea, /матка есть/);
      await assert.equal(await page.getByRole("button", { name: "Сохранить запись" }).isEnabled(), true);
      await page.getByRole("button", { name: "Сохранить запись" }).scrollIntoViewIfNeeded();
      await assertInViewport(page.getByRole("button", { name: "Сохранить запись" }));
      await assertNotCoveredByBottomNav(page.getByRole("button", { name: "Сохранить запись" }));

      await page.getByLabel("Сделано").fill("Осмотрел рамки");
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

      await assert.equal(await page.getByRole("heading", { name: "Улей 9" }).isVisible(), true);

      await page.getByRole("button", { name: "Новый улей" }).click();
      await page.getByLabel("Название нового улья").fill("9");
      await page.getByRole("button", { name: "Добавить" }).click();
      await assert.equal(await page.getByText("Улей с таким номером уже есть.").isVisible(), true);

      await page.getByRole("button", { name: "Закрыть" }).click();
      await page.getByRole("button", { name: "Управление ульем" }).click();
      await page.getByRole("button", { name: "Переименовать" }).click();
      await waitForValue(page.getByLabel("Переименовать выбранный улей"), /^9$/);
      await page.getByLabel("Переименовать выбранный улей").fill("Северный участок пасеки 9");
      await page.getByRole("button", { name: "Сохранить" }).click();
      await page.getByRole("heading", { name: "Улей Северный участок пасеки 9" }).waitFor();
      await assertNoWrappedHiveTiles(page);
      await assertNoHorizontalOverflow(page);

      await page.getByRole("button", { name: "Управление ульем" }).click();
      await page.getByRole("button", { name: "Удалить улей" }).click();
      await page.getByRole("dialog", { name: /Удалить улей Северный участок пасеки 9/ }).waitFor();
      await page.getByRole("button", { name: "Отмена" }).click();
      await assert.equal(
        await page.getByRole("button", { name: "Улей Северный участок пасеки 9", exact: true }).isVisible(),
        true
      );

      // The nested confirmation should restore the managing button. The
      // language selector is the next control in normal tab order.
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Управление ульем");
      await page.keyboard.press("Tab");
      assert.equal(await page.getByRole("combobox", { name: "Язык / Sprache" }).evaluate(
        element => element === document.activeElement
      ), true);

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

      for (const label of ["Осмотр", "Журнал", "Пасека"]) {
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
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      await page.evaluate(() => localStorage.clear());
      await page.reload({ waitUntil: "networkidle" });

      await page.getByRole("button", { name: "Диктовать" }).click();
      await assert.equal(
        await page
          .getByText("Запись голоса не поддерживается в этом браузере. Используйте текстовое поле.")
          .isVisible(),
        true
      );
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
      await page.getByRole("button", { name: "Управление ульем" }).click();
      await page.getByRole("button", { name: "Удалить улей" }).click();
      await assert.equal(await page.getByText("Нельзя удалить последний улей.").isVisible(), true);
      await page.getByRole("button", { name: "Закрыть" }).click();
      await assert.equal(await page.getByRole("button", { name: "Улей 1", exact: true }).isVisible(), true);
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
  const smallTargets = await page.locator("button, input, select, textarea").evaluateAll((elements) =>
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

async function assertNoWrappedHiveTiles(page) {
  const wrappingTiles = await page.locator("[data-hive-id] button span:first-child").evaluateAll((labels) =>
    labels
      .map((label) => {
        const style = window.getComputedStyle(label);
        return {
          label: label.textContent?.trim(),
          overflow: style.overflow,
          textOverflow: style.textOverflow,
          whiteSpace: style.whiteSpace
        };
      })
      .filter(
        (button) =>
          button.whiteSpace !== "nowrap" ||
          button.overflow === "visible" ||
          button.textOverflow !== "ellipsis"
      )
  );

  assert.deepEqual(wrappingTiles, []);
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
      const edit = page.getByRole("button", { name: /Изменить запись/ }).last();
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
      await tap("Диктовать план осмотра");
      await page.getByRole("button", { name: /Остановить/ }).click();
      await waitForValue(page.getByLabel("Следующий осмотр"), /Корм матка есть/);
      await page.screenshot({ path: ARTIFACT_DIR + "/edit.png" });
      await tap("Сохранить изменения");
      await page.getByText("Сохранено").waitFor();
      const expected = structuredClone(original);
      expected.notes[2].done = "Новая заметка";
      expected.notes[2].next = "Корм матка есть";
      assert.deepEqual(JSON.parse(await read()), expected);
      await tap("Осмотр");
      assert.equal(await page.getByLabel("Сделано").inputValue(), "Черновик");
      await page.reload({ waitUntil: "networkidle" });
      await tap("Журнал");
      await page.getByText("Новая заметка").waitFor();
      await tap("Пасека");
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
      const selected = page.getByRole("button", { name: "Улей Северный сад", exact: true });
      assert.equal(await selected.getAttribute("aria-pressed"), "true");
      const tile = await selected.evaluate(button => {
        const name = button.querySelector("span").getBoundingClientRect();
        const tick = button.querySelector("svg").getBoundingClientRect();
        const count = document.getElementById(button.getAttribute("aria-describedby"));
        const line = count.getBoundingClientRect();
        return {
          text: count.textContent,
          clipped: count.scrollWidth > count.clientWidth || tick.bottom > line.top,
          offset: (tick.top + tick.bottom - name.top - name.bottom) / 2,
          clickable: button.contains(document.elementFromPoint(line.left + 5, line.top + line.height / 2)),
        };
      });
      assert.equal(tile.text, "205 записей");
      assert.ok(Math.abs(tile.offset) <= 2 && !tile.clipped && tile.clickable, JSON.stringify(tile));
      await tap("Порядок");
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
              source.connect(output);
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
        return route.fulfill({ json: { text: "Запасной текст" } });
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
            socket.send(JSON.stringify({ message_type: "committed_transcript", text: "Проверил рамки." }));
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
      const field = page.getByLabel("Следующий осмотр");
      await field.fill("Завтра");
      const dictate = page.getByRole("button", { name: /Диктовать/ });
      const stop = page.getByRole("button", { name: /Остановить/ });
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
      assert.equal(await page.getByLabel("Сделано").inputValue(), "");
      assert.ok(await page.getByText("Сохранить запись").isDisabled());
      await stop.click();
      await waitForValue(field, /^Завтра Проверил рамки\.$/);
      assert.equal(batch, 0);
      await dictate.click();
      await page.getByText("Текст появится после остановки").waitFor();
      await stop.click();
      await waitForValue(field, /^Завтра Проверил рамки\. Запасной текст$/);
      assert.equal(batch, 1);
      assert.equal(await field.isEditable(), true);
      await page.getByRole("button", { name: "Пасека" }).click();
      await page.getByLabel("Язык диктовки").selectOption("de");
      await page.getByRole("button", { name: "Осмотр" }).click();
      await dictate.click();
      await page.getByText("Текст появится после остановки").waitFor();
      await stop.click();
      await waitForValue(page.getByLabel("Сделано"), /Запасной текст/);
      assert.equal(batch, 2);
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
          : route.fulfill({ json: { translation: "Königin vorhanden" } });
      });
      const click = (name) => page.getByRole("button", { name, exact: true }).click();
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      await click("Пасека");
      await page.getByLabel("Язык / Sprache").selectOption("de");
      assert.equal(await page.getByLabel("Diktiersprache").inputValue(), "ru");
      await assertNoHorizontalOverflow(page);
      await page.getByLabel("Diktiersprache").scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.screenshot({ path: ARTIFACT_DIR + "/languages-de.png" });
      await page.reload({ waitUntil: "networkidle" });
      assert.equal(await page.locator("html").getAttribute("lang"), "de");
      await click("Diktieren");
      await page.getByRole("button", { name: /Stoppen/ }).click();
      const field = page.getByLabel("Erledigt");
      await waitForValue(field, /матка есть/);
      await click("Auf Deutsch übersetzen");
      assert.equal(sent.length, 0);
      await click("Übersetzen");
      await page.getByRole("alert").filter({ hasText: "Übersetzung nicht verfügbar" }).waitFor();
      assert.equal(await field.inputValue(), "матка есть");
      await click("Auf Deutsch übersetzen");
      await click("Übersetzen");
      await page.getByText("Königin vorhanden").waitFor();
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
      await click("Völker");
      await page.getByLabel("Diktiersprache").selectOption("de");
      await page.getByLabel("Sprache / Язык").selectOption("ru");
      await page.reload({ waitUntil: "networkidle" });
      await click("Пасека");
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
      assert.equal(await page.getByLabel("Diktiersprache").inputValue(), "de");
      await page.getByLabel("Sprache / Язык").selectOption("ru");
      await page.reload();
      await page.getByRole("button", { name: "Пасека" }).click();
      assert.equal(await page.title(), "Дневник пчеловода");
      assert.equal(await page.locator('meta[name="apple-mobile-web-app-title"]').getAttribute("content"), "Дневник пчеловода");
      assert.equal(await page.locator('link[rel="manifest"]').getAttribute("href"), "/manifest.ru.webmanifest");
      await page.getByLabel("Язык / Sprache").selectOption("de");
      await page.reload();
      await page.getByRole("button", { name: "Völker" }).click();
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
      await click(/Eintrag löschen vom/);
      await click("Abbrechen");
      await page.getByText("Testdurchsicht").waitFor();
      await click(/Eintrag löschen vom/);
      await click("In den Papierkorb");
      await page.getByText("Alle Einträge im Papierkorb").waitFor();
      assert.equal(await page.getByText("Noch keine Einträge").count(), 0);
      await page.reload();
      await click("Journal");
      await click("Papierkorb (1)");
      await page.getByText("Testdurchsicht").waitFor();
      await click("Wiederherstellen");
      await click(/Eintrag bearbeiten vom/);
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

test("inspection keeps the plan per hive, fits landscape and reacts to a software keyboard", async () => {
  await withServer(async () => {
    const browser = await chromium.launch();
    try {
      const { page } = await newPage(browser, IPHONE_14_PRO);
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      const plan = "Futtervorrat " + "kontrollieren ".repeat(20).trim();
      await page.locator("#next").fill(plan);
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
      const next = page.locator("#next");
      await next.focus();
      await page.evaluate(() => {
        Object.defineProperty(visualViewport, "height", { configurable: true, value: 330 });
        visualViewport.dispatchEvent(new Event("resize"));
      });
      await page.waitForFunction(() => document.querySelector("#next").getBoundingClientRect().bottom <= 330);
      assert.equal(await page.locator(".bottom-nav").isVisible(), false);
      await page.evaluate(() => {
        delete visualViewport.height;
        document.activeElement.blur();
        window.scrollTo(0, 0);
      });
      for (const [width, height] of [[320,568],[375,667],[390,844],[844,390],[1440,900]]) {
        await page.setViewportSize({ width, height });
        await assertNoHorizontalOverflow(page);
        await assertNotCoveredByBottomNav(page.locator(".recorder .primary"));
        const first = await page.locator("#done").boundingBox();
        const second = await next.boundingBox();
        assert.equal(first.y === second.y, width >= 760);
      }
    } finally {
      await browser.close();
    }
  });
});

for (const engine of [chromium, webkit]) {
  test(engine.name() + " touch controls record into the tapped field and keep sheets in view", async () => {
    await withServer(async () => {
      const browser = await engine.launch();
      try {
        const { page } = await newPage(browser);
        page.setDefaultTimeout(4500);
        await page.goto(BASE_URL, { waitUntil: "networkidle" });
        await assertTouchTargets(page);
        if (engine === chromium) {
          // Simulate Android resizing the layout viewport, including a direct field switch.
          await page.locator("#done").tap();
          await page.setViewportSize({ width: 393, height: 430 });
          await page.waitForSelector("html[data-keyboard]");
          await page.locator("#next").tap();
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          assert.equal(await page.locator(".bottom-nav").isVisible(), false);
          await page.setViewportSize(IPHONE_14_PRO.viewport);
          await page.locator("#next").blur();
          await page.locator(".bottom-nav").waitFor();
        }
        const mics = page.locator(".field-mic");
        for (const index of [1, 0]) {
          await mics.nth(index).tap();
          await page.locator(".recording").waitFor();
          assert.equal(await page.evaluate(() => document.activeElement.tagName === "TEXTAREA"), false);
          await mics.nth(index).tap();
          await waitForValue(page.locator("textarea").nth(index), /^матка есть$/);
          if (index === 1) assert.equal(await page.locator("#done").inputValue(), "");
        }
        await page.locator(".recorder .primary").tap();
        await page.locator("article").waitFor();
        assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY), "none");
        await page.locator(".bottom-nav button").last().tap();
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
        await page.goto(BASE_URL, { waitUntil: "networkidle" });
        await page.locator("#done").fill("Kontrolle\n".repeat(35));
        const result = await page.evaluate(async () => {
          const waitFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
          const resize = height => {
            Object.defineProperty(visualViewport, "height", { configurable: true, value: height });
            visualViewport.dispatchEvent(new Event("resize"));
          };
          const geometry = () => ["#done", "#next", ".record-button", ".recorder .primary"].map(selector => {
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
      await page.fill("#next", "Проверить кормовой запас и осмотреть крайние рамки.");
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
        for (const [width, height] of [[320,568], [640,360], [390,844], [1440,900]]) {
          await page.setViewportSize({ width, height });
          const layout = await page.evaluate(async () => {
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            const box = selector => document.querySelector(selector)?.getBoundingClientRect();
            const mic = box(".record-button i");
            const save = box(".recorder > .primary");
            const status = box(".live-status");
            const nav = box(".bottom-nav");
            const sideBySide = box("#done").top === box("#next").top;
            return {
              center: [mic.x + mic.width / 2, mic.y + mic.height / 2],
              gap: nav.top - Math.max(save.bottom, status?.bottom || 0),
              overlap: !sideBySide && status && status.bottom > save.top,
              offset: sideBySide ? (save.top + save.bottom - mic.top - mic.bottom) / 2 : 0,
            };
          });
          assert.ok(layout.gap >= 4 && !layout.overlap && Math.abs(layout.offset) <= 2,
            JSON.stringify({ width, height, ...layout }));
          points.push(layout.center);
        }
        return points;
      };
      const idle = await controls();
      await page.locator(".record-button").click();
      await page.waitForSelector(".cancel-recording");
      assert.deepEqual(await controls(), idle);
      await page.evaluate(() => window.allowMic());
      await page.waitForSelector(".recording");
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
      await page.getByText("Honigraum aufgesetzt.", {exact:true}).waitFor();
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
      await page.fill("#next","Rähmchen prüfen");
      await page.reload();
      await page.waitForSelector("#next");
      assert.equal(await page.locator(".picker select").inputValue(),"hive-3");
      assert.equal(await page.locator("#done").inputValue(),"");
      assert.equal(await page.locator("#next").inputValue(),"Rähmchen prüfen");
      assert.equal(await page.evaluate(()=>localStorage.getItem("imker-pwa-state-v1")),null);
      await page.locator("#next").press("Control+Enter");
      await page.waitForSelector("article");
      await page.reload();
      await page.waitForSelector("#next");
      assert.equal(await page.locator("#next").inputValue(),"");
      await page.selectOption(".picker select","hive-1");
      assert.equal(await page.locator("#done").inputValue(),"Wiese");
      const data=await page.evaluate(()=>JSON.parse(localStorage.getItem("imker-pwa-state-v1")));
      assert.equal(data.notes.length,1);
      assert.equal(data.notes[0].hiveId,"hive-3");
      assert.equal(data.notes[0].done,"");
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
      const search=page.getByRole("searchbox");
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
      await page.locator(".record-button").click();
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
      await page.getByRole("heading",{name:"Ваши данные в дневнике"}).waitFor();
      await page.locator("select").selectOption("de");
      await page.getByRole("heading",{name:"Sicherung und Löschung"}).waitFor();
      assert.equal(await page.locator("a[href^='mailto:']").getAttribute("href"),"mailto:imkerlogbuch@gmail.com");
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
      const confirm=page.getByRole("button",{name:"Hinzufügen"});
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
      const selected=page.getByRole("button",{name:"Volk Obstgarten",exact:true});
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
          const hives = [{ id: "one", name: "3" }];
          const notes = Array.from({ length: 142 }, (_, i) => ({
            id: String(i), hiveId: "one", createdAt: new Date(1730000000000 - i * 3600000).toISOString(),
            done: i === 141 ? "Königin gesucht" : "Honigraum " + i, next: "",
          }));
          localStorage.setItem("imker-pwa-state-v1", JSON.stringify({ hives, notes }));
        });
        await page.reload();
        await page.getByRole("button", { name: "Journal", exact: true }).click();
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
