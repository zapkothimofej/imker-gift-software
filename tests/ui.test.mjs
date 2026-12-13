import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import test from "node:test";
import { chromium, devices } from "@playwright/test";

const PORT = 3210;
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:${PORT}`;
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
    permissions: ["microphone"],
    reducedMotion: "reduce"
  });

  await context.addInitScript(
    ({ mockMediaRecorder, mockTranscription }) => {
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

      await assert.equal(await page.locator("h1").textContent(), "Диктовка");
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

      await page.keyboard.press("Tab");
      const focusedTag = await page.evaluate(() => document.activeElement?.tagName);
      assert.match(focusedTag ?? "", /BUTTON|INPUT|TEXTAREA/);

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

      for (const label of ["Диктовка", "Журнал", "Пасека"]) {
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
      await tap("Диктовка");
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
      await page.getByRole("button", { name: "Диктовка" }).click();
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
      await page.getByRole("alert").waitFor();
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
