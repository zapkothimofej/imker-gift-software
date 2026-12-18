import type postgres from "postgres";

export type PushLang = "de" | "ru";
export type PushSubscription = {
  endpoint: string;
  keys: { auth: string; p256dh: string };
};
export type PushRecipient = {
  accountId: string;
  subscription: PushSubscription;
  lang: PushLang;
  data: Record<string, unknown>;
};

const key = (v: unknown) =>
  typeof v === "string" && v.length > 0 && v.length <= 256;

function check(subscription: PushSubscription, lang: PushLang) {
  const { endpoint, keys } = subscription ?? {};
  if (
    typeof endpoint !== "string" ||
    endpoint.length > 2048 ||
    !/^https:\/\/[^\s]+$/.test(endpoint) ||
    !key(keys?.auth) ||
    !key(keys?.p256dh)
  )
    throw new Error("Invalid push subscription");
  if (lang !== "de" && lang !== "ru") throw new Error("Invalid push language");
}

function isoDay(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Invalid day");
  return day;
}

/** Stores or refreshes the subscription. False if the endpoint belongs to another account. */
export async function subscribe(
  sql: postgres.Sql,
  accountId: string,
  subscription: PushSubscription,
  lang: PushLang,
) {
  check(subscription, lang);
  const { endpoint, keys } = subscription;
  const rows =
    await sql`insert into beta_zucht_push (endpoint,account_id,auth,p256dh,lang)
    values (${endpoint},${accountId},${keys.auth},${keys.p256dh},${lang})
    on conflict (endpoint) do update set auth=excluded.auth, p256dh=excluded.p256dh,
      lang=excluded.lang, updated_at=now()
    where beta_zucht_push.account_id=excluded.account_id
    returning 1`;
  return rows.length === 1;
}

export async function unsubscribe(
  sql: postgres.Sql,
  accountId: string,
  endpoint: string,
) {
  const rows = await sql`delete from beta_zucht_push
    where account_id=${accountId} and endpoint=${endpoint} returning 1`;
  return rows.length === 1;
}

export async function recipients(sql: postgres.Sql): Promise<PushRecipient[]> {
  const rows =
    await sql`select p.account_id, p.endpoint, p.auth, p.p256dh, p.lang, z.data
    from beta_zucht_push p join beta_zucht z on z.account_id=p.account_id
    order by p.account_id, p.endpoint`;
  return rows.map((r) => ({
    accountId: r.account_id as string,
    subscription: {
      endpoint: r.endpoint as string,
      keys: { auth: r.auth as string, p256dh: r.p256dh as string },
    },
    lang: r.lang as PushLang,
    data:
      r.data && typeof r.data === "object" && !Array.isArray(r.data)
        ? (r.data as Record<string, unknown>)
        : {},
  }));
}

/**
 * Atomically takes the send for endpoint+day. True for exactly one caller while the
 * 10 minute lease runs; after a crash the lease expires and the next run may retry.
 * False once delivered, while another run holds the lease, or if not subscribed.
 */
export async function claim(
  sql: postgres.Sql,
  accountId: string,
  endpoint: string,
  day: string,
) {
  const rows =
    await sql`insert into beta_zucht_push_sends (endpoint,day,account_id,leased_until)
    select endpoint, ${isoDay(day)}::date, account_id, now() + interval '10 minutes'
    from beta_zucht_push where account_id=${accountId} and endpoint=${endpoint}
    on conflict (endpoint,day) do update set account_id=excluded.account_id,
      leased_until=excluded.leased_until
    where beta_zucht_push_sends.delivered_at is null
      and beta_zucht_push_sends.leased_until <= now()
    returning 1`;
  return rows.length === 1;
}

/** Drops an undelivered claim after a temporary failure so the next run retries at once. */
export async function release(
  sql: postgres.Sql,
  accountId: string,
  endpoint: string,
  day: string,
) {
  const rows = await sql`delete from beta_zucht_push_sends
    where account_id=${accountId} and endpoint=${endpoint} and day=${isoDay(day)}::date
      and delivered_at is null returning 1`;
  return rows.length === 1;
}

/** Marks the claimed send as final; later claims for that day return false. */
export async function delivered(
  sql: postgres.Sql,
  accountId: string,
  endpoint: string,
  day: string,
) {
  const rows = await sql`update beta_zucht_push_sends set delivered_at=now()
    where account_id=${accountId} and endpoint=${endpoint} and day=${isoDay(day)}::date
      and delivered_at is null returning 1`;
  return rows.length === 1;
}
