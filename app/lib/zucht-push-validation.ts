// Defensive validation of browser Web Push subscriptions (PushSubscription.toJSON()).
// Pure and synchronous: no network, no DNS. Anything unexpected throws.
//
// The endpoint is later used as the target of a server-side POST, so it must
// never point anywhere but a known browser push service: exact HTTPS host
// allowlist, default port, no credentials, no IP literals, no fragments and a
// canonical spelling (the string must equal its parsed form, which rules out
// backslashes, tabs, encoded tricks and port/case normalisation). Callers that
// send pushes should still use `redirect: "error"` so the service cannot
// redirect the request elsewhere.

export type PushSubscriptionKeys = { auth: string; p256dh: string };
export type ValidPushSubscription = {
  endpoint: string;
  keys: PushSubscriptionKeys;
};

const MAX_ENDPOINT_LENGTH = 2048;

type PushService = { path: RegExp; query: boolean };

// Path patterns are deliberately generic within each service's known layout.
const TOKEN_PATH = /^\/[A-Za-z0-9._~:=+%-]+(?:\/[A-Za-z0-9._~:=+%-]+)*$/;
const EXACT_HOSTS: ReadonlyMap<string, PushService> = new Map([
  // Google / Chrome, Chromium-based browsers (FCM)
  [
    "fcm.googleapis.com",
    { path: /^\/(?:fcm\/send|wp)\/[A-Za-z0-9._~:=+%-]+$/, query: false },
  ],
  // Mozilla / Firefox autopush
  [
    "updates.push.services.mozilla.com",
    { path: /^\/wpush\/v[12]\/[A-Za-z0-9._~:=+%-]+$/, query: false },
  ],
  [
    "push.services.mozilla.com",
    { path: /^\/wpush\/v[12]\/[A-Za-z0-9._~:=+%-]+$/, query: false },
  ],
  // Apple / Safari (macOS 13+, iOS 16.4+)
  ["web.push.apple.com", { path: TOKEN_PATH, query: false }],
]);

// Microsoft WNS (Edge on Windows) hands out regional hosts such as
// wns2-par02p.notify.windows.com, so this one is a single strict DNS label
// directly below notify.windows.com, never deeper.
const WNS_HOST =
  /^[a-z0-9]{1,30}(?:-[a-z0-9]{1,30}){0,4}\.notify\.windows\.com$/;
const WNS_SERVICE: PushService = { path: /^\/w\/?$/, query: true };
const WNS_QUERY = /^\?token=[A-Za-z0-9._~%+=-]+$/;

const BASE64URL = /^[A-Za-z0-9_-]+$/;

import { ECDH } from "node:crypto";
function fail(message: string): never {
  throw new TypeError(`Invalid push subscription: ${message}`);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

// Reads own data properties only: no getters, no prototype lookups, no extras.
function readFields(
  value: unknown,
  required: readonly string[],
  optional: readonly string[],
  what: string,
) {
  if (!isPlainObject(value)) fail(`${what} must be a plain object`);
  const allowed = new Set([...required, ...optional]);
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== "string" || !allowed.has(key))
      fail(`${what} has unexpected field ${String(key)}`);
  }
  const out: Record<string, unknown> = {};
  for (const key of allowed) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor) {
      if (required.includes(key)) fail(`${what}.${key} is missing`);
      continue;
    }
    if (!("value" in descriptor))
      fail(`${what}.${key} must be a data property`);
    out[key] = descriptor.value;
  }
  return out;
}

function serviceFor(hostname: string): PushService | undefined {
  return (
    EXACT_HOSTS.get(hostname) ??
    (WNS_HOST.test(hostname) ? WNS_SERVICE : undefined)
  );
}

export function parseEndpoint(value: unknown): string {
  if (typeof value !== "string") fail("endpoint must be a string");
  if (value.length === 0 || value.length > MAX_ENDPOINT_LENGTH)
    fail("endpoint has an invalid length");
  // Printable ASCII only: no whitespace, control characters, backslashes or Unicode hosts.
  if (!/^[\x21-\x7e]+$/.test(value) || value.includes("\\"))
    fail("endpoint contains forbidden characters");
  if (!value.startsWith("https://")) fail("endpoint must use https");

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    fail("endpoint is not a URL");
  }
  if (url.href !== value) fail("endpoint is not in canonical form");
  if (url.protocol !== "https:") fail("endpoint must use https");
  if (url.username !== "" || url.password !== "")
    fail("endpoint must not contain credentials");
  if (url.port !== "") fail("endpoint must use the default port");
  if (url.hash !== "" || value.includes("#"))
    fail("endpoint must not contain a fragment");
  // Hostnames below never parse as IPs, but keep IP literals out explicitly.
  if (
    url.hostname.startsWith("[") ||
    /^[0-9.]+$/.test(url.hostname) ||
    /^0x/i.test(url.hostname)
  ) {
    fail("endpoint must not use an IP address");
  }

  const service = serviceFor(url.hostname);
  if (!service) fail("endpoint host is not an allowed push service");
  if (!service.path.test(url.pathname))
    fail("endpoint path is not valid for this push service");
  if (
    url.pathname
      .split("/")
      .some((segment) => segment === "." || segment === "..")
  )
    fail("endpoint path is not valid");
  if (/%(?![0-9A-Fa-f]{2})/.test(url.pathname + url.search))
    fail("endpoint has broken percent-encoding");
  if (/%2[fF]|%5[cC]|%00/.test(url.pathname))
    fail("endpoint path contains encoded separators");
  if (service.query) {
    if (!WNS_QUERY.test(url.search))
      fail("endpoint query is not valid for this push service");
  } else if (url.search !== "" || value.includes("?")) {
    fail("endpoint must not contain a query");
  }
  return value;
}

function decodeBase64Url(value: unknown, bytes: number, what: string): Buffer {
  if (typeof value !== "string") fail(`${what} must be a string`);
  if (value.length !== Math.ceil((bytes * 4) / 3) || !BASE64URL.test(value))
    fail(`${what} is not base64url of ${bytes} bytes`);
  const decoded = Buffer.from(value, "base64url");
  // Round trip rejects non-canonical trailing bits.
  if (decoded.length !== bytes || decoded.toString("base64url") !== value)
    fail(`${what} is not canonical base64url`);
  return decoded;
}

function isP256Point(bytes: Buffer): boolean {
  if (bytes.length !== 65 || bytes[0] !== 4) return false;
  try {
    const point = ECDH.convertKey(bytes, "prime256v1");
    return Buffer.isBuffer(point) && point.equals(bytes);
  } catch {
    return false;
  }
}

export function parseSubscription(value: unknown): ValidPushSubscription {
  const fields = readFields(
    value,
    ["endpoint", "keys"],
    ["expirationTime"],
    "subscription",
  );
  const expirationTime = fields.expirationTime;
  if (
    expirationTime !== undefined &&
    expirationTime !== null &&
    !(
      typeof expirationTime === "number" &&
      Number.isFinite(expirationTime) &&
      expirationTime >= 0
    )
  ) {
    fail("subscription.expirationTime must be null or a timestamp");
  }
  const endpoint = parseEndpoint(fields.endpoint);
  const keys = readFields(
    fields.keys,
    ["auth", "p256dh"],
    [],
    "subscription.keys",
  );
  const auth = keys.auth as string;
  const p256dh = keys.p256dh as string;
  decodeBase64Url(auth, 16, "keys.auth");
  if (!isP256Point(decodeBase64Url(p256dh, 65, "keys.p256dh")))
    fail("keys.p256dh is not an uncompressed P-256 public key");
  return { endpoint, keys: { auth, p256dh } };
}
