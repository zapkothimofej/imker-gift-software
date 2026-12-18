import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import postgres from "postgres";
import { randomBytes } from "node:crypto";
import { generateVAPIDKeys, generateRequestDetails } from "web-push";
import { parseSubscription } from "../app/lib/zucht-push-validation.ts";
import {
  subscribe,
  unsubscribe,
  recipients,
  claim,
  release,
  delivered,
} from "../app/lib/zucht-push-db.ts";
import { planDates } from "../public/zucht/calendar.js";
import { reminder } from "../public/zucht/reminders.js";

const day = "2027-06-16";
const data = {
  series: [
    {
      id: 1,
      m: "TEST",
      n: 10,
      count: 0,
      accepted: 0,
      dates: planDates(day, "start"),
      start: day,
      done: Array(7).fill(false),
    },
  ],
  laying: [],
  boxes: [],
};
const endpoint = "https://web.push.apple.com/QWERTYabcd";
const input = parseSubscription({
  endpoint,
  keys: {
    auth: randomBytes(16).toString("base64url"),
    p256dh: generateVAPIDKeys().publicKey,
  },
});
test("Encrypted notification, no identifying information, no alerts for archived series", () => {
  const message = reminder(data, day, "ru");
  assert.equal(message.body, "На сегодня и ранее: 1 · На завтра: 1");
  assert.ok(!JSON.stringify(message).includes("TEST"));
  const details = generateRequestDetails(input, JSON.stringify(message), {
    vapidDetails: {
      ...generateVAPIDKeys(),
      subject: "https://imker.thimofej.de",
    },
  });
  assert.equal(details.endpoint, endpoint);
  assert.ok(!details.body.includes(message.title));
  assert.equal(
    reminder(
      { ...data, series: [{ ...data.series[0], archived: true }] },
      day,
      "de",
    ),
    null,
  );
});
const url = process.env.ZUCHT_TEST_DATABASE_URL;
test(
  "Push schema, account isolation, duplicate suppression, retries and cascades",
  { skip: !url },
  async (t) => {
    assert.match(url, /^postgres:\/\/localhost\/imker_zucht_test_\d+$/);
    const sql = postgres(url, { connection: { search_path: "push_test" } });
    t.after(() => sql.end());
    await sql.unsafe(
      "create schema push_test;create table push_test.beta_accounts (id uuid primary key default gen_random_uuid());",
    );
    for (const name of ["zucht", "zucht-push", "zucht-push"])
      await sql.unsafe(
        await readFile(
          new URL("../db/" + name + ".sql", import.meta.url),
          "utf8",
        ),
      );
    const [{ id: a }, { id: b }] =
      await sql`insert into beta_accounts(id) values(gen_random_uuid()),(gen_random_uuid()) returning id`;
    await sql`insert into beta_zucht(account_id,revision,data) values(${a},1,${JSON.stringify(data)}::text::jsonb)`;
    assert.ok(await subscribe(sql, a, input, "ru"));
    assert.equal(await subscribe(sql, b, input, "de"), false);
    assert.equal((await recipients(sql))[0].lang, "ru");
    const args = [sql, a, endpoint, day];
    assert.equal(
      (await Promise.all([claim(...args), claim(...args)])).filter(Boolean)
        .length,
      1,
    );
    await release(...args);
    assert.ok(await claim(...args));
    assert.ok(await delivered(...args));
    assert.equal(await claim(...args), false);
    assert.equal(await unsubscribe(sql, b, endpoint), false);
    assert.ok(await unsubscribe(sql, a, endpoint));
    assert.equal((await recipients(sql)).length, 0);
    await sql`delete from beta_accounts where id=${a}`;
    assert.equal((await sql`select * from beta_zucht_push_sends`).length, 0);
  },
);

test("Service worker shows a push without opening the app", async (t) => {
  const handlers = new Map(),
    shown = [];
  const worker = {
    registration: {
      scope: "https://test.invalid/zucht/",
      showNotification: (title, opts) => shown.push({ title, ...opts }),
    },
    addEventListener: (event, fn) => handlers.set(event, fn),
  };
  globalThis.self = worker;
  t.after(() => delete globalThis.self);
  await import("../public/zucht/sw.js");
  const msg = reminder(data, day, "de");
  handlers.get("push")({ data: { json: () => msg }, waitUntil: () => {} });
  assert.equal(shown[0].title, "Imker Zucht");
  assert.equal(shown[0].body, msg.body);
  assert.equal(shown[0].tag, "zucht-tag");
});
