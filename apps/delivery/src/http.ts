/** Response settings shared by the Delivery Worker's routes. */

// Public, credential-free responses: any site may read its own config.
export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
} as const;

// Time budget for "changes reach visitors within 5 minutes":
// KV propagation (about 60 s) + KV edge cache (60 s) + browser cache (60 s).
export const CONFIG_CACHE = "public, max-age=60";
export const KV_CACHE_TTL = 60;
