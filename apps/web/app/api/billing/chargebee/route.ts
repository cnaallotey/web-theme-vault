import { env } from "cloudflare:workers";
import { handleChargebeeWebhook } from "../../../../lib/server";

/** Chargebee's webhook for billing (Dec 13). Basic Auth is checked first, then each event is fetched again from Chargebee. */
export async function POST(request: Request): Promise<Response> {
  const { status, body } = await handleChargebeeWebhook(env, await request.text(), request.headers.get("authorization"));
  return new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
