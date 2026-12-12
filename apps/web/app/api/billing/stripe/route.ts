import { env } from "cloudflare:workers";
import { handleStripeWebhook } from "../../../../lib/server";

/** Stripe's webhook for billing, test mode only (Dec 12). The signature is checked before anything is read. */
export async function POST(request: Request): Promise<Response> {
  const { status, body } = await handleStripeWebhook(env, await request.text(), request.headers.get("stripe-signature"));
  return new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
