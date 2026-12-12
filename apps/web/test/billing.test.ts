import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import {
  assertSiteAllowed,
  billingConfig,
  cancelLocalPlan,
  createSite,
  getBilling,
  handleStripeWebhook,
  openBillingPortal,
  signStripePayload,
  startCheckout,
  verifyStripeSignature,
  type Session,
} from "../lib/server";
import { NOW, makeAccount } from "./helpers";

/** Billing (added Dec 12): Stripe in test mode only, plan limits, and the webhook. */

const refused = (p: Promise<unknown>, code: string) => expect(p).rejects.toMatchObject({ code });
const WHSEC = "whsec_test_secret";
const STRIPE = {
  BILLING_MODE: "stripe",
  APP_ORIGIN: "https://app.example.test",
  STRIPE_SECRET_KEY: "sk_test_abc",
  STRIPE_WEBHOOK_SECRET: WHSEC,
  STRIPE_PRICE_SHOP: "price_shop",
  STRIPE_PRICE_AGENCY: "price_agency",
};
const stripeEnv = { ...env, ...STRIPE };
const localEnv = { ...env, BILLING_MODE: "local", APP_ORIGIN: "http://localhost:5173" };

let a: { id: string; name: string; email: string };
let session: Session;
let calls: { url: string; body: URLSearchParams }[];
const rand = () => Math.random().toString(36).slice(2, 10);

/** A fake Stripe API answering with `answer`, recording each call. */
const fakeStripe =
  (answer: Record<string, unknown>, status = 200): typeof fetch =>
  async (input, init) => {
    calls.push({ url: String(input), body: new URLSearchParams(String(init?.body ?? "")) });
    return new Response(JSON.stringify(answer), { status });
  };

const at = (offsetS = 0) => new Date(NOW.getTime() + offsetS * 1000);
let eventN = 0;
function subEvent(type: string, sub: Partial<{ status: string; price: string; account: string; customer: string; cancel: boolean }>, createdOffset = 0) {
  return {
    id: `evt_${rand()}${eventN++}`,
    type,
    created: Math.floor(NOW.getTime() / 1000) + createdOffset,
    data: {
      object: {
        id: `sub_${a.id}`,
        customer: sub.customer ?? `cus_${a.id}`,
        status: sub.status ?? "active",
        cancel_at_period_end: sub.cancel ?? false,
        current_period_end: Math.floor(NOW.getTime() / 1000) + 30 * 86400,
        metadata: { account_id: sub.account ?? a.id },
        items: { data: [{ price: { id: sub.price ?? "price_agency" } }] },
      },
    },
  };
}
async function deliver(event: unknown, now = NOW, secret = WHSEC) {
  const body = JSON.stringify(event);
  return handleStripeWebhook(stripeEnv, body, await signStripePayload(body, secret, now), now);
}
const planOf = async () => (await getBilling(env, a.id)).plan;

beforeEach(async () => {
  calls = [];
  a = await makeAccount("Billing Agency");
  session = { userId: `usr_${rand()}`, accountId: a.id, email: a.email, accountName: a.name, role: "owner" };
});

describe("billing settings", () => {
  it("are off unless set, and refuse live Stripe keys", () => {
    expect(billingConfig({})).toEqual({ mode: "off" });
    expect(billingConfig({ ...STRIPE, STRIPE_SECRET_KEY: "sk_live_123" })).toMatchObject({ mode: "off", problem: expect.stringContaining("test mode only") });
    expect(billingConfig({ ...STRIPE, STRIPE_SECRET_KEY: "rk_live_123" }).mode).toBe("off");
    expect(billingConfig({ ...STRIPE, STRIPE_PRICE_SHOP: "" }).mode).toBe("off");
    expect(billingConfig(STRIPE)).toMatchObject({ mode: "stripe", prices: { shop: "price_shop", agency: "price_agency" } });
  });

  it("allow local billing on localhost only", () => {
    expect(billingConfig({ BILLING_MODE: "local", APP_ORIGIN: "http://localhost:5173" }).mode).toBe("local");
    expect(billingConfig({ BILLING_MODE: "local", APP_ORIGIN: "https://themejs.example" }).mode).toBe("off");
  });
});

describe("checkout", () => {
  it("opens a Stripe Checkout page for the plan's price, tied to the account", async () => {
    const url = await startCheckout(stripeEnv, session, "shop", NOW, fakeStripe({ url: "https://checkout.stripe.com/c/pay/cs_test_1" }));
    expect(url).toBe("https://checkout.stripe.com/c/pay/cs_test_1");
    expect(calls[0]!.url).toBe("https://api.stripe.com/v1/checkout/sessions");
    const body = Object.fromEntries(calls[0]!.body);
    expect(body).toMatchObject({
      mode: "subscription",
      "line_items[0][price]": "price_shop",
      client_reference_id: a.id,
      "subscription_data[metadata][account_id]": a.id,
      customer_email: a.email,
      success_url: "https://app.example.test/billing?checkout=done",
    });
  });

  it("refuses an unknown plan, billing that is off, and a strange answer from Stripe", async () => {
    await refused(startCheckout(stripeEnv, session, "enterprise", NOW, fakeStripe({})), "invalid");
    await refused(startCheckout(env, session, "shop", NOW, fakeStripe({})), "unavailable");
    await refused(startCheckout(stripeEnv, session, "shop", NOW, fakeStripe({ url: "https://evil.example/pay" })), "unavailable");
    await refused(startCheckout(stripeEnv, session, "shop", NOW, fakeStripe({ error: { message: "no" } }, 402)), "unavailable");
    await refused(startCheckout({ ...stripeEnv, STRIPE_SECRET_KEY: "sk_live_x" }, session, "shop", NOW, fakeStripe({ url: "https://checkout.stripe.com/x" })), "unavailable");
    expect(calls).toHaveLength(2);
  });

  it("sends a paying owner to Stripe's billing page instead of a second checkout", async () => {
    await deliver(subEvent("customer.subscription.created", { price: "price_shop" }));
    await refused(startCheckout(stripeEnv, session, "agency", NOW, fakeStripe({ url: "https://checkout.stripe.com/x" })), "conflict");
    expect(await openBillingPortal(stripeEnv, a.id, fakeStripe({ url: "https://billing.stripe.com/p/session/1" }))).toBe("https://billing.stripe.com/p/session/1");
    expect(Object.fromEntries(calls[0]!.body)).toEqual({ customer: `cus_${a.id}`, return_url: "https://app.example.test/billing" });
    await refused(openBillingPortal(stripeEnv, a.id, fakeStripe({ url: "https://checkout.stripe.com/elsewhere" })), "unavailable");
  });
});

describe("Stripe's webhook", () => {
  it("checks the signature and its age", async () => {
    const body = JSON.stringify(subEvent("customer.subscription.created", {}));
    expect(await verifyStripeSignature(body, await signStripePayload(body, WHSEC, NOW), WHSEC, NOW)).toBe(true);
    expect(await verifyStripeSignature(body, await signStripePayload(body, WHSEC, NOW), WHSEC, at(301))).toBe(false);
    expect(await verifyStripeSignature(body + "x", await signStripePayload(body, WHSEC, NOW), WHSEC, NOW)).toBe(false);
    expect(await verifyStripeSignature(body, "t=1,v1=00", WHSEC, NOW)).toBe(false);
    expect(await verifyStripeSignature(body, null, WHSEC, NOW)).toBe(false);
    expect((await deliver(subEvent("customer.subscription.created", {}), NOW, "whsec_other")).status).toBe(400);
    expect(await planOf()).toBe("trial");
    expect((await handleStripeWebhook(env, body, "t=1,v1=00", NOW)).status).toBe(503);
  });

  it("sets the plan from the price, and handles each event once", async () => {
    const created = subEvent("customer.subscription.created", { price: "price_agency" });
    expect(await deliver(created)).toEqual({ status: 200, body: "Applied" });
    expect(await getBilling(env, a.id)).toMatchObject({ plan: "agency", siteLimit: 20, subscription: { provider: "stripe", plan: "agency", status: "active" } });
    // The same event again changes nothing, even after the plan moved on.
    await deliver(subEvent("customer.subscription.updated", { price: "price_shop" }, 10));
    expect(await deliver(created)).toEqual({ status: 200, body: "Already handled" });
    expect(await planOf()).toBe("shop");
  });

  it("ignores an older event that arrives late", async () => {
    await deliver(subEvent("customer.subscription.updated", { price: "price_shop" }, 20));
    await deliver(subEvent("customer.subscription.created", { price: "price_agency" }, 0));
    expect(await planOf()).toBe("shop");
  });

  it("keeps the plan while a payment is retried, and ends it when the subscription ends", async () => {
    await deliver(subEvent("customer.subscription.created", { price: "price_agency" }));
    await deliver(subEvent("customer.subscription.updated", { status: "past_due" }, 5));
    expect(await planOf()).toBe("agency");
    await deliver(subEvent("customer.subscription.deleted", { status: "canceled" }, 10));
    expect(await getBilling(env, a.id)).toMatchObject({ plan: "trial", subscription: { status: "canceled" } });
  });

  it("ignores unknown prices and other accounts' IDs", async () => {
    expect((await deliver(subEvent("customer.subscription.created", { price: "price_other" }))).body).toBe("Unknown account or price");
    expect((await deliver(subEvent("customer.subscription.created", { account: "acc_nobody", customer: "cus_nobody" }))).body).toBe("Unknown account or price");
    expect(await planOf()).toBe("trial");
  });

  it("finds the account by its Stripe customer when the metadata is missing", async () => {
    await deliver(subEvent("customer.subscription.created", { price: "price_shop" }));
    await deliver(subEvent("customer.subscription.updated", { price: "price_agency", account: "" }, 5));
    expect(await planOf()).toBe("agency");
  });
});

describe("site limits", () => {
  it("leave trial accounts as they are and stop new sites past a paid plan's limit", async () => {
    await createSite(env, a.id, `one-${rand()}.example.com`, NOW);
    await createSite(env, a.id, `two-${rand()}.example.com`, NOW);
    await assertSiteAllowed(env, a.id);
    await deliver(subEvent("customer.subscription.created", { price: "price_shop" }));
    // Both sites keep working on Shop (1 site), but no third can be added.
    expect((await getBilling(env, a.id)).sites).toBe(2);
    await refused(createSite(env, a.id, `three-${rand()}.example.com`, NOW), "forbidden");
    await deliver(subEvent("customer.subscription.updated", { price: "price_agency" }, 5));
    await createSite(env, a.id, `three-${rand()}.example.com`, NOW);
  });
});

describe("local test billing", () => {
  it("applies a plan at once and cancels it, with no Stripe calls", async () => {
    expect(await startCheckout(localEnv, session, "shop", NOW, fakeStripe({}))).toBe("http://localhost:5173/billing?checkout=done");
    expect(await getBilling(env, a.id)).toMatchObject({ plan: "shop", subscription: { provider: "local", status: "active" } });
    await refused(startCheckout(localEnv, session, "shop", at(1), fakeStripe({})), "conflict");
    await startCheckout(localEnv, session, "agency", at(2), fakeStripe({}));
    expect(await planOf()).toBe("agency");
    await cancelLocalPlan(localEnv, a.id, at(3));
    expect(await planOf()).toBe("trial");
    await refused(cancelLocalPlan(stripeEnv, a.id, at(4)), "unavailable");
    expect(calls).toHaveLength(0);
  });
});
