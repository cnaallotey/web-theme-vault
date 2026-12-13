import { applySubscription, billingConfig, planOfPrice } from "./billing";
import { chargebeeGet, checkWebhookAuth, type Fetch } from "./chargebee";
import type { Bindings } from "./types";

/**
 * Chargebee's webhook for billing (Dec 13). Chargebee signs nothing, so:
 * 1. the request must carry the Basic Auth set on the webhook in Chargebee;
 * 2. only the event ID is taken from the body: the event itself is fetched again
 *    from Chargebee's API, so a forged body changes nothing;
 * 3. each event is handled once (retries change nothing), and an older change
 *    never undoes a newer one (Chargebee's resource_version, in milliseconds).
 * The plan comes from the item price, so a change made on Chargebee's billing
 * page is followed too. The customer ID is the account ID (set at checkout).
 */

interface ChargebeeSubscription {
  id?: string;
  customer_id?: string;
  status?: string;
  current_term_end?: number;
  resource_version?: number;
  subscription_items?: { item_price_id?: string; item_type?: string }[];
}

interface ChargebeeEvent {
  id?: string;
  event_type?: string;
  occurred_at?: number;
  content?: { subscription?: ChargebeeSubscription };
}

export type WebhookResult = { status: number; body: string };

const iso = (seconds: number | undefined) => (typeof seconds === "number" ? new Date(seconds * 1000).toISOString() : null);
const EVENT_ID = /^[A-Za-z0-9_-]{1,40}$/;

export async function handleChargebeeWebhook(env: Bindings, rawBody: string, authorization: string | null, now = new Date(), fetchImpl: Fetch = fetch): Promise<WebhookResult> {
  const config = billingConfig(env);
  if (config.mode !== "chargebee") return { status: 503, body: "Billing is not set up" };
  if (!checkWebhookAuth(authorization, config.webhookUser, config.webhookPassword)) return { status: 401, body: "Not authorised" };
  let id: unknown;
  try {
    id = (JSON.parse(rawBody) as { id?: unknown }).id;
  } catch {
    return { status: 400, body: "Bad JSON" };
  }
  if (typeof id !== "string" || !EVENT_ID.test(id)) return { status: 400, body: "Bad event" };
  const seen = await env.DB.prepare("SELECT 1 FROM billing_events WHERE id = ?").bind(id).first();
  if (seen) return { status: 200, body: "Already handled" };

  // The trusted copy, from Chargebee itself. A failure answers 503 so Chargebee retries.
  let event: ChargebeeEvent;
  try {
    event = (await chargebeeGet<{ event?: ChargebeeEvent }>(config.access, `events/${encodeURIComponent(id)}`, fetchImpl)).event ?? {};
  } catch {
    return { status: 503, body: "Could not confirm the event" };
  }
  if (event.id !== id || typeof event.event_type !== "string") return { status: 400, body: "Unknown event" };

  let note = "Ignored";
  const sub = event.content?.subscription;
  if (event.event_type.startsWith("subscription_") && sub) {
    const item = sub.subscription_items?.find((i) => i.item_type === "plan") ?? sub.subscription_items?.[0];
    const price = planOfPrice(config.prices, item?.item_price_id);
    const account = sub.customer_id
      ? await env.DB.prepare("SELECT id FROM accounts WHERE id = ?").bind(sub.customer_id).first<{ id: string }>()
      : null;
    if (!price || !account || typeof sub.status !== "string") {
      console.error(`Chargebee ${event.event_type} ${id}: unknown ${price ? "account" : "item price"}`);
      note = "Unknown account or item price";
    } else {
      await applySubscription(
        env,
        {
          accountId: account.id,
          provider: "chargebee",
          customerId: sub.customer_id ?? null,
          subscriptionId: sub.id ?? null,
          plan: price.plan,
          interval: price.interval,
          status: event.event_type === "subscription_deleted" ? "cancelled" : sub.status,
          currentPeriodEnd: iso(sub.current_term_end),
          cancelAtPeriodEnd: sub.status === "non_renewing",
          eventAt: typeof sub.resource_version === "number" ? sub.resource_version : (event.occurred_at ?? 0) * 1000,
        },
        now,
      );
      note = "Applied";
    }
  }
  await env.DB.prepare("INSERT OR IGNORE INTO billing_events (id, type, received_at) VALUES (?, ?, ?)").bind(id, event.event_type, now.toISOString()).run();
  return { status: 200, body: note };
}
