import { applySubscription, billingConfig, type PaidPlan } from "./billing";
import { verifyStripeSignature } from "./stripe";
import type { Bindings } from "./types";

/**
 * Stripe's webhook for billing (Dec 12). Each event is checked against the
 * endpoint's signing secret, handled once (retries change nothing), and older
 * events that arrive late never undo newer ones. The plan comes from the
 * price, so a change made in Stripe's billing page is followed too.
 */

interface StripeEvent {
  id: string;
  type: string;
  created: number;
  data: { object: Record<string, unknown> };
}

interface StripeSubscription {
  id: string;
  customer: string;
  status: string;
  cancel_at_period_end?: boolean;
  current_period_end?: number;
  metadata?: Record<string, string>;
  items?: { data?: { price?: { id?: string }; current_period_end?: number }[] };
}

export type WebhookResult = { status: number; body: string };

const iso = (seconds: number | undefined) => (typeof seconds === "number" ? new Date(seconds * 1000).toISOString() : null);

async function accountFor(env: Bindings, metadataAccount: string | undefined, customer: string | undefined): Promise<string | null> {
  if (metadataAccount) {
    const a = await env.DB.prepare("SELECT id FROM accounts WHERE id = ?").bind(metadataAccount).first<{ id: string }>();
    if (a) return a.id;
  }
  if (customer) {
    const s = await env.DB.prepare("SELECT account_id FROM subscriptions WHERE customer_id = ?").bind(customer).first<{ account_id: string }>();
    if (s) return s.account_id;
  }
  return null;
}

export async function handleStripeWebhook(env: Bindings, rawBody: string, signature: string | null, now = new Date()): Promise<WebhookResult> {
  const config = billingConfig(env);
  if (config.mode !== "stripe") return { status: 503, body: "Billing is not set up" };
  if (!(await verifyStripeSignature(rawBody, signature, config.webhookSecret, now))) return { status: 400, body: "Bad signature" };
  let event: StripeEvent;
  try {
    event = JSON.parse(rawBody) as StripeEvent;
  } catch {
    return { status: 400, body: "Bad JSON" };
  }
  if (typeof event.id !== "string" || typeof event.type !== "string") return { status: 400, body: "Bad event" };
  const seen = await env.DB.prepare("SELECT 1 FROM billing_events WHERE id = ?").bind(event.id).first();
  if (seen) return { status: 200, body: "Already handled" };

  const planOf = (price: string | undefined): PaidPlan | null =>
    price === config.prices.shop ? "shop" : price === config.prices.agency ? "agency" : null;

  const obj = event.data?.object ?? {};
  let note = "Ignored";
  if (event.type === "checkout.session.completed" && obj.mode === "subscription") {
    // Links the Stripe customer to the account; the subscription events carry the plan and status.
    const accountId = await accountFor(env, (obj.client_reference_id as string) ?? undefined, undefined);
    if (accountId && typeof obj.customer === "string") {
      await env.DB.prepare("UPDATE subscriptions SET customer_id = ?, subscription_id = COALESCE(subscription_id, ?) WHERE account_id = ? AND provider = 'stripe'")
        .bind(obj.customer, typeof obj.subscription === "string" ? obj.subscription : null, accountId)
        .run();
      note = "Linked";
    }
  } else if (event.type.startsWith("customer.subscription.")) {
    const sub = obj as unknown as StripeSubscription;
    const item = sub.items?.data?.[0];
    const plan = planOf(item?.price?.id);
    const accountId = await accountFor(env, sub.metadata?.account_id, sub.customer);
    if (!plan || !accountId) {
      console.error(`Stripe ${event.type} ${event.id}: unknown ${plan ? "account" : "price"}`);
      note = "Unknown account or price";
    } else {
      await applySubscription(
        env,
        {
          accountId,
          provider: "stripe",
          customerId: sub.customer,
          subscriptionId: sub.id,
          plan,
          status: event.type === "customer.subscription.deleted" ? "canceled" : sub.status,
          currentPeriodEnd: iso(sub.current_period_end ?? item?.current_period_end),
          cancelAtPeriodEnd: !!sub.cancel_at_period_end,
          eventAt: event.created,
        },
        now,
      );
      note = "Applied";
    }
  }
  await env.DB.prepare("INSERT OR IGNORE INTO billing_events (id, type, received_at) VALUES (?, ?, ?)").bind(event.id, event.type, now.toISOString()).run();
  return { status: 200, body: note };
}
