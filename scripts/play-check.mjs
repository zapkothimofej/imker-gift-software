// Run from the repository root after bundleRelease. No Play credentials needed.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, stat } from "node:fs/promises";
import sharp from "sharp";

const file = "android/build/outputs/bundle/release/Imker-release.aab";
const tool = process.env.BUNDLETOOL_JAR || "android/build/play-tools/bundletool.jar";
const run = (cmd, ...args) => execFileSync(cmd, args, {encoding:"utf8", maxBuffer:16*1024*1024});
const bundle = (...args) => run("java", "-jar", tool, ...args, "--bundle=" + file);
bundle("validate");
const manifest = bundle("dump", "manifest");
const gradle = await readFile("android/build.gradle", "utf8");
for (const field of ["versionName","versionCode"]) {
  const value = gradle.match(new RegExp(field + " = '?([0-9.]+)"))[1];
  assert.ok(manifest.includes('android:' + field + '="' + value + '"'), field);
  console.log(field, value);
}
assert.match(manifest, /package="de\.zapkothimofej\.imkerjournal"/);
assert.match(manifest, /android:minSdkVersion="29"/);
assert.ok(Number(manifest.match(/android:targetSdkVersion="(\d+)"/)[1]) >= 36);
assert.doesNotMatch(manifest, /android:debuggable="true"|android.permission.(?:READ_MEDIA_|READ_EXTERNAL_STORAGE|WRITE_EXTERNAL_STORAGE|ACCESS_BACKGROUND_LOCATION|MANAGE_EXTERNAL_STORAGE)|com.google.android.gms.permission.AD_ID/);
for (const flag of ["allowBackup","usesCleartextTraffic"])
  assert.ok(manifest.includes('android:'+flag+'="false"'),flag);
assert.match(bundle("dump","config"), /PAGE_ALIGNMENT_16K/);
assert.match(run("jarsigner", "-J-Duser.language=en", "-verify", file), /jar verified\./);
const fingerprint = "8C:D6:DC:68:0C:63:EF:2B:3F:7C:21:C5:D4:92:2D:DB:B4:CD:34:3D:E6:48:20:DC:43:1E:E8:29:55:38:C0:DC";
assert.ok(run("keytool","-printcert","-jarfile",file).includes(fingerprint),"Unexpected signing certificate");
console.log("Bundle, package, permissions, 16 KB packaging and local beta certificate OK");

const root = "docs/store/android/";
async function graphic(name, width, height, alpha = false) {
  const m = await sharp(root + name).metadata();
  assert.deepEqual([m.width,m.height,m.hasAlpha,m.depth],[width,height,alpha,"uchar"],name);
  assert.ok((await stat(root + name)).size <= (alpha ? 1 : 8)*1024*1024,name);
}
await graphic("icon.png",512,512,true);
const texts = await readFile("docs/store/STORE-TEXTE.md","utf8");
for (const [lang,heading] of [["de","Deutsch"],["ru","Русский"]]) {
  const section = texts.split("## "+heading+"\n")[1].split("\n## ")[0];
  const fields = [...section.matchAll(/^\*\*[^*]+\*\*\s*([^*]+?)(?=\n\n\*\*)/gm)].map(m=>m[1].trim());
  for (const [i,max] of [[0,30],[2,80],[3,4000]]) {
    assert.ok(fields[i] && fields[i].length <= max,lang+" field "+i);
  }
  console.log(lang,"title, short, full length",fields[0].length, fields[2].length, fields[3].length);
  await graphic("feature-"+lang+".png",1024,500);
  for (const shot of ["1-journal","2-durchsicht","3-voelker"])
    await graphic(lang+"/"+shot+".jpg",1440,2560);
}
console.log("Play artwork and listing lengths OK");
if (process.argv.includes("--live")) {
  let failed = false;
  for (const [path,required] of [
    ["/support",["imkerlogbuch@gmail.com","konto-loeschen"]],
    ["/impressum",["imkerlogbuch@gmail.com"]],
    ["/daten",['id="konto-loeschen"', "mailto:imkerlogbuch@gmail.com?subject=", "ElevenLabs","Photon"]],
  ]) {
    const response = await fetch("https://imker.thimofej.de"+path,{redirect:"error"});
    const body = await response.text();
    const missing = required.filter(text=>!body.includes(text));
    console.log(path, response.status, missing.length ? "Missing: "+missing.join(", ") : "OK");
    if (!response.ok || missing.length) failed = true;
  }
  if (failed) process.exitCode = 1;
}
