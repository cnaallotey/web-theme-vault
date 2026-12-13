import { AppError } from "./errors";

/**
 * The few Chargebee calls billing needs (Dec 13), over Chargebee's API v2 with
 * fetch: no SDK. Chargebee manages the subscriptions; Paystack is its card
 * gateway, set up in Chargebee, so nothing here talks to Paystack.
 *
 * Auth is HTTP Basic with the API key as the user name and no password. Bodies
 * are form-encoded with keys like `subscription_items[item_price_id][0]`.
 * Docs: https://apidocs.chargebee.com/docs/api/auth
 */

export type Fetch = typeof fetch;

export interface ChargebeeAccess {
  /** The site name, as in https://{site}.chargebee.com. Test and live sites are separate. */
  site: string;
  apiKey: string;
}

export const chargebeeBase = (site: string) => `https://${site}.chargebee.com/api/v2/`;

async function call<T>(access: ChargebeeAccess, path: string, init: RequestInit, fetchImpl: Fetch): Promise<T> {
  let res: Response;
  try {
    res = await fetchImpl(chargebeeBase(access.site) + path, {
      ...init,
      headers: { ...init.headers, Authorization: `Basic ${btoa(`${access.apiKey}:`)}`, Accept: "application/json" },
    });
  } catch {
    throw new AppError("unavailable", "Chargebee could not be reached. Try again in a minute.");
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { api_error_code?: string; message?: string } | null;
    // Logged without the key, which only travels in the header.
    console.error(`Chargebee ${path.split("?")[0]} failed: ${res.status} ${body?.api_error_code ?? ""} ${body?.message ?? ""}`);
    throw new AppError("unavailable", res.status === 429 ? "Chargebee is busy. Try again in a minute." : "Chargebee could not do this. Try again in a minute.");
  }
  return (await res.json()) as T;
}

export const chargebeePost = <T>(access: ChargebeeAccess, path: string, params: Record<string, string>, fetchImpl: Fetch = fetch) =>
  call<T>(access, path, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(params).toString() }, fetchImpl);

export const chargebeeGet = <T>(access: ChargebeeAccess, path: string, fetchImpl: Fetch = fetch) => call<T>(access, path, { method: "GET" }, fetchImpl);

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Checks the Basic Auth that Chargebee sends with each webhook, as set on the
 * webhook in Chargebee. Chargebee signs nothing, so the handler also fetches each
 * event again from the API before trusting it.
 */
export function checkWebhookAuth(header: string | null, user: string, password: string): boolean {
  if (!header?.startsWith("Basic ")) return false;
  let decoded = "";
  try {
    decoded = atob(header.slice(6).trim());
  } catch {
    return false;
  }
  return sameText(decoded, `${user}:${password}`);
}
