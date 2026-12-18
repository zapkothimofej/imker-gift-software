import test from "node:test";
import assert from "node:assert/strict";
import { authCode, authOptions, sendCode, verifyCode } from "../app/lib/web-auth.ts";
import { changeHive, hiveLists, hiveName, isArchived, mergeJournal, hasAdditions, InvalidJournal, JournalConflict, noteCounts } from "../app/lib/journal-sync.ts";
import { matchesNote, formatDate, hiveCardLabel, journalDate, lastEntryTime, searchNotes } from "../app/lib/hive-state.ts";
import { limited, sameSite } from "../app/lib/web-requests.ts";

test("journal dates use local calendar days and keep the time for older versions", () => {
  const today = new Date(2026, 11, 16, 0, 1);
  const current = new Date(2026, 11, 16, 14, 10).toISOString();
  const earlier = new Date(2026, 11, 2, 16, 40).toISOString();
  const previous = new Date(2025, 11, 2).toISOString();
  assert.equal(journalDate(current, "de", today), "Heute, 14:10");
  assert.equal(journalDate(current, "ru", today), "Сегодня, 14:10");
  assert.equal(journalDate(earlier, "de", today), "2. Dezember");
  assert.equal(journalDate(earlier, "ru", today), "2 декабря");
  assert.equal(journalDate(earlier, "de", today, true), "2. Dezember, 16:40");
  assert.equal(journalDate(previous, "de", today), "2. Dezember 2025");
  assert.match(journalDate(previous, "ru", today), /^2 декабря 2025/);
  assert.equal(journalDate(new Date(2026, 11, 15, 23, 59).toISOString(), "de", today), "15. Dezember");
});

test("web hive cards announce the full name, site and local calendar age", () => {
  const today = new Date(2026, 11, 17, 0, 1);
  const ago = days => new Date(2026, 11, 17 - days, 23, 59).toISOString();
  for (const [days, de, ru] of [
    [0, "Heute", "Сегодня"], [1, "Gestern", "Вчера"], [2, "vor 2 Tagen", "2 дня назад"],
    [3, "vor 3 Tagen", "3 дня назад"], [9, "vor 9 Tagen", "9 дней назад"],
    [11, "vor 11 Tagen", "11 дней назад"], [14, "vor 2 Wochen", "2 недели назад"],
    [35, "vor 5 Wochen", "5 недель назад"], [61, "vor 2 Monaten", "2 месяца назад"],
    [365, "vor 1 Jahr", "1 год назад"], [730, "vor 2 Jahren", "2 года назад"]
  ]) {
    assert.equal(lastEntryTime(ago(days), "de", today), de);
    assert.equal(lastEntryTime(ago(days), "ru", today), ru);
  }
  assert.deepEqual(hiveCardLabel("3", { today, createdAt: ago(9), site: "Garten" }, "de"),
    { label: "Volk 3, Garten, vor 9 Tagen", title: "Volk 3", summary: "vor 9 Tagen" });
  assert.deepEqual(hiveCardLabel("Липа", { today }, "ru"),
    { label: "Улей Липа, Пока нет записей", title: "Липа", summary: "Пока нет записей" });
  assert.equal(hiveCardLabel("3", { today }, "de").summary, "Noch kein Eintrag");
  assert.equal(hiveCardLabel("Липа", { today, createdAt: ago(1) }, "ru").label, "Улей Липа, Вчера");
});

test("mobile hive cards still count visible entries and keep the full colony name", () => {
  const counts = noteCounts([
    { hiveId: "a" },
    { hiveId: "a", changes: [{ kind: "delete", sequence: 1 }] },
    { hiveId: "b", changes: [{ kind: "delete", sequence: 1 }, { kind: "restore", sequence: 2 }] },
  ]);
  assert.deepEqual([...counts], [["a", 1], ["b", 1]]);
  assert.deepEqual(hiveCardLabel("3", counts.get("a"), "de"), { label: "Volk 3", title: "Volk 3", summary: "1 Eintrag" });
  assert.deepEqual(hiveCardLabel("Липа", 0, "ru"), { label: "Улей Липа", title: "Липа", summary: "Нет записей" });
  assert.deepEqual([1, 2, 11, 12, 21, 22].map(n => hiveCardLabel("3", n, "ru").summary),
    ["1 запись", "2 записи", "11 записей", "12 записей", "21 запись", "22 записи"]);
});

test("public and invite-only instances offer only enabled sign-in options", () => {
  const options = (mode, first_factors) => authOptions({ user_settings: { sign_up: {mode} }, auth_config: {first_factors} });
  assert.deepEqual(options("public", ["email_code", "oauth_token_apple", "oauth_google"]), {
    registration:true, emailCode:true, providers:["oauth_google"]
  });
  assert.deepEqual(options("restricted", ["ticket","oauth_apple","oauth_google","oauth_apple"]), {
    registration:false, emailCode:false, providers:["oauth_google","oauth_apple"]
  });
  assert.equal(options("waitlist",["email_code"]).registration,false);
  assert.throws(() => authOptions({}));
});

function attempts(verifyError, status = "complete") {
  const calls = [];
  const step = (name, error = null) => async input => {
    calls.push([name, input]);
    return { error };
  };
  return {
    calls,
    signIn: {
      status, create: step("start"), finalize: step("login"),
      emailCode: { sendCode: step("send"), verifyCode: step("verify",verifyError) },
    },
    signUp: { status, create:step("transfer"), finalize:step("signup") },
  };
}

test("a new, verified email can transfer to registration only in public mode", async () => {
  const transfer = { errors:[{code:"sign_up_if_missing_transfer"}] };
  const address = "new@example.com";
  for (const allow of [false,true]) {
    const {calls,signIn,signUp}=attempts(transfer);
    await sendCode(signIn,address,allow);
    assert.deepEqual(calls[0],["start", allow ? {identifier:address,signUpIfMissing:true} : {identifier:address}]);
    if (allow) {
      assert.equal(await verifyCode(signIn,signUp,"123456",allow),"complete");
      assert.deepEqual(calls.slice(-2),[["transfer",{transfer:true}],["signup",undefined]]);
    } else {
      await assert.rejects(verifyCode(signIn,signUp,"123456",allow),error=>error===transfer);
      assert.deepEqual(calls.map(x=>x[0]),["start","send","verify"]);
    }
  }
});

test("wrong, expired and rate-limited codes never produce a session or a registration",async()=>{
  for(const reason of ["form_code_incorrect","verification_expired","too_many_requests"]){
    const {calls,signIn,signUp}=attempts({errors:[{code:reason}]});
    await assert.rejects(verifyCode(signIn,signUp,"123456",true),e=>authCode(e)===reason);
    assert.deepEqual(calls.map(x=>x[0]),["verify"]);
  }
  assert.equal(authCode({status:429}),"too_many_requests");
  const extra=attempts(null,"needs_second_factor");
  assert.equal(await verifyCode(extra.signIn,extra.signUp,"123456",true),"sign-in");
  assert.equal(extra.calls.length,1);
  const known=attempts();
  assert.equal(await verifyCode(known.signIn,known.signUp,"123456",true),"complete");
  assert.deepEqual(known.calls.map(x=>x[0]),["verify","login"]);
});

test("colony names and archive state merge with existing notes and unmodified old clients",()=>{
  const hive={id:"colony",name:"3"};
  const note={id:"entry",hiveId:hive.id,done:"Honig",next:"Wiegen",createdAt:"2026-01-02T00:00:00Z"};
  const base={hives:[hive,{id:"other",name:"4"}],notes:[note]};
  const apply=h=>({...base,hives:[h,base.hives[1]]});
  const rename=apply(changeHive(hive,{kind:"rename",name:"Obstwiese"},"a"));
  const archived=apply(changeHive(hive,{kind:"archive"},"b"));
  const merged=mergeJournal(archived,rename);
  assert.deepEqual(merged,mergeJournal(rename,archived));
  assert.deepEqual(merged,mergeJournal(merged,base));
  assert.deepEqual(merged.notes,[note]);
  assert.equal(hiveName(merged.hives[0]),"Obstwiese");
  assert.equal(isArchived(merged.hives[0]),true);
  assert.equal(merged.hives[0].name,"3");
  assert.equal(hasAdditions(merged,rename),true);
  assert.deepEqual(hiveLists(merged.hives).visible,[base.hives[1]]);
  const restored=apply(changeHive(merged.hives[0],{kind:"restore"},"c"));
  assert.equal(isArchived(mergeJournal(restored,archived).hives[0]),false);
  assert.throws(()=>mergeJournal(base,apply({...hive,changes:[{kind:"archive"}]})),InvalidJournal);
  assert.throws(()=>mergeJournal(rename,apply(changeHive(hive,{kind:"archive"},"a"))),JournalConflict);
  assert.equal(hiveLists(archived.hives.slice(0,1)).visible.length,1);
});

test("provider routes reject cross-site forms and apply a separate bounded burst per operation",()=>{
  const url="https://example.org/api/transcribe";
  assert.equal(sameSite(new Request(url,{headers:{origin:"https://other.example"}})),false);
  assert.equal(sameSite(new Request(url,{headers:{"sec-fetch-site":"cross-site"}})),false);
  const request=new Request(url,{headers:{origin:"https://example.org"}});
  assert.equal(sameSite(request),true);
  for(let n=0;n<15;n++)assert.equal(limited(request,"live"),false);
  assert.equal(limited(request,"live"),true);
  assert.equal(limited(request,"upload"),false);
  assert.equal(limited(request,"translate"),false);
});

test("site history survives merging, removal and independent archive changes", () => {
  const hive = {id:"1",name:"1"};
  const state = h => ({hives:[h],notes:[]});
  const site = {name:"Garten",address:"",point:{lat:52,lng:13}};
  const first = changeHive(hive,{kind:"move",site},"one");
  const second = changeHive(first,{kind:"move",site:{name:"Wald",address:"",point:null}},"two");
  const archived = changeHive(first,{kind:"archive"},"archive");
  const removed = changeHive(second,{kind:"move",site:null},"three");
  const merged = mergeJournal(state(removed),state(archived));
  assert.equal(isArchived(merged.hives[0]),true);
  assert.deepEqual(merged.hives[0].changes.filter(c=>c.kind==="move").map(c=>c.site?.name),["Garten","Wald",undefined]);
  assert.deepEqual(mergeJournal(merged,state(first)),merged);
  for(const point of [{lat:91,lng:0},{lat:0,lng:-181},{lat:"51",lng:0},undefined]){
    const bad=changeHive(hive,{kind:"move",site:{...site,point}},"bad");
    assert.throws(()=>mergeJournal(state(hive),state(bad)),InvalidJournal);
  }
});

test("older clients can rename after moves without losing location history", async () => {
  const { forJournalClient } = await import("../app/lib/journal-sync.ts");
  const base = {id:"1", name:"1"};
  const site = {name:"Garten",address:"",point:null};
  const moved = changeHive(base, {kind:"move",site}, "site");
  const state = h => ({hives:[h],notes:[]});
  const result = h => ({revision:1,journal:state(h)});
  assert.deepEqual(forJournalClient(result(moved),false).journal,state(base));
  const renamed = changeHive(moved,{kind:"rename",name:"West"},"rename");
  const old = forJournalClient(result(renamed),false).journal;
  assert.equal(old.hives[0].changes[0].sequence,1);
  const archived = changeHive(old.hives[0],{kind:"archive"},"archive");
  const merged = mergeJournal(state(renamed),state(archived));
  assert.equal(isArchived(merged.hives[0]),true);
  assert.deepEqual(forJournalClient({revision:2,journal:merged},true).journal.hives[0].changes.find(c=>c.kind==="move").site,site);
});

const note = {
  done: "Futtervorrat prüfen, Кормовые запасы",
  next: "Königin ansehen, проверить улей",
  createdAt: new Date(2026, 11, 13, 16, 40).toISOString()
};

test("keeps empty searches and literal substrings in both fields", () => {
  for (const query of ["   ", " VORRAT ", "prüfen, К", "ÖNIG", "УЛЕ"]) {
    assert.ok(matchesNote(note, query, ""), query);
  }
});

test("requires every word in the note, including parts of compounds", () => {
  for (const query of ["Futter prüfen", "prüfen   FUTTER", "проверить корм"]) {
    assert.ok(matchesNote(note, query, ""), query);
  }
  assert.equal(matchesNote(note, "Futter wiegen", ""), false);
  assert.equal(matchesNote(note, "Futter Dezember", "13. Dezember"), false);
});

test("keeps localized labels and formatted date and time searches", () => {
  for (const label of ["Heute, 16:40", "Сегодня, 16:40", "13. Dezember", "13 декабря"]) {
    assert.ok(matchesNote(note, label.toUpperCase(), label), label);
    assert.ok(matchesNote(note, label.slice(2, 6), label), label);
  }
  for (const query of [formatDate(note.createdAt), "16:40", "2026"]) {
    assert.ok(matchesNote(note, query, ""), query);
  }
});

test("matches the local calendar date even behind a relative label", () => {
  for (const query of ["13 Dezember", "13. Dezember", "13.12", "13.12.2026", "13 ДЕКАБРЯ"]) {
    assert.ok(matchesNote(note, query, "Heute, 16:40"), query);
  }
});

test("does not match another day, month, year or digits spanning date fields", () => {
  for (const query of ["3 Dezember", "3. Dezember", "3 декабря", "3.12", "13.1", "12.20", "13.12.2025", "13 Januar"]) {
    assert.equal(matchesNote(note, query, "13. Dezember"), false, query);
  }
});

test("German and Russian date words match independently of the journal language", () => {
  const today = new Date(2026, 2, 1, 12);
  const rows = [today, new Date(2025, 2, 1), new Date(2026, 1, 28)].map((date, i) => ({
    ...note, id: String(i), createdAt: date.toISOString()
  }));
  for (const language of ["de", "ru"]) {
    for (const query of ["HEUTE", "Сегодня", "MÄRZ", "марта"]) {
      const expected = ["HEUTE", "Сегодня"].includes(query) ? rows.slice(0, 1) : rows.slice(0, 2);
      assert.deepEqual(searchNotes(rows, query, language, today, 10).notes, expected);
      assert.deepEqual(rows.filter(row =>
        matchesNote(row, query, journalDate(row.createdAt, language, today))), expected);
    }
  }
});

test("indexed search matches matchesNote across text, dates, pagination and editedResult", () => {
  const today = new Date(2026, 11, 17, 0, 0, 0);
  const now = new Date(2026, 11, 17, 15, 30, 0).getTime();
  const samples = [
    ["Futtervorrat prüfen, Кормовые запасы", "Königin ansehen, проверить улей"],
    ["Brutnest kontrolliert, 6 Waben", "Futter prüfen"],
    ["13.12 Kontrolle am Stand, 16:40 Uhr", ""],
    ["Varroabehandlung 2025 .. fertig", "14:10 wieder schauen"],
    ["Осмотрел рамки, расплод плотный", "Проверить корм"],
  ];
  const entries = Array.from({ length: 80 }, (_, i) => ({
    id: `n-${i}`,
    hiveId: `h-${i % 4}`,
    done: samples[i % samples.length][0] + ` #${i}`,
    next: samples[i % samples.length][1],
    createdAt: new Date(now - i * 3600000 * 37).toISOString(),
  }));
  const queries = [
    "", "   ", "a", ".", "..", ":", ", ", "г.", "Königin", "zzzzz",
    "Futter prüfen", "Futter Futter", "17.12.0000", "prüfen   FUTTER", "проверить корм", "Futter Dezember",
    "Heute", "Heute, 15:30", "Сегодня", "Dezember", "dez", "декабря",
    "17 Dezember", "17.12", "17.12.2026", "13 Dezember", "13. Dezember 2025",
    "13 декабря 2025 г.", "3.12", "13.12.202", "2026", "2025", "15:30", "14:10",
    "17.12.2026, 15:30", "e ", "heute ", "brutnest waben",
  ];
  for (const lang of ["de", "ru"]) {
    for (const query of queries) {
      for (const editedResult of ["", "n-0", "n-75"]) {
        for (const limit of [5, 30, 100]) {
          const text = query.trim().toLowerCase();
          let refOutside = "";
          const refAll = !text ? entries : entries.filter(item => {
            if (matchesNote(item, text, journalDate(item.createdAt, lang, today))) return true;
            if (item.id !== editedResult) return false;
            refOutside = item.id;
            return true;
          });
          const refSlice = refAll.slice(0, limit);
          const got = searchNotes(entries, query, lang, today, limit, editedResult);
          assert.deepEqual(got.notes.map(n => n.id), refSlice.map(n => n.id), `${lang} ${query} ${editedResult} ${limit}`);
          assert.equal(got.hasMore, refAll.length > limit, `hasMore ${lang} ${query}`);
          assert.equal(got.outside, refSlice.some(n => n.id === refOutside) ? refOutside : "", `outside ${lang} ${query}`);
        }
      }
    }
  }
});

test("dictation separates completed work and plans without rewriting quantities", async () => {
  const { classifyDictation } = await import("../app/lib/classify-dictation.ts");
  for (const [text, selected, done, next] of [
    ["Heute 2,5 l gefüttert und morgen Waben prüfen.", "done", "Heute 2,5 l gefüttert", "morgen Waben prüfen."],
    ["Nächstes Mal füttern. Heute die Königin gesehen.", "next", "Heute die Königin gesehen.", "Nächstes Mal füttern."],
    ["Сегодня осмотрел рамки, в следующий раз дать сироп.", "done", "Сегодня осмотрел рамки", "в следующий раз дать сироп."],
    ["Проверила рамки и дала сироп.", "next", "Проверила рамки и дала сироп.", ""],
    ["Heute Morgen gefüttert.", "next", "Heute Morgen gefüttert.", ""],
    ["Futter prüfen", "done", "", "Futter prüfen"],
    ["Heute nicht gefüttert. Morgen nachfüttern.", "done", "Heute nicht gefüttert.", "Morgen nachfüttern."],
    ["Königin gesehen nächstes Mal Futter mitbringen", "done", "Königin gesehen", "nächstes Mal Futter mitbringen"],
    ["Brut und Futter", "next", "", "Brut und Futter"],
    ["Brut und Futter", "done", "Brut und Futter", ""],
    ["", "done", "", ""],
  ]) assert.deepEqual(classifyDictation(text, selected), { done, next }, text);
});

test("inspection search finds spoken quantities and dates without moving an old reminder", async () => {
  const { extraJournalMatch, visitReminder, historicalDates } = await import("../app/lib/classify-dictation.ts");
  const anchor = new Date(2026, 11, 18, 12);
  const today = new Date(2026, 11, 19, 9);
  const notes = ["Drei Kilogramm Zucker", "13 kg Zucker", "3,5 kg Zucker", "3 kg Zucker", "Три литра сиропа"].map((done, id) =>
    Object.freeze({ id: String(id), done, next: id ? "" : "Morgen wiegen. In zwei Wochen prüfen.", createdAt: anchor.toISOString() }));
  const find = query => searchNotes(notes, query, "de", today, 10, "", extraJournalMatch(query, today)).notes.map(n => n.id);
  for (const q of ["drei Kilo", "3kg", "3 kg"]) assert.deepEqual(find(q), ["0", "3"]);
  assert.deepEqual(find("3.5 kg"), ["2"]);
  assert.deepEqual(find("3 л"), ["4"]);
  for (const q of ["19.12.2026", "01.01.2027", "heute", "сегодня"]) assert.deepEqual(find(q), ["0"]);
  assert.deepEqual(find("morgen"), []);
  assert.equal(visitReminder(notes[0].next, anchor, today, "de"), "Heute (19.12.2026) wiegen. 01.01.2027 prüfen.");
  assert.equal(visitReminder("Завтра (19.12.2026) корм", anchor, today, "ru"), "Сегодня (19.12.2026) корм");
  assert.equal(historicalDates(notes[0].next, anchor), "19.12.2026 · 01.01.2027");
  assert.equal(historicalDates("Morgen (19.12.2026) wiegen", anchor), "");
});
