import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

// Render the live wordmark, lettering and illustrations from a static build.
// No server or network is required. The covers are only for link previews.
const url = async (path, type) =>
  "data:" + type + ";base64," + (await readFile(path)).toString("base64");
const hive = await url("public/apiary.svg", "image/svg+xml");
const bee = await url("public/bee.svg", "image/svg+xml");
const meadow = await url("public/bienenwiese.webp", "image/webp");
const latin = await url("app/fonts/vollkorn-latin.woff2", "font/woff2");
const cyrillic = await url("app/fonts/vollkorn-cyrillic.woff2", "font/woff2");
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.route(/^https?:\/\//, route => route.abort());
  for (const [language, file] of [["de", "index"], ["ru", "ru"]]) {
    const source = await readFile(".next/server/app/" + file + ".html", "utf8");
    await page.setContent(`<!doctype html><html lang="${language}">
      <style>
        @font-face { font-family: Vollkorn; src: url(${latin}); font-weight: 640; }
        @font-face { font-family: Vollkorn; src: url(${cyrillic}); font-weight: 640; unicode-range: U+0400-045F, U+2116; }
        body { margin: 0; color: #392616; background: #fff6e5; font: 640 34px/1 Vollkorn; text-align: center; letter-spacing: -.05em; }
        .meadow { position: absolute; z-index: -1; width: 100%; left: 0; bottom: 0; mask-image: linear-gradient(transparent, black 23%), radial-gradient(ellipse 48% 58% at 50% 0, transparent 70%, black 90%); mask-composite: intersect; }
        header { padding-top: 37px; display: flex; align-items: center; justify-content: center; gap: 8px; }
        header img { width: 82px; margin-top: -6px; }
        h1 { font: 640 99px/1.03 Vollkorn; letter-spacing: -.05em; margin: 39px 0 0; }
        h1 > span { display: block; width: 5.7em; color: #a44c0b; margin: -.06em auto 0; position: relative; transform: rotate(-3.5deg); }
        h1 > span > span { display: none; }
        svg { display: block; width: 100%; overflow: visible; }
        svg + svg { position: absolute; width: 34%; left: 103%; bottom: 21%; color: #a1692b; }
      </style><body><img class="meadow" src="${meadow}"><header><img src="${hive}"></header></body></html>`);
    await page.evaluate(async ({ source, bee }) => {
      const doc = new DOMParser().parseFromString(source, "text/html");
      const title = doc.querySelector("main h1");
      document.querySelector("header").append(doc.querySelector(".brand span").textContent);
      title.querySelector("image").setAttribute("href", bee);
      document.body.append(title);
      await Promise.all([...document.images].map(img => img.decode()));
      await document.fonts.ready;
    }, { source, bee });
    await page.screenshot({ path: "public/logbuch-" + language + ".png" });
  }
} finally {
  await browser.close();
}
