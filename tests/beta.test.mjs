import {
  exchange,
  JournalConflict,
  InvalidJournal,
  mergeJournal,
  receiveJournal,
} from "../app/lib/journal-sync.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { database, activate, authorize } from "../app/lib/beta.ts";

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
  const email = "ios1@example.org";
  const [{ id }] =
    await sql`update beta_accounts set clerk_user_id='user_test' where email=${email} returning id`;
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
