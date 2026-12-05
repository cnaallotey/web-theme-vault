import { env } from "cloudflare:test";
import { siteConfigKey, type SiteConfig } from "@theme/shared";

export const NOW = new Date("2026-12-10T12:00:00.000Z");
export const iso = (s: string) => new Date(s).toISOString();

let n = 0;
/** Creates an account with one user directly in D1 (auth arrives in Phase 4). */
export async function makeAccount(name = "Agency") {
  n += 1;
  const id = `acc_test${n}${Math.random().toString(36).slice(2, 8)}`;
  const email = `owner${n}-${id}@example.com`;
  await env.DB.batch([
    env.DB.prepare("INSERT INTO accounts (id, name, created_at) VALUES (?, ?, ?)").bind(id, name, NOW.toISOString()),
    env.DB.prepare("INSERT INTO users (id, account_id, email, created_at) VALUES (?, ?, ?, ?)").bind(`usr_${id}`, id, email, NOW.toISOString()),
  ]);
  return { id, name, email };
}

export async function publishedConfig(siteId: string): Promise<SiteConfig | null> {
  const raw = await env.CONFIG_KV.get(siteConfigKey(siteId));
  return raw ? (JSON.parse(raw) as SiteConfig) : null;
}
