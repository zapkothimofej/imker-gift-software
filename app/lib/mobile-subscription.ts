import type DodoPayments from "dodopayments";
import type postgres from "postgres";

const plans = {
  annual: { product: "pdt_0NuExKXTfENEZxqpMhLUp", cents: 1999, interval: "Year" },
  monthly: { product: "pdt_0NuExKZY5A81QtlGLf7q4", cents: 299, interval: "Month" },
};
type Plan = keyof typeof plans;
type Action = "status" | "checkout" | "portal";

function safeLink(link: string | null | undefined, kind: "checkout" | "customer") {
  if (!link || new URL(link).origin !== "https://test." + kind + ".dodopayments.com")
    throw new Error("Unexpected sandbox URL");
  return link;
}

export async function mobileSubscription(
  sql: postgres.Sql, dodo: DodoPayments, accountId: string, action: Action, plan?: Plan,
) {
  return sql.begin(async tx => {
    // Serialize taps from different devices without locking journal writes.
    await tx`select pg_advisory_xact_lock(hashtextextended(${accountId}, 0))`;
    const [saved] = await tx`select customer_id, checkout_url, checkout_product,
      checkout_created_at > now() - interval '15 minutes' as recent
      from beta_dodo_test where account_id=${accountId}`;
    let customer: string | undefined = saved?.customer_id;
    if (!customer && action !== "checkout") return { state: "none" };

    if (customer) {
      // Read Dodo directly, including cancellations made outside the app.
      const items = dodo.subscriptions.list({ customer_id: customer });
      let state = "none";
      for await (const sub of items) {
        if (sub.customer.customer_id !== customer || !Object.values(plans).some(p => p.product === sub.product_id))
          throw new Error("Subscription mismatch");
        if (sub.status === "active") {
          state = sub.cancel_at_next_billing_date ? "ending" : "active";
          break;
        }
        if (["paused", "past_due", "on_hold"].includes(sub.status)) state = "attention";
        if (sub.status === "pending" && state === "none") state = "pending";
      }
      if (state !== "none") {
        if (state !== "pending" && saved.checkout_url)
          await tx`update beta_dodo_test set checkout_url=null where account_id=${accountId}`;
        if (action === "portal") {
          const portal = await dodo.customers.customerPortal.create(customer, { send_email: false });
          return { state, url: safeLink(portal.link, "customer") };
        }
        return { state };
      }
      if (action !== "checkout") return { state };

    }

    if (!plan) throw new Error("Missing plan");
    const { product, cents, interval } = plans[plan];
    if (saved?.recent && saved.checkout_url && saved.checkout_product === product)
      return { state: "none", url: safeLink(saved.checkout_url, "checkout") };
    const { price } = await dodo.products.retrieve(product);
    if (price.type !== "recurring_price" || price.currency !== "EUR" ||
        price.price !== cents || !price.tax_inclusive || price.payment_frequency_count !== 1 ||
        price.payment_frequency_interval !== interval || price.trial_period_days ||
        price.discount || price.discount_bps || price.purchasing_power_parity)
      throw new Error("Unexpected subscription plan");
    if (!customer) {
      // Keep real account emails out of the sandbox.
      const created = await dodo.customers.create({
        name: "Medova Test", email: "medova-" + crypto.randomUUID() + "@example.com",
      });
      customer = created.customer_id;
      await tx`insert into beta_dodo_test(account_id,customer_id) values(${accountId},${customer})`;
    }
    const session = await dodo.checkoutSessions.create({
      customer: { customer_id: customer },
      product_cart: [{ product_id: product, quantity: 1 }],
      billing_currency: "EUR",
      feature_flags: { allow_customer_editing_email: false, allow_discount_code: false },
    });
    const url = safeLink(session.checkout_url, "checkout");
    await tx`update beta_dodo_test set checkout_product=${product}, checkout_url=${url},checkout_created_at=now()
      where account_id=${accountId}`;
    return { state: "none", url };
  });
}
