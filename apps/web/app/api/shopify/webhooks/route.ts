import { env } from "cloudflare:workers";
import { SHOPIFY_WEBHOOK_TOPICS, shopifyKeys, verifyShopifyWebhook } from "../../../../lib/server";

/**
 * Shopify's webhooks for the app (Dec 12). The app stores nothing about shops
 * or their customers, so the privacy requests (data request, customer and shop
 * redaction) and uninstalls have nothing to return or delete: each signed one
 * is acknowledged. Unsigned or wrongly signed requests get 401, as Shopify
 * requires.
 */
export async function POST(request: Request): Promise<Response> {
  const keys = shopifyKeys(env);
  if (!keys) return new Response("Not set up", { status: 503 });
  const raw = await request.text();
  if (!(await verifyShopifyWebhook(raw, request.headers.get("x-shopify-hmac-sha256"), keys.secret))) {
    return new Response("Unauthorized", { status: 401 });
  }
  const topic = request.headers.get("x-shopify-topic") ?? "";
  if (!(SHOPIFY_WEBHOOK_TOPICS as readonly string[]).includes(topic)) return new Response("Unknown topic", { status: 400 });
  return new Response(null, { status: 200 });
}
