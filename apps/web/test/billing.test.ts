import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import {
  accountPlan,
  assertSiteAllowed,
  billingConfig,
  cancelLocalPlan,
  checkWebhookAuth,
  createSite,
  endTrialsIfBilling,
  getBilling,
  handleChargebeeWebhook,
  openBillingPortal,
  startCheckout,
  type Session,
} from "../lib/server";
import { NOW, makeAccount } from "./helpers";

/** Billing (Dec 13): Chargebee with Paystack, on Chargebee's test site only; plan limits and the webhook. */

const refused = (p: Promise<unknown>, code: string) => expect(p).rejects.toMatchObject({ code });
const PASSWORD = "a-long-webhook-password";
const CB = {
  BILLING_MODE: "chargebee",
  APP_ORIGIN: "https://app.example.test",
  CHARGEBEE_SITE: "themejs-test",
  CHARGEBEE_API_KEY: "test_abc",
  CHARGEBEE_WEBHOOK_USER: "themejs",
  CHARGEBEE_WEBHOOK_PASSWORD: PASSWORD,
  CHARGEBEE_PRICE_SHOP_MONTH: "shop-USD-monthly",
  CHARGEBEE_PRICE_SHOP_YEAR: "shop-USD-yearly",
  CHARGEBEE_PRICE_AGENCY_MONTH: "agency-USD-monthly",
  CHARGEBEE_PRICE_AGENCY_YEAR: "agency-USD-yearly",
};
const cbEnv = { ...env, ...CB };
const localEnv = { ...env, BILLING_MODE: "local", APP_ORIGIN: "http://localhost:5173" };
const AUTH = `Basic ${btoa(`themejs:${PASSWORD}`)}`;

let a: { id: string; name: string; email: string };
let session: Session;
let calls: { url: string; method: string; auth: string | null; body: URLSearchParams }[];
const rand = () => Math.random().toString(36).slice(2, 10);

/** A fake Chargebee API: answers `answer`, or for GET events/{id} the event stored in `events`. */
const events = new Map<string, unknown>();
const fakeChargebee =
  (answer: Record<string, unknown> = {}, status = 200): typeof fetch =>
  async (input, init) => {
    const url = String(input);
    calls.push({ url, method: init?.method ?? "GET", auth: new Headers(init?.headers).get("authorization"), body: new URLSearchParams(String(init?.body ?? "")) });
    const id = /\/events\/([^/?]+)$/.exec(url)?.[1];
    if (id) return events.has(id) ? Response.json({ event: events.get(id) }) : Response.json({ api_error_code: "resource_not_found" }, { status: 404 });
    return new Response(JSON.stringify(answer), { status });
  };

const at = (offsetS = 0) => new Date(NOW.getTime() + offsetS * 1000);
let eventN = 0;
/** A Chargebee subscription event, stored in the fake API so the handler can fetch it again. */
function subEvent(type: string, sub: Partial<{ status: string; price: string; customer: string }> = {}, versionOffset = 0) {
  const event = {
    id: `ev_${rand()}${eventN++}`,
    event_type: type,
    occurred_at: Math.floor(NOW.getTime() / 1000),
    api_version: "v2",
    content: {
      subscription: {
        id: `sub_${a.id}`,
        customer_id: sub.customer ?? a.id,
        status: sub.status ?? "active",
        current_term_end: Math.floor(NOW.getTime() / 1000) + 30 * 86400,
        resource_version: NOW.getTime() + versionOffset,
        subscription_items: [{ item_price_id: sub.price ?? "agency-USD-monthly", item_type: "plan", quantity: 1 }],
      },
    },
  };
  events.set(event.id, event);
  return event;
}
const deliver = (event: { id: string }, auth: string | null = AUTH, body = JSON.stringify(event)) => handleChargebeeWebhook(cbEnv, body, auth, NOW, fakeChargebee());
const planOf = async () => (await getBilling(env, a.id)).plan;

beforeEach(async () => {
  calls = [];
  a = await makeAccount("Billing Agency", "trial");
  session = { userId: `usr_${rand()}`, accountId: a.id, email: a.email, accountName: a.name, role: "owner" };
});

describe("billing settings", () => {
  it("are off unless set, and refuse live Chargebee keys", () => {
    expect(billingConfig({})).toEqual({ mode: "off" });
    expect(billingConfig({ ...CB, CHARGEBEE_API_KEY: "live_123" })).toMatchObject({ mode: "off", problem: expect.stringContaining("live") });
    expect(billingConfig({ ...CB, CHARGEBEE_PRICE_SHOP_YEAR: "" }).mode).toBe("off");
    expect(billingConfig({ ...CB, CHARGEBEE_WEBHOOK_PASSWORD: "short" }).mode).toBe("off");
    expect(billingConfig({ ...CB, CHARGEBEE_SITE: "evil.example/x" }).mode).toBe("off");
    expect(billingConfig(CB)).toMatchObject({ mode: "chargebee", access: { site: "themejs-test" }, prices: { shop: { year: "shop-USD-yearly" } } });
  });

  it("allow local billing on localhost only", () => {
    expect(billingConfig({ BILLING_MODE: "local", APP_ORIGIN: "http://localhost:5173" }).mode).toBe("local");
    expect(billingConfig({ BILLING_MODE: "local", APP_ORIGIN: "https://themejs.example" }).mode).toBe("off");
  });
});

describe("checkout", () => {
  it("opens Chargebee's checkout for the plan and interval, with the account as the customer", async () => {
    const page = "https://themejs-test.chargebee.com/pages/v4/abc/";
    expect(await startCheckout(cbEnv, session, "shop", "year", NOW, fakeChargebee({ hosted_page: { url: page } }))).toBe(page);
    expect(calls[0]).toMatchObject({ url: "https://themejs-test.chargebee.com/api/v2/hosted_pages/checkout_new_for_items", method: "POST", auth: `Basic ${btoa("test_abc:")}` });
    expect(Object.fromEntries(calls[0]!.body)).toEqual({
      "subscription_items[item_price_id][0]": "shop-USD-yearly",
      "subscription_items[quantity][0]": "1",
      "customer[id]": a.id,
      "customer[email]": a.email,
      redirect_url: "https://app.example.test/billing?checkout=done",
      cancel_url: "https://app.example.test/billing?checkout=cancelled",
    });
    await startCheckout(cbEnv, session, "agency", "something", NOW, fakeChargebee({ hosted_page: { url: page } }));
    expect(calls[1]!.body.get("subscription_items[item_price_id][0]")).toBe("agency-USD-monthly");
  });

  it("refuses an unknown plan, billing that is off, a live key, and a strange answer", async () => {
    await refused(startCheckout(cbEnv, session, "enterprise", "month", NOW, fakeChargebee()), "invalid");
    await refused(startCheckout(env, session, "shop", "month", NOW, fakeChargebee()), "unavailable");
    await refused(startCheckout({ ...cbEnv, CHARGEBEE_API_KEY: "live_x" }, session, "shop", "month", NOW, fakeChargebee()), "unavailable");
    await refused(startCheckout(cbEnv, session, "shop", "month", NOW, fakeChargebee({ hosted_page: { url: "https://evil.example/pay" } })), "unavailable");
    await refused(startCheckout(cbEnv, session, "shop", "month", NOW, fakeChargebee({ api_error_code: "x" }, 400)), "unavailable");
    expect(calls).toHaveLength(2);
  });

  it("sends a paying owner to Chargebee's billing page instead of a second checkout", async () => {
    await deliver(subEvent("subscription_created", { price: "shop-USD-monthly" }));
    calls = [];
    await refused(startCheckout(cbEnv, session, "agency", "month", NOW, fakeChargebee()), "conflict");
    const portal = "https://themejs-test.chargebeeportal.com/portal/access/tok";
    expect(await openBillingPortal(cbEnv, a.id, fakeChargebee({ portal_session: { access_url: portal } }))).toBe(portal);
    expect(Object.fromEntries(calls[0]!.body)).toEqual({ "customer[id]": a.id, redirect_url: "https://app.example.test/billing" });
    await refused(openBillingPortal(cbEnv, a.id, fakeChargebee({ portal_session: { access_url: "https://themejs-test.chargebee.com.evil.example/" } })), "unavailable");
  });
});

describe("Chargebee's webhook", () => {
  it("needs the Basic Auth set in Chargebee", async () => {
    expect(checkWebhookAuth(AUTH, "themejs", PASSWORD)).toBe(true);
    expect(checkWebhookAuth(`Basic ${btoa("themejs:wrong")}`, "themejs", PASSWORD)).toBe(false);
    expect(checkWebhookAuth("Basic !!!", "themejs", PASSWORD)).toBe(false);
    expect(checkWebhookAuth(null, "themejs", PASSWORD)).toBe(false);
    expect((await deliver(subEvent("subscription_created"), null)).status).toBe(401);
    expect((await handleChargebeeWebhook(env, "{}", AUTH, NOW, fakeChargebee())).status).toBe(503);
    expect(await planOf()).toBe("trial");
    expect(calls).toHaveLength(0);
  });

  it("trusts only the copy of the event fetched from Chargebee, not the body", async () => {
    const real = subEvent("subscription_created", { price: "shop-USD-monthly" });
    const forged = { ...real, content: { subscription: { ...real.content.subscription, subscription_items: [{ item_price_id: "agency-USD-yearly", item_type: "plan" }] } } };
    expect(await deliver(real, AUTH, JSON.stringify(forged))).toEqual({ status: 200, body: "Applied" });
    expect(calls[0]).toMatchObject({ url: `https://themejs-test.chargebee.com/api/v2/events/${real.id}`, method: "GET" });
    expect(await planOf()).toBe("shop");
    // An event Chargebee does not know is refused, and Chargebee is asked to retry when it cannot be reached.
    expect((await deliver({ id: "ev_made_up" })).status).toBe(503);
    expect((await deliver({ id: "../../customers" } as { id: string })).status).toBe(400);
  });

  it("sets the plan and interval from the item price, and handles each event once", async () => {
    const created = subEvent("subscription_created", { price: "agency-USD-yearly" });
    await deliver(created);
    expect(await getBilling(env, a.id)).toMatchObject({ plan: "agency", siteLimit: 20, subscription: { provider: "chargebee", plan: "agency", interval: "year", status: "active" } });
    await deliver(subEvent("subscription_changed", { price: "shop-USD-monthly" }, 10));
    expect(await deliver(created)).toEqual({ status: 200, body: "Already handled" });
    expect(await planOf()).toBe("shop");
  });

  it("ignores an older change that arrives late", async () => {
    await deliver(subEvent("subscription_changed", { price: "shop-USD-monthly" }, 20));
    await deliver(subEvent("subscription_created", { price: "agency-USD-monthly" }, 0));
    expect(await planOf()).toBe("shop");
  });

  it("keeps the plan through a scheduled cancellation, and stops the themes when it ends", async () => {
    const site = await createSite(env, a.id, `cb-${rand()}.example.com`, NOW);
    await deliver(subEvent("subscription_created"));
    await deliver(subEvent("subscription_cancellation_scheduled", { status: "non_renewing" }, 5));
    expect(await getBilling(env, a.id)).toMatchObject({ plan: "agency", themesOff: false, subscription: { cancelAtPeriodEnd: true } });
    await deliver(subEvent("subscription_cancelled", { status: "cancelled" }, 10));
    expect(await getBilling(env, a.id)).toMatchObject({ plan: "trial", themesOff: true, subscription: { status: "cancelled" } });
    // Choosing a plan again brings them back.
    await deliver(subEvent("subscription_reactivated", { status: "active" }, 20));
    expect(await getBilling(env, a.id)).toMatchObject({ plan: "agency", themesOff: false });
    expect(site.id).toBeTruthy();
  });

  it("ignores unknown item prices and customers that are not accounts", async () => {
    expect((await deliver(subEvent("subscription_created", { price: "other-USD" }))).body).toBe("Unknown account or item price");
    expect((await deliver(subEvent("subscription_created", { customer: "acc_nobody" }))).body).toBe("Unknown account or item price");
    expect(await planOf()).toBe("trial");
  });
});

describe("plan limits", () => {
  it("allow 3 sites on the trial and 1 on Shop, and keep sites past a smaller plan's limit", async () => {
    for (const n of ["one", "two", "three"]) await createSite(env, a.id, `${n}-${rand()}.example.com`, NOW);
    await refused(createSite(env, a.id, `four-${rand()}.example.com`, NOW), "forbidden");
    await deliver(subEvent("subscription_created", { price: "shop-USD-monthly" }));
    expect((await getBilling(env, a.id)).sites).toBe(3);
    await expect(assertSiteAllowed(env, a.id)).rejects.toMatchObject({ message: expect.stringContaining("Agency") });
    await deliver(subEvent("subscription_changed", { price: "agency-USD-monthly" }, 5));
    await createSite(env, a.id, `four-${rand()}.example.com`, NOW);
  });
});

describe("the trial", () => {
  it("lasts 14 days from sign-up", async () => {
    expect((await accountPlan(env, a.id)).trialEndsAt).toBe("2026-12-24T12:00:00.000Z");
  });

  it("stops the themes when it ends, only where billing is set up", async () => {
    const after = new Date("2026-12-25T00:00:00.000Z");
    expect(await endTrialsIfBilling(env, after)).toBe(0); // Billing off: nobody could pay, so trials go on.
    expect(await endTrialsIfBilling(localEnv, new Date("2026-12-20T00:00:00.000Z"))).toBe(0);
    expect(await endTrialsIfBilling(localEnv, after)).toBeGreaterThanOrEqual(1);
    expect((await accountPlan(env, a.id)).themesOff).toBe(true);
    expect(await endTrialsIfBilling(localEnv, after)).toBe(0); // Once.
  });
});

describe("local test billing", () => {
  it("applies a plan at once and cancels it, with no Chargebee calls", async () => {
    expect(await startCheckout(localEnv, session, "shop", "month", NOW, fakeChargebee())).toBe("http://localhost:5173/billing?checkout=done");
    expect(await getBilling(env, a.id)).toMatchObject({ plan: "shop", subscription: { provider: "local", status: "active", interval: "month" } });
    await refused(startCheckout(localEnv, session, "shop", "month", at(1), fakeChargebee()), "conflict");
    await startCheckout(localEnv, session, "agency", "year", at(2), fakeChargebee());
    expect(await getBilling(env, a.id)).toMatchObject({ plan: "agency", subscription: { interval: "year" } });
    await cancelLocalPlan(localEnv, a.id, at(3));
    expect(await getBilling(env, a.id)).toMatchObject({ plan: "trial", themesOff: true });
    await refused(cancelLocalPlan(cbEnv, a.id, at(4)), "unavailable");
    expect(calls).toHaveLength(0);
  });
});
