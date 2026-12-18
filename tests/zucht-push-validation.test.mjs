import test from "node:test";
import assert from "node:assert/strict";
import { createECDH, randomBytes } from "node:crypto";
import {
  parseEndpoint,
  parseSubscription,
} from "../app/lib/zucht-push-validation.ts";

// Run: node --experimental-strip-types --test tests/zucht-push-validation.test.mjs

const ecdh = createECDH("prime256v1");
ecdh.generateKeys();
const p256dh = ecdh.getPublicKey().toString("base64url");
const auth = randomBytes(16).toString("base64url");

const valid = [
  "https://fcm.googleapis.com/fcm/send/dGVzdA:APA91bH-x_y.z",
  "https://fcm.googleapis.com/wp/dGVzdA:APA91bHabc",
  "https://updates.push.services.mozilla.com/wpush/v2/gAAAAABl-abc_DEF",
  "https://updates.push.services.mozilla.com/wpush/v1/gAAAAABl-abc",
  "https://web.push.apple.com/QGuQyavXutnMH-abc_DEF",
  "https://wns2-par02p.notify.windows.com/w/?token=BQYAAADa%2bbc%3d",
  "https://db5p.notify.windows.com/w/?token=AwYAAAB",
];

const sub = (overrides = {}) => ({
  endpoint: valid[0],
  expirationTime: null,
  keys: { auth, p256dh },
  ...overrides,
});

test("accepts endpoints of the known browser push services", () => {
  for (const endpoint of valid)
    assert.equal(parseEndpoint(endpoint), endpoint, endpoint);
});

test("rejects foreign hosts, lookalikes and IP addresses", () => {
  for (const endpoint of [
    "https://example.com/fcm/send/abc",
    "https://fcm.googleapis.com.evil.com/fcm/send/abc",
    "https://evilfcm.googleapis.com/fcm/send/abc",
    "https://sub.fcm.googleapis.com/fcm/send/abc",
    "https://fcm.googleapis.com./fcm/send/abc",
    "https://FCM.googleapis.com/fcm/send/abc",
    "https://a.b.notify.windows.com/w/?token=abc",
    "https://notify.windows.com/w/?token=abc",
    "https://evil.com/.notify.windows.com/w/?token=abc",
    "https://127.0.0.1/fcm/send/abc",
    "https://10.0.0.1/fcm/send/abc",
    "https://169.254.169.254/latest/meta-data",
    "https://0x7f000001/fcm/send/abc",
    "https://2130706433/fcm/send/abc",
    "https://[::1]/fcm/send/abc",
    "https://[::ffff:127.0.0.1]/fcm/send/abc",
    "https://localhost/fcm/send/abc",
    "https://xn--fcm-googleapis-com.evil/fcm/send/abc",
    "https://fсm.googleapis.com/fcm/send/abc", // Cyrillic с
  ])
    assert.throws(() => parseEndpoint(endpoint), TypeError, endpoint);
});

test("rejects other schemes, credentials, ports, fragments and non-canonical URLs", () => {
  for (const endpoint of [
    "http://fcm.googleapis.com/fcm/send/abc",
    "HTTPS://fcm.googleapis.com/fcm/send/abc",
    "wss://fcm.googleapis.com/fcm/send/abc",
    "javascript:alert(1)",
    "data:text/plain,hi",
    "file:///etc/passwd",
    "//fcm.googleapis.com/fcm/send/abc",
    "https://user:pw@fcm.googleapis.com/fcm/send/abc",
    "https://user@fcm.googleapis.com/fcm/send/abc",
    "https://evil.com@fcm.googleapis.com/fcm/send/abc",
    "https://fcm.googleapis.com@evil.com/fcm/send/abc",
    "https://fcm.googleapis.com:443/fcm/send/abc",
    "https://fcm.googleapis.com:8443/fcm/send/abc",
    "https://fcm.googleapis.com/fcm/send/abc#x",
    "https://fcm.googleapis.com/fcm/send/abc?redirect=https://evil.com",
    "https://web.push.apple.com/abc?x=1",
    "https:\\\\fcm.googleapis.com\\fcm\\send\\abc",
    "https://fcm.googleapis.com\\@evil.com/fcm/send/abc",
    " https://fcm.googleapis.com/fcm/send/abc",
    "https://fcm.googleapis.com/fcm/send/abc\n",
    "https://fcm.googleapis.com/fcm/send/a\tbc",
    "https://fcm.googleapis.com/fcm/send/../../redirect",
    "https://fcm.googleapis.com/fcm/send/%2e%2e",
    "https://fcm.googleapis.com/fcm/send/a%2fb",
    "https://fcm.googleapis.com/fcm/send/a%zz",
    "https://fcm.googleapis.com/",
    "https://fcm.googleapis.com/fcm/send/",
    "https://fcm.googleapis.com/other/abc",
    "https://updates.push.services.mozilla.com/wpush/v3/abc",
    "https://web.push.apple.com/",
    "https://web.push.apple.com//abc",
    "https://wns2-par02p.notify.windows.com/w/?token=abc&url=https://evil.com",
    "https://wns2-par02p.notify.windows.com/x/?token=abc",
    "https://fcm.googleapis.com/fcm/send/" + "a".repeat(2100),
    "",
  ])
    assert.throws(
      () => parseEndpoint(endpoint),
      TypeError,
      JSON.stringify(endpoint),
    );
});

test("rejects non-string endpoints", () => {
  for (const value of [
    undefined,
    null,
    1,
    {},
    [],
    new URL(valid[0]),
    new String(valid[0]),
  ]) {
    assert.throws(() => parseEndpoint(value), TypeError);
  }
});

test("accepts a browser PushSubscription.toJSON() shape and returns a fresh copy", () => {
  const input = sub();
  const result = parseSubscription(input);
  assert.deepEqual(result, { endpoint: valid[0], keys: { auth, p256dh } });
  assert.notEqual(result.keys, input.keys);
  assert.deepEqual(
    parseSubscription(sub({ expirationTime: 1_900_000_000_000 })).keys,
    { auth, p256dh },
  );
  const { expirationTime, ...withoutExpiration } = sub();
  assert.equal(parseSubscription(withoutExpiration).endpoint, valid[0]);
  assert.equal(
    parseSubscription(JSON.parse(JSON.stringify(sub()))).keys.p256dh,
    p256dh,
  );
});

test("rejects malformed subscription objects", () => {
  const getter = sub();
  Object.defineProperty(getter, "endpoint", {
    get: () => valid[0],
    enumerable: true,
  });
  const inherited = Object.create({ endpoint: valid[0] });
  inherited.keys = { auth, p256dh };
  for (const value of [
    null,
    undefined,
    "x",
    [],
    [valid[0]],
    new Map(),
    getter,
    inherited,
    sub({ extra: 1 }),
    JSON.parse(
      `{"endpoint":"${valid[0]}","keys":{"auth":"${auth}","p256dh":"${p256dh}"},"__proto__":{}}`,
    ),
    { keys: { auth, p256dh } },
    { endpoint: valid[0] },
    sub({ endpoint: "https://evil.com/x" }),
    sub({ expirationTime: "soon" }),
    sub({ expirationTime: Infinity }),
    sub({ expirationTime: -1 }),
    sub({ keys: null }),
    sub({ keys: [] }),
    sub({ keys: { auth } }),
    sub({ keys: { p256dh } }),
    sub({ keys: { auth, p256dh, extra: "x" } }),
  ])
    assert.throws(() => parseSubscription(value), TypeError);
});

test("validates auth as 16 bytes of canonical base64url", () => {
  for (const bad of [
    "",
    1,
    null,
    randomBytes(15).toString("base64url"),
    randomBytes(17).toString("base64url"),
    randomBytes(16).toString("base64"), // may contain + or / and padding
    auth + "==",
    auth.slice(0, -1) + "B",
    "!".repeat(22),
    auth.slice(0, -1) + "+",
  ]) {
    if (bad === auth) continue;
    assert.throws(
      () => parseSubscription(sub({ keys: { auth: bad, p256dh } })),
      TypeError,
      String(bad),
    );
  }
});

test("validates p256dh as an uncompressed point on P-256", () => {
  const raw = Buffer.from(p256dh, "base64url");
  const offCurve = Buffer.from(raw);
  offCurve[64] ^= 1;
  const compressed = Buffer.from(raw);
  compressed[0] = 0x02;
  const tooLarge = Buffer.alloc(65, 0xff);
  tooLarge[0] = 0x04;
  const zero = Buffer.alloc(65);
  zero[0] = 0x04;
  for (const bad of [
    offCurve,
    compressed,
    tooLarge,
    zero,
    raw.subarray(0, 33),
    randomBytes(65),
  ]) {
    assert.throws(
      () =>
        parseSubscription(
          sub({ keys: { auth, p256dh: bad.toString("base64url") } }),
        ),
      TypeError,
    );
  }
  assert.throws(
    () =>
      parseSubscription(
        sub({ keys: { auth, p256dh: raw.toString("base64") } }),
      ),
    TypeError,
  );
  assert.throws(
    () => parseSubscription(sub({ keys: { auth, p256dh: p256dh + "=" } })),
    TypeError,
  );
  // Several fresh keys from Node's own ECDH all pass.
  for (let i = 0; i < 20; i++) {
    const key = createECDH("prime256v1");
    key.generateKeys();
    const encoded = key.getPublicKey().toString("base64url");
    assert.equal(
      parseSubscription(sub({ keys: { auth, p256dh: encoded } })).keys.p256dh,
      encoded,
    );
  }
});
