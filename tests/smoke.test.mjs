import { access, readFile } from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";

const requiredFiles = [
  "README.md",
  "app/page.tsx",
  "app/components/hive-selector.tsx",
  "app/api/transcribe/route.ts",
  "docs/QUESTIONS.md",
  "docs/ANSWER-TEMPLATE.md",
  "docs/PRD-DRAFT.md",
  "docs/DECISIONS.md",
  "docs/GIFT-HANDOVER.md",
  "public/manifest.webmanifest",
  "public/sw.js",
  "public/icon-192.png",
  "public/icon-512.png",
  "public/apple-touch-icon.png"
];

test("project scaffold files exist", async () => {
  await Promise.all(requiredFiles.map((file) => access(file)));
});

test("questions document contains at least 50 questions", async () => {
  const content = await readFile("docs/QUESTIONS.md", "utf8");
  const questionCount = content
    .split("\n")
    .filter((line) => /^\d+\.\s/.test(line.trim())).length;

  assert.ok(questionCount >= 50, `Expected at least 50 questions, got ${questionCount}`);
});

test("pwa is configured for German by default", async () => {
  const manifest = JSON.parse(await readFile("public/manifest.webmanifest", "utf8"));
  const page = await readFile("app/components/journal-app.tsx", "utf8");
  const layout = await readFile("app/layout.tsx", "utf8");

  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/app/cloud");
  assert.equal(manifest.id, "/");
  assert.equal(manifest.lang, "de");
  assert.deepEqual(
    manifest.icons.map((icon) => icon.src),
    ["/icon.svg", "/icon-192.png", "/icon-512.png"]
  );
  assert.match(layout, /apple-touch-icon\.png/);
  assert.match(layout, /appleWebApp/);
  assert.match(page, /Записать выполненную работу голосом/);
  assert.match(page, /Записать план голосом/);
  assert.match(page, /Сделано/);
  assert.match(page, /Следующий осмотр/);
});

test("gift handover documents final phone checks", async () => {
  const handover = await readFile("docs/GIFT-HANDOVER.md", "utf8");

  assert.match(handover, /ELEVENLABS_API_KEY/);
  assert.match(handover, /Home-Bildschirm/);
  assert.match(handover, /Mikrofon/);
  assert.match(handover, /Safari-Website-Daten/);
});

test("hive management prevents duplicates and supports deletion", async () => {
  const hook = await readFile("app/hooks/use-hive-manager.ts", "utf8");
  const selector = await readFile("app/components/hive-selector.tsx", "utf8");

  assert.match(hook, /alreadyExists/);
  assert.match(hook, /Улей с таким номером уже есть/);
  assert.match(hook, /function removeHive/);
  assert.match(hook, /function renameHive/);
  assert.match(hook, /function reorderHive/);
  assert.match(selector, /Восстановить улей не\s+получится/);
  assert.match(selector, /manager\.reorderHive/);
  assert.match(selector, /Удалить улей/);
  assert.match(selector, /Переименовать/);
  assert.match(selector, /onPointerDown/);
  assert.match(selector, /data-hive-id/);
  assert.doesNotMatch(selector, /Раньше/);
  assert.doesNotMatch(selector, /Позже/);
  assert.match(hook, /Нельзя удалить последний улей/);
});

test("transcription route proxies ElevenLabs without exposing a fixed key", async () => {
  const route = (await readFile("app/api/transcribe/route.ts", "utf8")) +
    (await readFile("app/lib/recognize.ts", "utf8"));

  assert.match(route, /ELEVENLABS_API_KEY/);
  assert.match(route, /scribe_v2/);
  assert.match(route, /language_code/);
  assert.match(route, /request\.formData\(\)\.catch/);
  assert.match(route, /Неверный формат аудиозапроса/);
  assert.doesNotMatch(route, /sk_[A-Za-z0-9]/);
});

test("installed app names match on web, Android and iOS", async () => {
  const config = JSON.parse(await readFile("mobile/app.json", "utf8")).expo;
  assert.equal(config.name, "Imker Logbuch");
  for (const [lang, name] of [["de", "Imker Logbuch"], ["ru", "Дневник пчеловода"]]) {
    const native = JSON.parse(await readFile("mobile/" + config.locales[lang], "utf8"));
    const manifest = JSON.parse(await readFile(lang === "de" ? "public/manifest.webmanifest" : "public/manifest.ru.webmanifest", "utf8"));
    assert.equal(native.android.app_name, name);
    assert.equal(native.ios.CFBundleDisplayName, name);
    assert.equal(manifest.name, name);
    assert.equal(manifest.short_name, name);
    assert.equal(manifest.lang, lang);
    assert.equal(manifest.id, "/");
  }
});

test("the hive artwork is shared by the website, installed app and native launchers", async () => {
  const config = JSON.parse(await readFile("mobile/app.json", "utf8")).expo;
  const hive = await readFile("public/apiary.svg", "utf8");
  const icon = await readFile("public/icon.svg", "utf8");
  assert.ok(icon.includes(hive.slice(hive.indexOf(">") + 1, hive.lastIndexOf("</svg>"))));
  const artwork = await readFile("mobile/src/ApiaryArt.tsx", "utf8");
  assert.ok(artwork.includes(hive.trim()));
  for (const [file, size] of [
    ["public/apple-touch-icon.png", 180], ["public/icon-192.png", 192],
    ["public/icon-512.png", 512], ["mobile/" + config.icon, 1024],
  ]) {
    const meta = await sharp(file).metadata();
    assert.deepEqual([meta.width, meta.height, meta.hasAlpha], [size, size, false]);
  }
  const adaptive = config.android.adaptiveIcon;
  const { data, info } = await sharp("mobile/" + adaptive.foregroundImage).raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.channels, 4);
  assert.equal(info.width, info.height);
  let radius = 0;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (!data[(y * info.width + x) * 4 + 3]) continue;
      radius = Math.max(radius, Math.hypot(x + 0.5 - info.width / 2, y + 0.5 - info.height / 2) / info.width);
    }
  }
  assert.ok(radius > 0.25 && radius <= 33 / 108, "Foreground is empty or outside Android's safe circle");
});
