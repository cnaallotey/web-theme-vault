import { CONFIG_VERSION, LIMITS, siteConfigKey, validateSiteConfig, type SiteConfig } from "@theme/shared";
import { AppError } from "./errors";
import type { Bindings } from "./types";

/**
 * INTERNAL: builds and writes a site's published config.
 * These functions take a site ID without an account, so callers must check
 * ownership first. Routes use campaigns.ts / sites.ts, which do.
 *
 * Published config holds no account or user data: only the site ID, its
 * exclude paths and the live or upcoming published campaigns.
 */

interface CampaignRow {
  id: string;
  settings: string;
  starts_at: string;
  ends_at: string;
}

export async function buildSiteConfig(db: D1Database, siteId: string, now: Date): Promise<SiteConfig> {
  const site = await db.prepare("SELECT exclude_paths FROM sites WHERE id = ?").bind(siteId).first<{ exclude_paths: string }>();
  if (!site) throw new AppError("not_found", "Site not found");

  const { results } = await db
    .prepare(
      `SELECT id, settings, starts_at, ends_at FROM campaigns
       WHERE site_id = ? AND status = 'published' AND ends_at > ?
       ORDER BY starts_at LIMIT ?`,
    )
    .bind(siteId, now.toISOString(), LIMITS.campaigns)
    .all<CampaignRow>();

  const excludePaths = JSON.parse(site.exclude_paths) as string[];
  const candidate = {
    v: CONFIG_VERSION,
    siteId,
    ...(excludePaths.length ? { excludePaths } : {}),
    campaigns: results.map((c) => ({ id: c.id, startsAt: c.starts_at, endsAt: c.ends_at, theme: JSON.parse(c.settings) })),
  };

  // Never publish anything the embed script would reject.
  const checked = validateSiteConfig(candidate);
  if (!checked.ok) throw new AppError("invalid", "The published config would be invalid", checked.errors);
  return checked.value;
}

/** Rebuilds the site's config from D1 (the source of truth) and writes it to KV. */
export async function writeSiteConfig(env: Bindings, siteId: string, now = new Date()): Promise<SiteConfig> {
  const config = await buildSiteConfig(env.DB, siteId, now);
  try {
    await env.CONFIG_KV.put(siteConfigKey(siteId), JSON.stringify(config));
  } catch {
    throw new AppError("unavailable", "Saved, but the live site could not be updated yet. Try again in a moment.");
  }
  return config;
}

/** Rebuilds every site's KV copy from D1. For recovery and local tooling only. */
export async function rebuildAllSiteConfigs(env: Bindings, now = new Date()): Promise<{ siteId: string; campaigns: number }[]> {
  const { results } = await env.DB.prepare("SELECT id FROM sites ORDER BY id").all<{ id: string }>();
  const done: { siteId: string; campaigns: number }[] = [];
  for (const { id } of results) {
    const config = await writeSiteConfig(env, id, now);
    done.push({ siteId: id, campaigns: config.campaigns.length });
  }
  return done;
}
