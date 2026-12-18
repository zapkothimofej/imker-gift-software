import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { changeHive, changeNote, currentNote, journal, mergeJournal, previousTexts, validPhotoNoteId } from "../app/lib/journal-sync.ts";

const original = { id: "h", name: "Wiese" };
const located = changeHive(original, {kind:"move",site:{name:"Garten",address:"Gartenweg 1",point:{lat:52.1,lng:8.7}}}, "place");
const hive = changeHive(located, {kind:"rename",name:"Garten 1"}, "rename");
const note = {id:"note-17770000-cc", hiveId:"h", done:"Brut", next:"Futter", createdAt:"2026-01-02T00:00:00.000Z", photoCount:2};
const web = {hives:[hive],notes:[changeNote(note, {kind:"edit",done:"Brut gesehen",next:"Futter"}, "edit")]};
import { readFileSync,writeFileSync,mkdirSync,rmSync } from "node:fs";
import { searchNotes } from "../app/lib/hive-state.ts";
import { classifyDictation } from "../app/lib/classify-dictation.ts";

// Reuse the web app's German/Russian fixture table without evaluating test code.
const tests = readFileSync(new URL("../tests/dictation.test.mjs", import.meta.url), "utf8");
const table = tests.match(/const examples = (\[[\s\S]*?\n\]);/)[1];
const phrases = JSON.parse(table.replace(/,\s*\]/g,"]")).map(([done,next,input])=>input || done || next);
for(const [,row] of tests.matchAll(/^    (\[".+", ".+"\]),$/gm)) phrases.push(JSON.parse(row).join(" und "));
phrases.push("Heute 2,5 l gefüttert und morgen Waben prüfen.", "Проверила рамки и дала сироп.",
  "Die Königin ist da. Sieben Waben Brut. In einer Woche Futter prüfen.",
  "Сегодня проверил рамки. В следующий раз нужно дать сироп.", "Brut und Futter", "");
const samples = phrases.flatMap(text=>["done","next"].map(selected=>({text,selected})));
mkdirSync("build",{recursive:true});
writeFileSync("build/web-input.json",JSON.stringify(web));
writeFileSync("build/dictation.json",JSON.stringify(samples.map(({text,selected})=>{
  const {done,next}=classifyDictation(text,selected);
  return [text,selected,done,next];
})));
const today = new Date(2026, 11, 18, 12);
const queries = ["", "Brut Futter", "Honig 3", "Futter Brut", "сироп", "матка сироп", "heute", "сегодня", "18.12", "18.12.", "18.12.2025", "18. Dezember", "18 дек", "1.3", "01.03.2026", "1 März", "1 марта", "2026", "2025", "08:07", "18:12", "Volk 1", "Brut 2025", "03.2026", "2,5", "März", "марта", "1. März 2026", "1 марта 2026 г.", "18.12.2026, 08:07"];
const searchCases=[];
for(const language of ["de","ru"]) {
  for(const stamp of [new Date(2026,11,18,8,7),new Date(2026,2,1,18,12),new Date(2025,11,18,23,9)]) {
    const row={...note,done:"Brut und Honig, матка",next:"Futter 2,5 l сироп",createdAt:stamp.toISOString()};
    for(const query of queries) searchCases.push([language,query,row.createdAt,row.done,row.next,String(searchNotes([row],query,language,today,30).notes.length)]);
  }
}
writeFileSync("build/search.json",JSON.stringify(searchCases));
const swift = process.argv[2];
const concurrent = "build/ios-web.json";
let ios, remote;
if (swift) {
  const matches = JSON.parse(execFileSync(swift, ["--search"], {input:JSON.stringify(searchCases)}));
  assert.equal(matches.length, searchCases.length);
  searchCases.forEach((row, i) => assert.equal(matches[i], row[5] === "1", row.join(" | ")));
  console.log(`iOS and web agree on ${matches.length} search cases`);
  ios = journal(JSON.parse(execFileSync(swift, [], {input:JSON.stringify(web)})));
  const browser = {hives:web.hives, notes:[changeNote(web.notes[0],
    {kind:"edit",done:"Web offline",next:"Kontrolle"}, "web-offline")]};
  remote = mergeJournal(browser, ios);
  writeFileSync(concurrent, JSON.stringify(remote));
  rmSync("build/combined.json", {force:true});
}
try {
  execFileSync("./gradlew",["testDebugUnitTest","--rerun-tasks"],{stdio:"inherit"});
} finally {
  if (swift) rmSync(concurrent, {force:true});
}
const out=JSON.parse(readFileSync("build/android-output.json","utf8"));
const phone = journal(out);
assert.equal(phone.hives[0].changes.at(-1).site,null);
assert.equal(phone.hives[0].changes[0].site.name,"Garten");
assert.equal(phone.notes[0].photoCount,1);
assert.ok(validPhotoNoteId(phone.notes[0].id));
const merged = mergeJournal(web,phone);
assert.deepEqual(mergeJournal(merged,phone),merged);
assert.equal(merged.notes.length,2);
assert.equal(currentNote(merged.notes[1]).done,"Королева");
assert.equal(previousTexts(merged.notes[1]).length,2);
assert.equal(merged.notes[1].photoCount,2);
console.log("Web → Android → Web and "+samples.length+" dictation and "+searchCases.length+" search cases passed");

if (swift) {
  const expected = mergeJournal(remote, phone);
  const android = journal(JSON.parse(readFileSync("build/combined.json","utf8")));
  assert.deepEqual(android, expected);
  const received = JSON.parse(execFileSync(swift, ["--receive"], {input:JSON.stringify([android,ios])}));
  assert.deepEqual(journal(received), expected);
  assert.deepEqual(mergeJournal(expected, ios), expected);
  assert.equal(expected.notes.length, 3);
  assert.equal(expected.notes.find(n => n.id === note.id).changes.length, 4);
  console.log("Concurrent iOS, Android and web edits converged without duplicates");
}
