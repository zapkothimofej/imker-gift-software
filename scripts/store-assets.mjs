// Offline print layout. The originals are real native captures, never reconstructed UI.
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { mkdir, readFile, stat } from "node:fs/promises";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../docs/store/", import.meta.url));
const asset = async (path, type) =>
  "data:" + type + ";base64," + (await readFile(new URL("../" + path, import.meta.url))).toString("base64");
const meadow = await asset("public/bienenwiese.webp", "image/webp");
const mark = await asset("public/apiary.svg", "image/svg+xml");

const latin = await asset("app/fonts/vollkorn-latin.woff2", "font/woff2");
const cyrillic = await asset("app/fonts/vollkorn-cyrillic.woff2", "font/woff2");
const pages = [
  ["journal", ["Was war beim", "letzten Mal?"], ["Что было", "в прошлый раз?"]],
  ["durchsicht", ["Notizen einfach", "diktieren."], ["Заметки", "под диктовку."]],
  ["voelker", ["Alle Völker", "im Blick."], ["Вся пасека", "перед глазами."]],
];
// Coordinates in a 200-unit-wide native screenshot. Never stretch a capture.
const crops = {
  ios: { journal:[35], durchsicht:[123,376], voelker:[35,234] },
  android: { journal:[16], durchsicht:[101,396], voelker:[16,209] },
};

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.route(/^https?:/, route => route.abort());
  for (const os of ["ios", "android"]) for (const lang of ["de","ru"]) {
    const apple = os === "ios", ru = lang === "ru";
    const [width,height] = apple ? [1320,2868] : [1440,2560];
    const target = root + os + "/" + lang + "/";
    await mkdir(target, {recursive:true});
    await page.setViewportSize({width,height});
    for (const [index, [name,de,rs]] of pages.entries()) {
      const [first, last] = ru ? rs : de;
      const shot = await asset("docs/store/"+os+(ru?"/original-ru/":"/")+name+".png","image/png");
      const [start,end] = crops[os][name];
      const journal = name === "journal", voice = name === "durchsicht";
      // The expanded Russian reminder uses one less line in both apps.
      const top = start - (ru && voice ? (apple ? 9 : 11) : 0);
      const shotWidth = Math.round(width * (voice ? (apple ? .91 : .77) : .90));
      const shotHeight = journal ? height : Math.round((end-top)*shotWidth/200);
      await page.setContent(`<!doctype html><html lang="${lang}"><style>
        @font-face{font-family:Book;src:url(${latin});font-weight:400 900}
        @font-face{font-family:Book;src:url(${cyrillic});font-weight:400 900;unicode-range:U+0400-052F}
        *{box-sizing:border-box}
        body{margin:0;overflow:hidden;text-align:center;position:relative;width:100vw;height:100vh;
          --ink:#352510;--accent:#92500d;color:var(--ink);background:#fff6e5}
        .journal{--ink:#fffaed;--accent:#ffcf77;background:radial-gradient(ellipse at 30% 0%,#384d39,#172f26 58%,#11291f)}
        .durchsicht{background:radial-gradient(ellipse at 50% 30%,#ffedbc,#ffda85 68%,#efb456)}
        .voelker{--ink:#1d392c;--accent:#58633b}
        header{height:5.7vw;display:flex;align-items:center;justify-content:center;gap:1.2vw;position:absolute;top:5.5vh;width:100%;font:590 3.9vw/1 Book;letter-spacing:-.045em}
        header img{height:5.3vw}
        h1{position:absolute;margin:0;top:12.5vh;width:100%;font:550 13.1vw/.99 Book;letter-spacing:-.066em}
        h1 span{display:block;width:max-content;margin:auto;white-space:nowrap}
        h1 span+span{color:var(--accent);font-style:italic;font-weight:510;padding-right:1.1vw}
        .screen{position:absolute;left:50%;transform:translateX(-50%);overflow:hidden;
          width:${shotWidth}px;height:${shotHeight}px;border-radius:5.4vw;background:#faf7ef;
          box-shadow:0 2.8vw 6vw #231b0e26,0 .4vw 1vw #231b0e12,0 0 0 1px #46361b0d}
        .screen img{display:block;width:100%;position:relative;top:-${top*shotWidth/200}px}
        .journal .screen{top:31vh;box-shadow:0 3vw 7vw #030f0a66}
        .durchsicht .screen{top:31vh}
        .durchsicht h1{font-size:12vw}
        .voelker .screen{top:31vh}
        .land{position:absolute;bottom:0;left:0;width:100%;height:${apple?33:31}vh;object-fit:cover;object-position:8% bottom;mask-image:linear-gradient(transparent,black 28%)}
        .voelker h1{font-size:12vw}
        .journal h1{font-size:13.6vw}
        .durchsicht:before{content:"";position:absolute;inset:23% -20% -10%;background:repeating-radial-gradient(circle at 50% 63%,transparent 0 5.2vw,#fff9e150 5.24vw 5.38vw);mask-image:linear-gradient(transparent,#000 58%)}
        .durchsicht .screen{box-shadow:0 3vw 7vw #87440930,0 .6vw 1.4vw #87440919}
        .voelker .screen{box-shadow:0 2.5vw 5vw #39250d20,0 .3vw 1vw #39250d0b}
      </style><body class="${name}">
      ${index===2?`<img class="land" src="${meadow}">`:""}
      <header><img src="${mark}">${ru?"Дневник пчеловода":"Imker Logbuch"}</header>
      <h1><span>${first}</span><span>${last}</span></h1>
      <div class="screen"><img src="${shot}"></div></body></html>`);
      await page.evaluate(async () => {
        await Promise.all([...document.images].map(img=>img.decode()));
        await document.fonts.ready;
        const h = document.querySelector("h1");
        const longest = Math.max(...[...h.children].map(c=>c.offsetWidth));
        const room = document.querySelector(".screen").getBoundingClientRect().top - h.offsetTop - innerHeight*.035;
        const scale = Math.min(1, innerWidth*.88/longest, room/h.offsetHeight);
        h.style.fontSize = parseFloat(getComputedStyle(h).fontSize)*scale+"px";
        const panel = document.querySelector(".screen").getBoundingClientRect();
        if (panel.left < 0 || (panel.bottom > innerHeight && !document.body.classList.contains("journal"))) throw Error("Panel clipped");
        if (h.getBoundingClientRect().bottom > document.querySelector(".screen").getBoundingClientRect().top) throw Error("Title overlap");
      });
      await page.screenshot({path:target+(index+1)+"-"+name+".jpg", type:"jpeg",quality:97});
    }
  }
} finally { await browser.close(); }
for (const lang of ["de","ru"]) {
  await sharp("public/logbuch-"+lang+".png").resize(1024,500,{fit:"cover"}).removeAlpha().png().toFile(root+"android/feature-"+lang+".png");
}
await sharp("ios/App/Assets.xcassets/AppIcon.appiconset/Icon.png").resize(512).ensureAlpha().png().toFile(root+"android/icon.png");

async function verify(file, width, height) {
  const img = await sharp(root + file).metadata();
  assert.equal(img.width, width, file);
  assert.equal(img.height, height, file);
  assert.equal(img.hasAlpha, file === "android/icon.png", file);
  if (file === "android/icon.png") {
    assert.equal(img.channels, 4);
    assert.equal(img.depth, "uchar");
    assert.ok((await stat(root + file)).size <= 1024 * 1024);
  }
}
for (const lang of ["de", "ru"]) {
  await verify("android/feature-" + lang + ".png", 1024, 500);
  for (const [index, [name]] of pages.entries()) {
    const file = "/" + lang + "/" + (index+1) + "-" + name + ".jpg";
    await verify("ios" + file, 1320, 2868);
    await verify("android" + file, 1440, 2560);
  }
}
await verify("android/icon.png", 512, 512);
console.log("12 screenshots, two feature graphics and the Play icon verified.");
