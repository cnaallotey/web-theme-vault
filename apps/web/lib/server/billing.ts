import { chargebeePost, type ChargebeeAccess, type Fetch } from "./chargebee";
import { AppError } from "./errors";
import { endTrials, setThemesShowing } from "./plan-state";
import { isInterval, isPaidPlan, limitMessage, PLANS, plural, trialEnd, type Interval, type PaidPlan, type Plan } from "./plans";
import type { Bindings, Session } from "./types";

/**
 * Billing (Dec 13): Chargebee manages the subscriptions for every buyer, with
 * Paystack as its card gateway; US dollars, cards only, monthly or yearly. Stripe
 * (Dec 12) is gone. "local" mode applies a plan at once with no payment, for
 * trying the flow on localhost.
 *
 * Live Chargebee keys are refused until the go-live question in the spec is
 * answered. accounts.plan stays the plan everything else reads; Chargebee tells
 * us about changes through its webhook (billing-webhook.ts).
 */

interface BillingVars {
  APP_ORIGIN?: string;
  /** "off" (default), "chargebee" or "local" (localhost only, no payment). */
  BILLING_MODE?: string;
  /** The Chargebee site name, as in https://{site}.chargebee.com. */
  CHARGEBEE_SITE?: string;
  /** Secret. A full-access API key of the test site (test_…). */
  CHARGEBEE_API_KEY?: string;
  /** Secret. The Basic Auth user name and password set on the webhook in Chargebee. */
  CHARGEBEE_WEBHOOK_USER?: string;
  CHARGEBEE_WEBHOOK_PASSWORD?: string;
  /** Chargebee item price IDs for each plan, monthly and yearly. */
  CHARGEBEE_PRICE_SHOP_MONTH?: string;
  CHARGEBEE_PRICE_SHOP_YEAR?: string;
  CHARGEBEE_PRICE_AGENCY_MONTH?: string;
  CHARGEBEE_PRICE_AGENCY_YEAR?: string;
}

export type PriceIds = Record<PaidPlan, Record<Interval, string>>;

export type BillingConfig =
  | { mode: "off"; problem?: string }
  | { mode: "local" }
  | { mode: "chargebee"; access: ChargebeeAccess; webhookUser: string; webhookPassword: string; prices: PriceIds };

const isLocalOrigin = (o: string | undefined) => !!o && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
const PRICE_ID = /^[A-Za-z0-9_.-]{1,100}$/;

/** Which billing runs, from the Worker's settings. Anything missing, or a live key, turns billing off with the reason. */
export function billingConfig(envIn: object): BillingConfig {
  const env = envIn as BillingVars;
  const mode = env.BILLING_MODE ?? "off";
  if (mode === "local") {
    return isLocalOrigin(env.APP_ORIGIN) ? { mode: "local" } : { mode: "off", problem: "Local billing only works on localhost." };
  }
  if (mode !== "chargebee") return { mode: "off" };
  const site = env.CHARGEBEE_SITE ?? "";
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(site)) return { mode: "off", problem: "CHARGEBEE_SITE is missing." };
  const apiKey = env.CHARGEBEE_API_KEY ?? "";
  if (apiKey.startsWith("live_")) return { mode: "off", problem: "A live Chargebee key is set. Billing runs on the test site until going live is decided, so it is off." };
  if (!apiKey.startsWith("test_")) return { mode: "off", problem: "CHARGEBEE_API_KEY is missing or is not a test site key." };
  const webhookUser = env.CHARGEBEE_WEBHOOK_USER ?? "";
  const webhookPassword = env.CHARGEBEE_WEBHOOK_PASSWORD ?? "";
  if (!webhookUser || webhookPassword.length < 16) return { mode: "off", problem: "CHARGEBEE_WEBHOOK_USER and a CHARGEBEE_WEBHOOK_PASSWORD of 16 or more characters are needed." };
  const prices: PriceIds = {
    shop: { month: env.CHARGEBEE_PRICE_SHOP_MONTH ?? "", year: env.CHARGEBEE_PRICE_SHOP_YEAR ?? "" },
    agency: { month: env.CHARGEBEE_PRICE_AGENCY_MONTH ?? "", year: env.CHARGEBEE_PRICE_AGENCY_YEAR ?? "" },
  };
  if (![prices.shop.month, prices.shop.year, prices.agency.month, prices.agency.year].every((p) => PRICE_ID.test(p))) {
    return { mode: "off", problem: "Set the four CHARGEBEE_PRICE_ item price IDs." };
  }
  return { mode: "chargebee", access: { site, apiKey }, webhookUser, webhookPassword, prices };
}

/** Which plan and interval a Chargebee item price ID stands for. */
export function planOfPrice(prices: PriceIds, id: unknown): { plan: PaidPlan; interval: Interval } | null {
  for (const plan of ["shop", "agency"] as const) {
    for (const interval of ["month", "year"] as const) if (prices[plan][interval] === id) return { plan, interval };
  }
  return null;
}

export interface Subscription {
  provider: "chargebee" | "local";
  plan: PaidPlan;
  interval: Interval;
  status: string;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
}

export interface BillingSummary {
  plan: Plan;
  sites: number;
  siteLimit: number | null;
  trialEndsAt: string;
  /** True while the account's themes are not shown on its sites. */
  themesOff: boolean;
  subscription: Subscription | null;
}

/**
 * Statuses where the plan is in force. non_renewing is a cancellation that takes
 * effect at the end of the paid period. During dunning (a failed renewal being
 * retried) Chargebee keeps the subscription active.
 */
export const IN_FORCE = new Set(["active", "in_trial", "non_renewing"]);
/** Statuses that end the plan: the themes stop showing. "canceled" is a Dec 12 local test plan. */
const ENDED = new Set(["cancelled", "canceled", "paused", "transferred"]);

export async function getBilling(env: Bindings, accountId: string): Promise<BillingSummary> {
  const row = await env.DB.prepare(
    `SELECT a.plan, a.trial_ends_at, a.created_at, a.themes_off_at, (SELECT COUNT(*) FROM sites WHERE account_id = a.id) AS sites,
            s.provider, s.plan AS sub_plan, s.billing_interval, s.status, s.current_period_end, s.cancel_at_period_end
     FROM accounts a LEFT JOIN subscriptions s ON s.account_id = a.id WHERE a.id = ?`,
  )
    .bind(accountId)
    .first<{
      plan: Plan;
      trial_ends_at: string | null;
      created_at: string;
      themes_off_at: string | null;
      sites: number;
      provider: "chargebee" | "local" | null;
      sub_plan: PaidPlan | null;
      billing_interval: Interval | null;
      status: string | null;
      current_period_end: string | null;
      cancel_at_period_end: number | null;
    }>();
  if (!row) throw new AppError("not_found", "Account not found");
  return {
    plan: row.plan,
    sites: row.sites,
    siteLimit: PLANS[row.plan].sites,
    trialEndsAt: trialEnd(row),
    themesOff: row.themes_off_at !== null,
    subscription:
      row.sub_plan && row.provider && row.status
        ? {
            provider: row.provider,
            plan: row.sub_plan,
            interval: row.billing_interval ?? "month",
            status: row.status,
            currentPeriodEnd: row.current_period_end,
            cancelAtPeriodEnd: row.cancel_at_period_end === 1,
          }
        : null,
  };
}

/** Refuses a new site past the plan's limit. Sites already there keep working after a move to a smaller plan. */
export async function assertSiteAllowed(env: Bindings, accountId: string): Promise<void> {
  const b = await getBilling(env, accountId);
  if (b.siteLimit !== null && b.sites >= b.siteLimit) throw new AppError("forbidden", limitMessage(b.plan, plural(b.siteLimit, "site")));
}

export interface SubscriptionChange {
  accountId: string;
  provider: "chargebee" | "local";
  customerId: string | null;
  subscriptionId: string | null;
  plan: PaidPlan;
  interval: Interval;
  status: string;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  /** When the change happened at the provider, in milliseconds (Chargebee's resource_version). Older changes are ignored. */
  eventAt: number;
}

/**
 * Records a subscription and sets the account's plan from it. A plan in force
 * shows the account's themes again; a plan that ended stops them (Dec 13) and the
 * account goes back to the trial, whose time is over.
 */
export async function applySubscription(env: Bindings, c: SubscriptionChange, now = new Date()): Promise<boolean> {
  const res = await env.DB.prepare(
    `INSERT INTO subscriptions (account_id, provider, customer_id, subscription_id, plan, billing_interval, status, current_period_end, cancel_at_period_end, event_at, updated_at)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11 WHERE EXISTS (SELECT 1 FROM accounts WHERE id = ?1)
     ON CONFLICT (account_id) DO UPDATE SET provider = ?2, customer_id = COALESCE(?3, customer_id), subscription_id = COALESCE(?4, subscription_id),
       plan = ?5, billing_interval = ?6, status = ?7, current_period_end = ?8, cancel_at_period_end = ?9, event_at = ?10, updated_at = ?11
     WHERE excluded.event_at >= subscriptions.event_at`,
  )
    .bind(c.accountId, c.provider, c.customerId, c.subscriptionId, c.plan, c.interval, c.status, c.currentPeriodEnd, c.cancelAtPeriodEnd ? 1 : 0, c.eventAt, now.toISOString())
    .run();
  if (!res.meta.changes) return false;
  const at = now.toISOString();
  if (IN_FORCE.has(c.status)) {
    await env.DB.prepare("UPDATE accounts SET plan = ? WHERE id = ?").bind(c.plan, c.accountId).run();
    await setThemesShowing(env, c.accountId, true, now);
  } else if (ENDED.has(c.status)) {
    await env.DB.prepare("UPDATE accounts SET plan = 'trial', trial_ends_at = MIN(COALESCE(trial_ends_at, ?2), ?2) WHERE id = ?1").bind(c.accountId, at).run();
    await setThemesShowing(env, c.accountId, false, now);
  }
  return true;
}

/** Only Chargebee's own pages are followed, so a strange answer cannot send people elsewhere. */
const chargebeePage = (url: unknown, host: string): string => {
  if (typeof url === "string" && url.startsWith(`https://${host}/`)) return url;
  throw new AppError("unavailable", "Chargebee sent back an unexpected address. Try again.");
};

/**
 * Starts paying for a plan: Chargebee's checkout page (test site), or in local
 * mode the plan is applied at once. The Chargebee customer ID is the account ID,
 * so every event names its account. Returns where to send the owner.
 */
export async function startCheckout(
  env: Bindings & BillingVars,
  session: Session,
  planInput: unknown,
  intervalInput: unknown,
  now = new Date(),
  fetchImpl: Fetch = fetch,
): Promise<string> {
  if (!isPaidPlan(planInput)) throw new AppError("invalid", "Choose the Shop or Agency plan.");
  const interval = isInterval(intervalInput) ? intervalInput : "month";
  const config = billingConfig(env);
  const app = env.APP_ORIGIN ?? "";
  const current = await getBilling(env, session.accountId);
  if (current.subscription && IN_FORCE.has(current.subscription.status)) {
    if (current.subscription.provider === "chargebee") throw new AppError("conflict", "You already have a plan. Use Manage billing to change or cancel it.");
    if (current.subscription.plan === planInput && current.subscription.interval === interval) throw new AppError("conflict", `You are already on the ${PLANS[planInput].label} plan.`);
  }
  if (config.mode === "off") throw new AppError("unavailable", "Billing is not set up yet. Your account keeps working as it is.");
  if (config.mode === "local") {
    const end = new Date(now.getTime() + (interval === "year" ? 365 : 30) * 86_400_000).toISOString();
    await applySubscription(
      env,
      { accountId: session.accountId, provider: "local", customerId: null, subscriptionId: null, plan: planInput, interval, status: "active", currentPeriodEnd: end, cancelAtPeriodEnd: false, eventAt: now.getTime() },
      now,
    );
    return `${app}/billing?checkout=done`;
  }
  const page = await chargebeePost<{ hosted_page?: { url?: string } }>(
    config.access,
    "hosted_pages/checkout_new_for_items",
    {
      "subscription_items[item_price_id][0]": config.prices[planInput][interval],
      "subscription_items[quantity][0]": "1",
      "customer[id]": session.accountId,
      "customer[email]": session.email,
      redirect_url: `${app}/billing?checkout=done`,
      cancel_url: `${app}/billing?checkout=cancelled`,
    },
    fetchImpl,
  );
  return chargebeePage(page.hosted_page?.url, `${config.access.site}.chargebee.com`);
}

/** Chargebee's own page to change plan, update the card, see invoices or cancel. Local mode has nothing to manage. */
export async function openBillingPortal(env: Bindings & BillingVars, accountId: string, fetchImpl: Fetch = fetch): Promise<string> {
  const config = billingConfig(env);
  if (config.mode !== "chargebee") throw new AppError("unavailable", "Billing is not managed through Chargebee here.");
  const { subscription } = await getBilling(env, accountId);
  if (subscription?.provider !== "chargebee") throw new AppError("not_found", "There is no Chargebee billing for this account yet.");
  const portal = await chargebeePost<{ portal_session?: { access_url?: string } }>(
    config.access,
    "portal_sessions",
    { "customer[id]": accountId, redirect_url: `${env.APP_ORIGIN}/billing` },
    fetchImpl,
  );
  return chargebeePage(portal.portal_session?.access_url, `${config.access.site}.chargebeeportal.com`);
}

/** Local mode only: ends the plan at once. */
export async function cancelLocalPlan(env: Bindings & BillingVars, accountId: string, now = new Date()): Promise<void> {
  if (billingConfig(env).mode !== "local") throw new AppError("unavailable", "Use Manage billing to cancel.");
  const { subscription } = await getBilling(env, accountId);
  if (!subscription || subscription.provider !== "local") throw new AppError("not_found", "There is no plan to cancel.");
  await applySubscription(
    env,
    { accountId, provider: "local", customerId: null, subscriptionId: null, plan: subscription.plan, interval: subscription.interval, status: "cancelled", currentPeriodEnd: null, cancelAtPeriodEnd: false, eventAt: now.getTime() },
    now,
  );
}

/** For the timed job: ends trials that are over, only where billing is set up (otherwise nobody could pay). */
export async function endTrialsIfBilling(env: Bindings & BillingVars, now = new Date()): Promise<number> {
  return billingConfig(env).mode === "off" ? 0 : endTrials(env, now);
}
