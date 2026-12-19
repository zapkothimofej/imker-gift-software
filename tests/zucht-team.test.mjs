import { test } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { readFile } from "node:fs/promises";
import { grant, revoke, roster, sharedState } from "../app/lib/zucht-team.ts";
const url = process.env.ZUCHT_TEST_DATABASE_URL;
test(
  "Team: Freigabe, Kontogrenze, Versionskonflikt und Entzug",
  { skip: !url },
  async (t) => {
    assert.match(url, /^postgres:\/\/localhost\/imker_zucht_test_\d+$/);
    const sql = postgres(url);
    t.after(() => sql.end());
    for (const name of ["beta", "zucht", "zucht-team"])
      await sql.unsafe(
        await readFile(
          new URL("../db/" + name + ".sql", import.meta.url),
          "utf8",
        ),
      );
    const [{ id: a }, { id: b }, { id: c }] =
      await sql`insert into beta_accounts(email,platform,clerk_user_id,activated_at) values ('owner@demo.org','web','owner',now()),('staff@demo.org','web','staff',now()),('third@demo.org','web','third',now()) returning id`;
    await sql`insert into beta_zucht(account_id,data,revision) values (${a},'{}',1)`;
    assert.equal((await sharedState(sql, b, a)).status, 403);
    assert.equal(await grant(sql, a, "owner@demo.org"), false);
    assert.equal(await grant(sql, a, "staff@demo.org"), true);
    assert.equal((await roster(sql, b))[0].id, a);
    assert.equal((await sharedState(sql, b, a)).state.revision, 1);
    assert.equal((await sharedState(sql, c, a)).status, 403);
    await revoke(sql, c, b);
    const edit = { revision: 1, data: { series: [] } };
    assert.deepEqual(
      (
        await Promise.all([
          sharedState(sql, b, a, edit),
          sharedState(sql, b, a, edit),
        ])
      )
        .map((r) => r.status)
        .sort(),
      [200, 409],
    );
    await revoke(sql, a, b);
    assert.equal(
      (await sharedState(sql, b, a, { ...edit, revision: 2 })).status,
      403,
    );
    assert.equal((await sharedState(sql, b, a)).status, 403);
  },
);
