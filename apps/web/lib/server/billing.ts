import { AppError } from "./errors";
import { stripePost, type Fetch } from "./stripe";
import type { Bindings, Session } from "./types";

/**
 * Billing (Dec 12): monthly plans through Stripe Checkout, in TEST MODE ONLY.
 * Live keys are refused. Plan names, prices and site limits are the spec's
 * proposed ones (placeholders until pricing is decided). "local" mode applies
 * a plan at once with no payment, for trying the flow on localhost.
 *
 * accounts.plan stays the plan everything else reads. A trial account keeps
 * working as before, with no site limit (what a trial includes is an open
 * question). Stripe tells us about changes through its webhook.
 */

export type PaidPlan = "shop" | "agency";
export type Plan = "trial" | PaidPlan;

export const PAID_PLANS: readonly PaidPlan[] = ["shop", "agency"];

/** From spec.md "Pricing to test" (proposed, not researched). `sites: null` means no limit. */
export const PLANS: Record<Plan, { label: string; price: string | null; sites: number | null }> = {
  trial: { label: "Trial", price: null, sites: null },
  shop: { label: "Shop", price: "$5 a month", sites: 1 },
  agency: { label: "Agency", price: "$29 a month", sites: 20 },
};

export const isPaidPlan = (v: unknown): v is PaidPlan => v === "shop" || v === "agency";

interface BillingVars {
  APP_ORIGIN?: string;
  /** "off" (default), "stripe" (test mode) or "local" (localhost only, no payment). */
  BILLING_MODE?: string;
  /** Secret. Must be a test key (sk_test_ or rk_test_). */
  STRIPE_SECRET_KEY?: string;
  /** Secret. The webhook endpoint's signing secret (whsec_…). */
  STRIPE_WEBHOOK_SECRET?: string;
  STRIPE_PRICE_SHOP?: string;
  STRIPE_PRICE_AGENCY?: string;
}

export type BillingConfig =
  | { mode: "off"; problem?: string }
  | { mode: "local" }
  | { mode: "stripe"; secretKey: string; webhookSecret: string; prices: Record<PaidPlan, string> };

const isLocalOrigin = (o: string | undefined) => !!o && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);

/** Which billing runs, from the Worker's settings. A missing or live key turns billing off with the reason. */
export function billingConfig(envIn: object): BillingConfig {
  const env = envIn as BillingVars;
  const mode = env.BILLING_MODE ?? "off";
  if (mode === "local") {
    return isLocalOrigin(env.APP_ORIGIN) ? { mode: "local" } : { mode: "off", problem: "Local billing only works on localhost." };
  }
  if (mode !== "stripe") return { mode: "off" };
  const key = env.STRIPE_SECRET_KEY ?? "";
  if (/^(sk|rk)_live_/.test(key)) return { mode: "off", problem: "A live Stripe key is set. Billing runs in test mode only, so it is off." };
  if (!/^(sk|rk)_test_/.test(key)) return { mode: "off", problem: "STRIPE_SECRET_KEY is missing or is not a test key." };
  const webhookSecret = env.STRIPE_WEBHOOK_SECRET ?? "";
  if (!webhookSecret.startsWith("whsec_")) return { mode: "off", problem: "STRIPE_WEBHOOK_SECRET is missing." };
  const shop = env.STRIPE_PRICE_SHOP ?? "";
  const agency = env.STRIPE_PRICE_AGENCY ?? "";
  if (!shop.startsWith("price_") || !agency.startsWith("price_")) return { mode: "off", problem: "STRIPE_PRICE_SHOP and STRIPE_PRICE_AGENCY must be Stripe price IDs." };
  return { mode: "stripe", secretKey: key, webhookSecret, prices: { shop, agency } };
}

export interface Subscription {
  provider: "stripe" | "local";
  customerId: string | null;
  plan: PaidPlan;
  status: string;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
}

export interface BillingSummary {
  plan: Plan;
  sites: number;
  siteLimit: number | null;
  subscription: Subscription | null;
}

interface SubRow {
  provider: "stripe" | "local";
  customer_id: string | null;
  plan: PaidPlan;
  status: string;
  current_period_end: string | null;
  cancel_at_period_end: number;
}

const toSubscription = (r: SubRow): Subscription => ({
  provider: r.provider,
  customerId: r.customer_id,
  plan: r.plan,
  status: r.status,
  currentPeriodEnd: r.current_period_end,
  cancelAtPeriodEnd: r.cancel_at_period_end === 1,
});

/** Statuses where the plan is in force. past_due keeps it while Stripe retries the payment. */
const IN_FORCE = new Set(["active", "trialing", "past_due"]);
/** Statuses that end the plan. The account goes back to the trial (a placeholder: open question). */
const ENDED = new Set(["canceled", "unpaid", "incomplete_expired"]);

export async function getBilling(env: Bindings, accountId: string): Promise<BillingSummary> {
  const row = await env.DB.prepare(
    `SELECT a.plan, (SELECT COUNT(*) FROM sites WHERE account_id = a.id) AS sites,
            s.provider, s.customer_id, s.plan AS sub_plan, s.status, s.current_period_end, s.cancel_at_period_end
     FROM accounts a LEFT JOIN subscriptions s ON s.account_id = a.id WHERE a.id = ?`,
  )
    .bind(accountId)
    .first<Omit<SubRow, "plan"> & { plan: Plan; sites: number; sub_plan: PaidPlan | null }>();
  if (!row) throw new AppError("not_found", "Account not found");
  return {
    plan: row.plan,
    sites: row.sites,
    siteLimit: PLANS[row.plan].sites,
    subscription: row.sub_plan ? toSubscription({ ...row, plan: row.sub_plan }) : null,
  };
}

/** Refuses a new site past the plan's limit. Sites already there keep working after a move to a smaller plan. */
export async function assertSiteAllowed(env: Bindings, accountId: string): Promise<void> {
  const b = await getBilling(env, accountId);
  if (b.siteLimit !== null && b.sites >= b.siteLimit) {
    const label = PLANS[b.plan].label;
    throw new AppError(
      "forbidden",
      `Your ${label} plan includes ${b.siteLimit === 1 ? "1 site" : `${b.siteLimit} sites`}. Choose a bigger plan on the Billing page to add more.`,
    );
  }
}

interface SubscriptionChange {
  accountId: string;
  provider: "stripe" | "local";
  customerId: string | null;
  subscriptionId: string | null;
  plan: PaidPlan;
  status: string;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  /** When the change happened at the provider, in seconds. Older changes than the one stored are ignored. */
  eventAt: number;
}

/** Records a subscription and sets the account's plan from it. */
export async function applySubscription(env: Bindings, c: SubscriptionChange, now = new Date()): Promise<boolean> {
  const res = await env.DB.prepare(
    `INSERT INTO subscriptions (account_id, provider, customer_id, subscription_id, plan, status, current_period_end, cancel_at_period_end, event_at, updated_at)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10 WHERE EXISTS (SELECT 1 FROM accounts WHERE id = ?1)
     ON CONFLICT (account_id) DO UPDATE SET provider = ?2, customer_id = COALESCE(?3, customer_id), subscription_id = COALESCE(?4, subscription_id),
       plan = ?5, status = ?6, current_period_end = ?7, cancel_at_period_end = ?8, event_at = ?9, updated_at = ?10
     WHERE excluded.event_at >= subscriptions.event_at`,
  )
    .bind(c.accountId, c.provider, c.customerId, c.subscriptionId, c.plan, c.status, c.currentPeriodEnd, c.cancelAtPeriodEnd ? 1 : 0, c.eventAt, now.toISOString())
    .run();
  if (!res.meta.changes) return false;
  if (IN_FORCE.has(c.status)) {
    await env.DB.prepare("UPDATE accounts SET plan = ? WHERE id = ?").bind(c.plan, c.accountId).run();
  } else if (ENDED.has(c.status)) {
    await env.DB.prepare("UPDATE accounts SET plan = 'trial' WHERE id = ?").bind(c.accountId).run();
  }
  return true;
}

/** Only these hosts are followed after asking Stripe for a page, so a strange answer cannot send people elsewhere. */
const stripePage = (url: unknown, host: string): string => {
  if (typeof url === "string" && url.startsWith(`https://${host}/`)) return url;
  throw new AppError("unavailable", "Stripe sent back an unexpected address. Try again.");
};

/**
 * Starts paying for a plan: a Stripe Checkout page (test mode), or in local
 * mode the plan is applied at once. Returns where to send the owner.
 */
export async function startCheckout(env: Bindings & BillingVars, session: Session, planInput: unknown, now = new Date(), fetchImpl: Fetch = fetch): Promise<string> {
  if (!isPaidPlan(planInput)) throw new AppError("invalid", "Choose the Shop or Agency plan.");
  const config = billingConfig(env);
  const app = env.APP_ORIGIN ?? "";
  const current = await getBilling(env, session.accountId);
  if (current.subscription && IN_FORCE.has(current.subscription.status)) {
    if (current.subscription.provider === "stripe") throw new AppError("conflict", "You already have a plan. Use Manage billing to change or cancel it.");
    if (current.subscription.plan === planInput) throw new AppError("conflict", `You are already on the ${PLANS[planInput].label} plan.`);
  }
  if (config.mode === "off") throw new AppError("unavailable", "Billing is not set up yet. Your account keeps working as it is.");
  if (config.mode === "local") {
    const end = new Date(now.getTime() + 30 * 86_400_000).toISOString();
    await applySubscription(
      env,
      { accountId: session.accountId, provider: "local", customerId: null, subscriptionId: null, plan: planInput, status: "active", currentPeriodEnd: end, cancelAtPeriodEnd: false, eventAt: Math.floor(now.getTime() / 1000) },
      now,
    );
    return `${app}/billing?checkout=done`;
  }
  const params: Record<string, string> = {
    mode: "subscription",
    "line_items[0][price]": config.prices[planInput],
    "line_items[0][quantity]": "1",
    success_url: `${app}/billing?checkout=done`,
    cancel_url: `${app}/billing?checkout=cancelled`,
    client_reference_id: session.accountId,
    "metadata[account_id]": session.accountId,
    "subscription_data[metadata][account_id]": session.accountId,
  };
  if (current.subscription?.customerId) params.customer = current.subscription.customerId;
  else params.customer_email = session.email;
  const checkout = await stripePost<{ url?: string }>(config.secretKey, "checkout/sessions", params, fetchImpl);
  return stripePage(checkout.url, "checkout.stripe.com");
}

/** Stripe's own page to change plan, update the card or cancel. Local mode has nothing to manage. */
export async function openBillingPortal(env: Bindings & BillingVars, accountId: string, fetchImpl: Fetch = fetch): Promise<string> {
  const config = billingConfig(env);
  if (config.mode !== "stripe") throw new AppError("unavailable", "Billing is not managed through Stripe here.");
  const { subscription } = await getBilling(env, accountId);
  if (!subscription?.customerId || subscription.provider !== "stripe") throw new AppError("not_found", "There is no Stripe billing for this account yet.");
  const portal = await stripePost<{ url?: string }>(config.secretKey, "billing_portal/sessions", { customer: subscription.customerId, return_url: `${env.APP_ORIGIN}/billing` }, fetchImpl);
  return stripePage(portal.url, "billing.stripe.com");
}

/** Local mode only: ends the plan at once, back to the trial. */
export async function cancelLocalPlan(env: Bindings & BillingVars, accountId: string, now = new Date()): Promise<void> {
  if (billingConfig(env).mode !== "local") throw new AppError("unavailable", "Use Manage billing to cancel.");
  const { subscription } = await getBilling(env, accountId);
  if (!subscription || subscription.provider !== "local") throw new AppError("not_found", "There is no plan to cancel.");
  await applySubscription(
    env,
    { accountId, provider: "local", customerId: null, subscriptionId: null, plan: subscription.plan, status: "canceled", currentPeriodEnd: null, cancelAtPeriodEnd: false, eventAt: Math.floor(now.getTime() / 1000) },
    now,
  );
}
