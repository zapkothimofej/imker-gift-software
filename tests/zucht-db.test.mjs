import { transferQueen } from "../app/lib/zucht-transfer.ts";
import { exchange } from "../app/lib/journal-sync.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import postgres from "postgres";
import { readZucht, writeZucht, ZuchtConflict } from "../app/lib/zucht-db.ts";
import { direction } from "../app/lib/zucht-direction.ts";
import { validate } from "../public/zucht/model.js";
import { planDates } from "../public/zucht/calendar.js";

const url = process.env.ZUCHT_TEST_DATABASE_URL;
test(
  "Geräteabgleich mit zwei Konten, Änderungen und konkurrierenden Geräten",
  { skip: !url },
  async (t) => {
    assert.match(url, /^postgres:\/\/localhost\/imker_zucht_test_\d+$/);
    const sql = postgres(url);
    t.after(() => sql.end());
    for (const file of ["beta", "zucht"])
      await sql.unsafe(
        await readFile(
          new URL("../db/" + file + ".sql", import.meta.url),
          "utf8",
        ),
      );
    const [{ id: a }, { id: b }] =
      await sql`insert into beta_accounts(email,platform,clerk_user_id) values ('a@example.org','web','a'),('b@example.org','web','b') returning id`;
    const start = "2027-06-16";
    const local = {
      series: [
        {
          id: 1,
          start,
          dates: planDates(start, "start"),
          m: "M1",
          n: 24,
          accepted: 0,
          count: 0,
          done: Array(7).fill(false),
        },
      ],
      laying: [],
      boxes: [],
    };
    validate(local);
    const empty = await readZucht(sql, a);
    assert.equal(direction(local, empty.data, null), "upload");
    const first = await writeZucht(sql, a, 0, local);
    assert.deepEqual(first.data, local);
    assert.equal(first.revision, 1);
    assert.equal((await readZucht(sql, b)).data, null);
    assert.equal(direction(null, first.data, null), "download");
    await assert.rejects(writeZucht(sql, a, 0, local), ZuchtConflict);
    const results = await Promise.allSettled(
      [1, 2].map((n) =>
        writeZucht(sql, a, 1, { ...local, boxes: Array(n).fill(null) }),
      ),
    );
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.ok(
      results.find((r) => r.status === "rejected").reason instanceof
        ZuchtConflict,
    );
    const current = await readZucht(sql, a);
    assert.equal(current.revision, 2);
    assert.equal(direction(first.data, current.data, first.data), "download");
    assert.equal(
      direction(
        { ...local, boxes: [null, null, null] },
        current.data,
        first.data,
      ),
      "conflict",
    );
    assert.equal((await sql`select * from beta_journals`).length, 0);
    const input = {
      hiveId: "hive-1",
      queenId: "K01–01",
      mother: "M1",
      seriesId: 1,
      transferId: "436ee296-957a-47bc-b01e-1f93cb19efd2",
      date: "2027-07-12",
    };
    const original = { hives: [{ id: "hive-1", name: "Volk 1" }], notes: [] };
    await exchange(sql, a, 0, original);
    const transfer = transferQueen(original, input);
    await exchange(sql, a, 1, transfer);
    await exchange(sql, a, 1, transfer);
    const after = await exchange(sql, a, 0);
    assert.equal(after.journal.notes.length, 1);
    assert.equal(after.revision, 2);
    assert.equal((await exchange(sql, b, 0)).revision, 0);
    await sql`delete from beta_accounts where id=${a}`;
    assert.equal((await readZucht(sql, a)).data, null);
  },
);
