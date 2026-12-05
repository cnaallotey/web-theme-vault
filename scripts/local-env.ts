/**
 * Local D1 and KV bindings for scripts, from the same .wrangler/state folder
 * both Workers use. Remote bindings are off: this never touches Cloudflare.
 */
import { join, resolve } from "node:path";
import { getPlatformProxy } from "wrangler";

export const root = resolve(import.meta.dirname, "..");

export async function localEnv() {
  const proxy = await getPlatformProxy<{ DB: D1Database; CONFIG_KV: KVNamespace }>({
    configPath: join(root, "apps/web/wrangler.jsonc"),
    persist: { path: join(root, ".wrangler/state/v3") },
    remoteBindings: false,
  });
  return { env: proxy.env, dispose: proxy.dispose };
}
