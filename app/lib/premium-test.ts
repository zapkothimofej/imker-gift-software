import type postgres from "postgres";

type Subscription = {
  is_sandbox: boolean;
  expires_date: string;
  unsubscribe_detected_at?: string | null;
  refunded_at?: string | null;
};
type Subscriber = {
  entitlements: Record<string, { product_identifier: string; expires_date: string }>;
  subscriptions: Record<string, Subscription>;
};

export function testPlan(subscriber: Subscriber, now = Date.now()) {
  const entitlement = subscriber.entitlements.premium;
  if (!entitlement) return null;
  const product = entitlement.product_identifier;
  const sub = subscriber.subscriptions[product];
  if (!["premium_monthly", "premium_annual"].includes(product) ||
      sub?.is_sandbox !== true || sub.refunded_at) return null;
  const end = Math.min(Date.parse(entitlement.expires_date), Date.parse(sub.expires_date));
  if (!(end > now)) return null;
  return { product, expiresAt: new Date(end).toISOString(), cancelled: !!sub.unsubscribe_detected_at };
}

// Pull the current snapshot even for webhooks. Never trust a client or replay
// an old event over a later refund. Serialize refreshes for this customer only.
export async function refreshTestPlan(sql: postgres.Sql, key: string, account: string, get = fetch) {
  if (!key.startsWith("test_")) throw new Error("Test Store only");
  return sql.begin(async tx => {
    await tx`insert into premium_test(account_id) values (${account}) on conflict do nothing`;
    const [row] = await tx`select customer_id from premium_test where account_id=${account} for update`;
    const customer: string = row.customer_id;
    const response = await get("https://api.revenuecat.com/v1/subscribers/" + customer, {
      headers: { Authorization: "Bearer " + key, "X-Is-Sandbox": "true" },
      cache: "no-store", signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw new Error("RevenueCat unavailable");
    const plan = testPlan((await response.json()).subscriber);
    await tx`update premium_test set product=${plan?.product ?? null},
      expires_at=${plan?.expiresAt ?? null}, cancelled=${plan?.cancelled ?? false},
      checked_at=now() where account_id=${account}`;
    return { customer, active: !!plan, ...plan };
  });
}
