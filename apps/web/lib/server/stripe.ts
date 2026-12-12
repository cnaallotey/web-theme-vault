import { AppError } from "./errors";

/**
 * The few Stripe calls billing needs (Dec 12), over Stripe's HTTP API with
 * fetch: no SDK. Test mode only: billingConfig refuses live keys before any
 * call is made.
 */

export type Fetch = typeof fetch;

/** Stripe's form encoding for flat keys like `line_items[0][price]`. */
const form = (params: Record<string, string>) => new URLSearchParams(params).toString();

export async function stripePost<T>(secretKey: string, path: string, params: Record<string, string>, fetchImpl: Fetch = fetch): Promise<T> {
  let res: Response;
  try {
    res = await fetchImpl(`https://api.stripe.com/v1/${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secretKey}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: form(params),
    });
  } catch {
    throw new AppError("unavailable", "Stripe could not be reached. Try again in a minute.");
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    console.error(`Stripe ${path} failed: ${res.status} ${body?.error?.message ?? ""}`);
    throw new AppError("unavailable", "Stripe could not start this. Try again in a minute.");
  }
  return (await res.json()) as T;
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
  return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** How old a signed webhook may be, as Stripe's own libraries allow. */
export const STRIPE_TOLERANCE_S = 300;

/**
 * Checks a `Stripe-Signature` header (`t=…,v1=…`): HMAC-SHA256 of
 * `${t}.${body}` with the endpoint's secret, no older than five minutes.
 */
export async function verifyStripeSignature(body: string, header: string | null, secret: string, now = new Date()): Promise<boolean> {
  if (!header) return false;
  const parts = header.split(",").map((p) => p.split("=", 2) as [string, string]);
  const t = parts.find(([k]) => k === "t")?.[1];
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v ?? "");
  if (!t || !/^\d+$/.test(t) || !sigs.length) return false;
  if (Math.abs(now.getTime() / 1000 - Number(t)) > STRIPE_TOLERANCE_S) return false;
  const expected = await hmacHex(secret, `${t}.${body}`);
  return sigs.some((s) => sameText(s, expected));
}

/** For tests: a header as Stripe would send it. */
export async function signStripePayload(body: string, secret: string, now = new Date()): Promise<string> {
  const t = Math.floor(now.getTime() / 1000);
  return `t=${t},v1=${await hmacHex(secret, `${t}.${body}`)}`;
}
