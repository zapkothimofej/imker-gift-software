import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { changeHive, changeNote, currentNote, journal, mergeJournal, previousTexts, validPhotoNoteId } from "../../app/lib/journal-sync.ts";

const original = { id: "h", name: "Wiese" };
const located = changeHive(original, {kind:"move",site:{name:"Garten",address:"Gartenweg 1",point:{lat:52.1,lng:8.7}}}, "place");
const hive = changeHive(located, {kind:"rename",name:"Garten 1"}, "rename");
const note = {id:"note-17770000-cc", hiveId:"h", done:"Brut", next:"Futter", createdAt:"2026-01-02T00:00:00.000Z", photoCount:2};
const web = {hives:[hive],notes:[changeNote(note, {kind:"edit",done:"Brut gesehen",next:"Futter"}, "edit")]};
const out = JSON.parse(execFileSync(process.argv[2], [], {input:JSON.stringify(web)}));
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
console.log("Passed Swift journal checks and web → iOS → web compatibility");

import { readFileSync } from "node:fs";
import { classifyDictation } from "../../app/lib/classify-dictation.ts";

// Reuse the web app's German/Russian fixture table without evaluating test code.
const tests = readFileSync(new URL("../../tests/dictation.test.mjs", import.meta.url), "utf8");
const table = tests.match(/const examples = (\[[\s\S]*?\n\]);/)[1];
const phrases = JSON.parse(table.replace(/,\s*\]/g,"]")).map(([done,next,input])=>input || done || next);
for(const [,row] of tests.matchAll(/^    (\[".+", ".+"\]),$/gm)) phrases.push(JSON.parse(row).join(" und "));
phrases.push("Heute 2,5 l gefüttert und morgen Waben prüfen.", "Проверила рамки и дала сироп.",
  "Die Königin ist da. Sieben Waben Brut. In einer Woche Futter prüfen.",
  "Сегодня проверил рамки. В следующий раз нужно дать сироп.", "Brut und Futter", "");
const samples = phrases.flatMap(text=>["done","next"].map(selected=>({text,selected})));
const observed = JSON.parse(execFileSync(process.argv[2], ["--split"], {input:JSON.stringify(samples)}));
assert.equal(observed.length,samples.length);
samples.forEach(({text,selected}, i) => assert.deepEqual(observed[i],classifyDictation(text,selected),text));
console.log("Passed " + samples.length + " comparisons of German and Russian dictation");

const summaries = JSON.parse(readFileSync(new URL("../../tests/dictation-summaries.json", import.meta.url)));
const speech = summaries.flatMap(([text,done,next]) => ["done","next"].map(selected =>
  ({text,selected,summarize:true,done,next})));
const notes = JSON.parse(execFileSync(process.argv[2], ["--split"], {input:JSON.stringify(speech)}));
assert.deepEqual(notes, speech.map(({done,next}) => ({done,next})));
console.log("Passed " + notes.length + " speech summaries");
