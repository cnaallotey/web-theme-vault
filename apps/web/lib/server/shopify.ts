/**
 * The Shopify app (Dec 12). It has no backend data: the merchant turns on the
 * app's theme embed and pastes their themejs site ID into it. The app's page
 * inside Shopify admin and its webhooks only need Shopify's signatures checked.
 *
 * SHOPIFY_API_KEY (the app's client ID, public) and SHOPIFY_API_SECRET (a
 * secret) come from the app in a Shopify Partner account, which is not
 * created yet: without them both routes answer 503.
 */

/** The app embed block's file name in integrations/shopify (blocks/themejs.liquid). */
export const SHOPIFY_EMBED_HANDLE = "themejs";

/** Topics the webhook route accepts: the three privacy topics every public app must answer, and uninstall. */
export const SHOPIFY_WEBHOOK_TOPICS = ["customers/data_request", "customers/redact", "shop/redact", "app/uninstalled"] as const;

export interface ShopifyKeys {
  apiKey: string;
  secret: string;
}

/** The app's keys from the Worker's settings, or null when the app is not set up. */
export function shopifyKeys(env: object): ShopifyKeys | null {
  const e = env as { SHOPIFY_API_KEY?: string; SHOPIFY_API_SECRET?: string };
  return e.SHOPIFY_API_KEY && e.SHOPIFY_API_SECRET ? { apiKey: e.SHOPIFY_API_KEY, secret: e.SHOPIFY_API_SECRET } : null;
}

/** A shop's own admin domain, as Shopify sends it: `name.myshopify.com`. */
export const isShopDomain = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9][a-z0-9-]{0,60}\.myshopify\.com$/.test(v);

async function hmac(secret: string, message: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
}

/** Compares in constant time for equal lengths. */
function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const fromHex = (s: string) => (/^[0-9a-f]+$/i.test(s) && s.length % 2 === 0 ? new Uint8Array(s.match(/../g)!.map((h) => parseInt(h, 16))) : new Uint8Array());
function fromBase64(s: string): Uint8Array {
  try {
    return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  } catch {
    return new Uint8Array();
  }
}

/**
 * Checks the `hmac` Shopify adds when it opens the app's page: hex HMAC-SHA256
 * of the other query parameters, sorted by name, as `name=value` joined by `&`.
 */
export async function verifyShopifyQuery(params: URLSearchParams, secret: string): Promise<boolean> {
  const given = params.get("hmac");
  if (!given) return false;
  const message = [...params.entries()]
    .filter(([k]) => k !== "hmac" && k !== "signature")
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  return sameBytes(await hmac(secret, message), fromHex(given));
}

/** Checks a webhook's `X-Shopify-Hmac-Sha256`: base64 HMAC-SHA256 of the raw body. */
export async function verifyShopifyWebhook(rawBody: string, header: string | null, secret: string): Promise<boolean> {
  if (!header) return false;
  return sameBytes(await hmac(secret, rawBody), fromBase64(header));
}

/** For tests and local tries: signs a query the way Shopify does. */
export async function signShopifyQuery(params: Record<string, string>, secret: string): Promise<string> {
  const q = new URLSearchParams(params);
  const message = [...q.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  q.set("hmac", hex(await hmac(secret, message)));
  return q.toString();
}

/** For tests: signs a webhook body the way Shopify does. */
export async function signShopifyWebhook(rawBody: string, secret: string): Promise<string> {
  return btoa(String.fromCharCode(...(await hmac(secret, rawBody))));
}

/** The theme editor with the app's embed opened and switched on, ready for the site ID. */
export const themeEditorLink = (shop: string, apiKey: string) =>
  `https://${shop}/admin/themes/current/editor?context=apps&activateAppId=${encodeURIComponent(apiKey)}/${SHOPIFY_EMBED_HANDLE}`;
