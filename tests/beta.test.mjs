import { readPhoto, savePhoto } from "../app/lib/journal-photos.ts";
import {
  exchange, changeNote, currentNote, isDeleted, previousTexts, hasAdditions,
  JournalConflict,
  InvalidJournal,
  mergeJournal,
  receiveJournal,
} from "../app/lib/journal-sync.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { database, activate, authorize, reserveDictation } from "../app/lib/beta.ts";

test("Clerk identity, platform, 15 seats, revocation and account deletion", async (t) => {
  assert.ok(
    process.env.BETA_TEST_DATABASE_URL,
    "Use a dedicated empty test database",
  );
  process.env.BETA_DATABASE_URL = process.env.BETA_TEST_DATABASE_URL;

  const sql = database();
  t.after(() => sql.end());
  assert.equal(
    (await sql`select to_regclass('beta_accounts') as existing`)[0].existing,
    null,
  );
  await sql.unsafe(
    await readFile(new URL("../db/beta.sql", import.meta.url), "utf8"),
  );
  for (const os of ["ios", "android"]) {
    await sql`insert into beta_accounts(email,platform,seat) select ${os}::text || i || '@example.org',${os},i from generate_series(1,15) i`;
    await assert.rejects(
      sql`insert into beta_accounts(email,platform,seat) values ('extra@example.org',${os},16)`,
      { code: "23514" },
    );
  }
  await t.test("photos are immutable, scoped to a journal and survive older clients", async () => {
    const [{id}] = await sql`insert into beta_accounts(email,platform,clerk_user_id)
      values('photos@example.org','web','photo-user') returning id`;
    const [other] = await sql`select id from beta_accounts where platform='android' limit 1`;
    const note = {id:"note-123-abc", hiveId:"h", done:"Brut", next:"", createdAt:new Date().toISOString()};
    const legacy = {hives:[{id:"h",name:"1"}], notes:[note]};
    const attached = {...legacy, notes:[{...note,photoCount:2}]};
    const bytes = Buffer.from([255,216,255,1,255,217]);
    assert.equal(await savePhoto(sql,id,note.id,0,bytes),false);
    await exchange(sql,id,0,attached);
    assert.equal(await savePhoto(sql,id,note.id,0,bytes),true);
    assert.equal(await savePhoto(sql,id,note.id,0,bytes),true);
    assert.equal(await savePhoto(sql,id,note.id,0,Buffer.from("other")),false);
    assert.equal(await savePhoto(sql,id,note.id,2,bytes),false);
    assert.deepEqual(await readPhoto(sql,id,note.id,0),bytes);
    assert.equal(await readPhoto(sql,other.id,note.id,0),undefined);
    assert.equal(await savePhoto(sql,other.id,note.id,0,bytes),false);
    assert.deepEqual((await exchange(sql,id,0,legacy)).journal,attached);
    assert.deepEqual(mergeJournal(legacy,attached),attached);
    for(const photoCount of [0,4,1.2,"2"]) {
      assert.throws(()=>mergeJournal(legacy,{...legacy,notes:[{...note,photoCount}]}), InvalidJournal);
    }
    await sql`delete from beta_accounts where id=${id}`;
    assert.equal(await readPhoto(sql,id,note.id,0),undefined);
  });
  const email = "ios1@example.org";
  const [{ id }] =
    await sql`update beta_accounts set clerk_user_id='user_test' where email=${email} returning id`;
  await t.test("dictation quota is atomic, isolated and resets at UTC midnight", async () => {
    const attempts = await Promise.all(Array.from({ length: 20 }, () => reserveDictation(id)));
    assert.equal(attempts.filter(Boolean).length, 15);
    const [other] = await sql`select id from beta_accounts where platform='android' limit 1`;
    assert.equal(await reserveDictation(other.id), true);
    await sql`update beta_accounts set dictation_day=dictation_day-1 where id=${id}`;
    assert.equal(await reserveDictation(id), true);
    const [row] = await sql`select dictation_count from beta_accounts where id=${id}`;
    assert.equal(row.dictation_count, 1);
  });
  assert.equal(await activate("other", email, "ios"), null);
  assert.equal(await activate("user_test", email, "android"), null);
  assert.equal(await activate("user_test", "ios2@example.org", "ios"), null);
  const request = new Request("https://example.com/api/beta", {
    headers: { authorization: "Bearer test" },
  });
  let status = "active",
    verified = false,
    deleted = false;
  const clerk = {
    authenticateRequest: async () => ({
      toAuth: () => ({ userId: "user_test", sessionId: "session" }),
    }),
    sessions: { getSession: async () => ({ status, userId: "user_test" }) },
    users: {
      getUser: async () => ({
        primaryEmailAddress: {
          emailAddress: email,
          verification: { status: verified ? "verified" : "unverified" },
        },
      }),
      deleteUser: async () => {
        deleted = true;
      },
    },
  };
  assert.equal(
    (await authorize(new Request(request.url), "ios", false, clerk)).status,
    401,
  );
  assert.equal((await authorize(request, "ios", false, clerk)).status, 403);
  verified = true;
  assert.deepEqual((await authorize(request, "ios", false, clerk)).seat, {
    id,
    email,
  });
  await t.test(
    "concurrent journals, retries, conflicts and account isolation",
    async () => {
      const hives = [{ id: "1", name: "Volk 1" }];
      const makeNote = (id, hiveId = "1") => ({
        id,
        hiveId,
        done: "Осмотр " + id,
        next: "Prüfen",
        createdAt: "2026-07-07T10:00:00Z",
      });
      const phone = {
        hives,
        notes: [makeNote("a")],
        selected: "private",
        german: true,
      };
      const tablet = {
        hives: [...hives, { id: "2", name: "Ableger" }],
        notes: [makeNote("b", "2")],
      };
      const [{ id: second }] =
        await sql`select id from beta_accounts where email='ios2@example.org'`;
      const initial = await exchange(sql, id, 0);
      assert.deepEqual(initial, { revision: 0 });
      await Promise.all([
        exchange(sql, id, 0, phone),
        exchange(sql, id, 0, tablet),
      ]);
      const combined = await exchange(sql, id, 0);
      assert.equal(combined.revision, 2);
      assert.deepEqual(
        combined.journal.notes.map((n) => n.id),
        ["a", "b"],
      );
      assert.equal(combined.journal.hives.length, 2);
      assert.equal(combined.journal.selected, undefined);
      assert.deepEqual(await exchange(sql, id, 0, phone), combined);
      assert.deepEqual(await exchange(sql, id, 2), { revision: 2 });
      assert.deepEqual(await exchange(sql, second, 0), { revision: 0 });
      const pending = mergeJournal(combined.journal, {
        hives,
        notes: [makeNote("c")],
      });
      assert.equal(pending.notes.length, 3);
      await assert.rejects(
        exchange(sql, id, 2, { hives, notes: [makeNote("c", "missing")] }),
        InvalidJournal,
      );
      await assert.rejects(
        exchange(sql, id, 2, {
          hives,
          notes: [{ ...makeNote("a"), done: "changed" }],
        }),
        JournalConflict,
      );
      assert.deepEqual(await exchange(sql, id, 0), combined);
      assert.deepEqual((await exchange(sql, id, 2, pending)).journal, pending);
      assert.equal(
        (
          await sql`select relrowsecurity from pg_class where relname='beta_journals'`
        )[0].relrowsecurity,
        true,
      );
    },
  );
  await t.test("web sessions share only their own mobile seat and keep version history", async () => {
    const web = new Request(request.url, { headers: { authorization: "Bearer test", "x-medova-user": "user_test" } });
    assert.equal((await authorize(request, "web", false, clerk)).status, 403);
    assert.equal((await authorize(web, "web", true, clerk)).status, 403);
    assert.equal((await authorize(web, "web", false, clerk)).seat.id, id);
    const history = await sql`select revision,journal from journal_versions where account_id=${id} order by revision`;
    assert.deepEqual(history.map(r => r.revision), [1,2,3]);
    assert.equal(history[0].journal.notes.length, 1);
    const other = { ...clerk,
      authenticateRequest: async () => ({ toAuth: () => ({ userId: "user_web", sessionId: "session2" }) }),
      sessions: { getSession: async () => ({ status: "active", userId: "user_web" }) },
      users: { getUser: async () => ({ primaryEmailAddress: { emailAddress: "web@example.org", verification: { status: "verified" } } }) }
    };
    const separate = new Request(web.url, { headers: { authorization: "Bearer test", "x-medova-user": "user_web" } });
    const wrongIdentity = { ...other, users: { getUser: async () => ({
      primaryEmailAddress: { emailAddress: email, verification: { status: "verified" } }
    }) } };
    assert.equal((await authorize(separate, "web", false, wrongIdentity)).status,403);
    const isolated = (await authorize(separate, "web", false, other)).seat;
    assert.equal((await authorize(separate, "web", false, other)).seat.id, isolated.id);
    assert.notEqual(isolated.id, id);
    assert.equal((await authorize(separate, "android", false, other)).status, 403);
    assert.equal((await authorize(web, "web", false, other)).status, 403);
    assert.deepEqual(await exchange(sql, isolated.id, 0), { revision: 0 });
    assert.equal((await sql`select * from journal_versions where account_id=${isolated.id}`).length, 0);
    for (const schema of ["zucht", "zucht-push", "zucht-team"]) {
      await sql.unsafe(await readFile(new URL(`../db/${schema}.sql`, import.meta.url), "utf8"));
    }
    const note = { id: "note-123-abcdef", hiveId: "h", done: "Kontrolle", next: "", photoCount: 1, createdAt: new Date().toISOString() };
    await exchange(sql, isolated.id, 0, { hives: [{ id: "h", name: "Obstwiese" }], notes: [note] });
    assert.ok(await savePhoto(sql, isolated.id, note.id, 0, Buffer.from([255,216,255,1,255,217])));
    await sql`insert into beta_zucht(account_id,revision,data) values(${isolated.id},1,'{}')`;
    await sql`insert into beta_zucht_team(owner_id,member_id) values(${id},${isolated.id}),(${isolated.id},${id})`;
    await sql`insert into beta_zucht_push(endpoint,account_id,auth,p256dh,lang) values('https://example.org/test',${isolated.id},'test','test','de')`;
    await sql`insert into beta_zucht_push_sends(endpoint,day,account_id,leased_until) values('https://example.org/test',current_date,${isolated.id},now())`;
    const tables = ["beta_journals", "journal_versions", "journal_photos", "beta_zucht", "beta_zucht_push", "beta_zucht_push_sends"];
    async function checkRows(expected) {
      for (const table of tables) {
        assert.equal((await sql`select 1 from ${sql(table)} where account_id=${isolated.id}`).length, expected, table);
      }
      assert.equal((await sql`select 1 from beta_zucht_team where owner_id=${isolated.id} or member_id=${isolated.id}`).length, 2 * expected);
    }
    await checkRows(1);
    separate.headers.set("x-confirm-account-deletion", "wrong");
    assert.equal((await authorize(separate, "web", true, other)).status, 403);
    separate.headers.set("x-confirm-account-deletion", "user_web");
    other.users.deleteUser = async () => { throw new Error("Clerk unavailable"); };
    await assert.rejects(authorize(separate, "web", true, other), /Clerk unavailable/);
    assert.equal((await sql`select id from beta_accounts where id=${isolated.id}`).length, 1);
    await checkRows(1);
    let removed;
    other.users.deleteUser = async target => { removed = target; };
    assert.equal((await authorize(separate, "web", true, other)).status, 200);
    assert.equal(removed, "user_web");
    await checkRows(0);
    // Simulate a delayed request whose initial session response predates deletion.
    let reads = 0;
    const stale = { ...other, sessions: { getSession: async () => ({
      userId: "user_web", status: ++reads === 1 ? "active" : "revoked"
    }) } };
    assert.equal((await authorize(separate, "web", false, stale)).status, 403);
    assert.equal((await sql`select id from beta_accounts where clerk_user_id='user_web'`).length, 0);
    assert.equal((await sql`select id from beta_accounts where id=${isolated.id}`).length, 0);
    assert.equal((await sql`select id from beta_accounts where id=${id}`).length, 1);
  });
  await t.test("edits, offline deletion, late uploads and recovery preserve every version", async () => {
    const start = await exchange(sql, id, 0);
    const original = start.journal.notes[0];
    const payload = (note) => ({hives: start.journal.hives, notes: [note]});
    const edit = (done, key) => changeNote(original, {kind:"edit",done,next:"next"}, key);
    const phone = payload(edit("phone","a1"));
    const web = payload(edit("browser","b1"));
    const bin = payload(changeNote(original,{kind:"delete"},"d1"));
    await Promise.all([phone, web, bin].map(x => exchange(sql, id, start.revision, x)));
    const deleted = await exchange(sql, id, 0);
    assert.equal(deleted.revision, start.revision + 3);
    const note = deleted.journal.notes[0];
    assert.equal(isDeleted(note), true);
    assert.equal(currentNote(note).done, "browser");
    assert.deepEqual(previousTexts(note).map(v=>v.done), ["phone",original.done]);
    assert.deepEqual(await exchange(sql,id,0,start.journal), deleted);
    assert.deepEqual(await exchange(sql,id,0,phone), deleted);
    assert.equal(hasAdditions(deleted.journal, start.journal),true);
    const restored = changeNote(note,{kind:"restore"},"r1");
    const result = await exchange(sql,id,deleted.revision,payload(restored));
    assert.equal(isDeleted(result.journal.notes[0]),false);
    assert.equal(result.journal.notes[0].createdAt,original.createdAt);
    assert.deepEqual(await exchange(sql,id,0,bin), result);
    assert.deepEqual(result.journal.notes.slice(1),start.journal.notes.slice(1));
    await assert.rejects(exchange(sql,id,0,payload(edit("reused","a1"))),JournalConflict);
    await assert.rejects(exchange(sql,id,0,payload({...note,changes:[{kind:"delete"}]})),InvalidJournal);
    assert.deepEqual(await exchange(sql,id,0),result);
  });
  status = "revoked";
  assert.equal((await authorize(request, "ios", true, clerk)).status, 401);
  assert.equal(deleted, false);
  status = "active";
  await assert.rejects(
    authorize(request, "ios", true, {
      ...clerk,
      users: {
        ...clerk.users,
        deleteUser: async () => {
          throw new Error("offline");
        },
      },
    }),
  );
  assert.ok(await activate("user_test", email, "ios"));
  assert.equal((await authorize(request, "ios", true, clerk)).status, 200);
  assert.equal(deleted, true);
  assert.equal((await sql`select count(*) from beta_journals`)[0].count, "0");
  assert.equal(await activate("user_test", email, "ios"), null);
});

test("a fresh phone restores only cloud hives, while concurrent offline saves survive", () => {
  const local = {
    revision: 0,
    dirty: false,
    hives: [{ id: "start", name: "1" }],
    notes: [],
  };
  const cloud = { hives: [{ id: "other", name: "Waldwiese" }], notes: [] };
  assert.deepEqual(receiveJournal(cloud, local), cloud);
  const added = {
    ...local,
    dirty: true,
    notes: [
      {
        id: "new",
        hiveId: "start",
        done: "Offline",
        next: "",
        createdAt: new Date().toISOString(),
      },
    ],
  };
  const result = receiveJournal(cloud, added);
  assert.equal(result.hives.length, 2);
  assert.deepEqual(result.notes, added.notes);
});
