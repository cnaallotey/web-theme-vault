import { env } from "cloudflare:workers";

// Local smoke check: confirms the D1, KV and R2 bindings are wired.
// Reports only whether each binding exists, never any data.
export function GET() {
  return Response.json({
    ok: true,
    bindings: {
      db: typeof env.DB?.prepare === "function",
      kv: typeof env.CONFIG_KV?.get === "function",
      r2: typeof env.ARTWORK?.get === "function",
    },
  });
}
