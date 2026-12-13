import { CONFIG_VERSION, LIMITS, runOf, siteConfigKey, validateSiteConfig, type HolidayKey, type SiteConfig } from "@theme/shared";
import { AppError } from "./errors";
import type { Bindings } from "./types";

/**
 * INTERNAL: builds and writes a site's published config.
 * These functions take a site ID without an account, so callers must check
 * ownership first. Routes use campaigns.ts / sites.ts, which do.
 *
 * Published config holds no account or user data: only the site ID, its
 * exclude paths and the live or upcoming published campaigns (yearly ones always).
 * While the account has no plan in force (Dec 13) it holds no campaigns.
 *
 * A campaign that follows a moving holiday (Dec 12) goes in as a one-off with
 * the dates of its current or next run: the embed script never needs the
 * holiday tables. refreshHolidayRuns rewrites the config for each new run.
 */

interface CampaignRow {
  id: string;
  settings: string;
  starts_at: string;
  ends_at: string;
  repeat: "yearly" | null;
  holiday: HolidayKey | null;
}

/** What goes into the config for one campaign: its own dates, or for a holiday one its current or next run. */
function delivered(c: CampaignRow, now: Date): { startsAt: string; endsAt: string; repeat?: "yearly" } | null {
  if (!(c.repeat && c.holiday)) return { startsAt: c.starts_at, endsAt: c.ends_at, ...(c.repeat ? { repeat: c.repeat } : {}) };
  const run = runOf({ startsAt: c.starts_at, endsAt: c.ends_at, repeat: c.repeat, holiday: c.holiday }, now.getTime());
  return run ? { startsAt: new Date(run[0]).toISOString(), endsAt: new Date(run[1]).toISOString() } : null;
}

export async function buildSiteConfig(db: D1Database, siteId: string, now: Date): Promise<SiteConfig> {
  const site = await db
    .prepare("SELECT s.exclude_paths, a.themes_off_at FROM sites s JOIN accounts a ON a.id = s.account_id WHERE s.id = ?")
    .bind(siteId)
    .first<{ exclude_paths: string; themes_off_at: string | null }>();
  if (!site) throw new AppError("not_found", "Site not found");

  // No plan in force (Dec 13): the site keeps working, but no theme shows on it.
  const { results } = site.themes_off_at
    ? { results: [] as CampaignRow[] }
    : await db
    .prepare(
      `SELECT id, settings, starts_at, ends_at, repeat, holiday FROM campaigns
       WHERE site_id = ? AND status = 'published' AND (ends_at > ? OR repeat IS NOT NULL)
       ORDER BY starts_at LIMIT ?`,
    )
    .bind(siteId, now.toISOString(), LIMITS.campaigns)
    .all<CampaignRow>();

  const excludePaths = JSON.parse(site.exclude_paths) as string[];
  const candidate = {
    v: CONFIG_VERSION,
    siteId,
    ...(excludePaths.length ? { excludePaths } : {}),
    campaigns: results.flatMap((c) => {
      const dates = delivered(c, now);
      return dates ? [{ id: c.id, ...dates, theme: JSON.parse(c.settings) }] : [];
    }),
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

/**
 * For the timed job (Dec 12): rewrites the config of each site with a published
 * holiday campaign whose current or next run is not in its config yet, once per
 * run. A failed write is retried on the next go. Returns how many sites.
 */
export async function refreshHolidayRuns(env: Bindings, now = new Date()): Promise<number> {
  const { results } = await env.DB.prepare(
    "SELECT id, site_id, starts_at, ends_at, holiday FROM campaigns WHERE status = 'published' AND repeat = 'yearly' AND holiday IS NOT NULL",
  ).all<{ id: string; site_id: string; starts_at: string; ends_at: string; holiday: HolidayKey }>();
  const done = new Set<string>();
  for (const c of results) {
    const run = runOf({ startsAt: c.starts_at, endsAt: c.ends_at, repeat: "yearly", holiday: c.holiday }, now.getTime());
    if (!run) continue;
    const runStart = new Date(run[0]).toISOString();
    const seen = await env.DB.prepare("SELECT 1 FROM holiday_runs_written WHERE campaign_id = ? AND run_start = ?").bind(c.id, runStart).first();
    if (seen) continue;
    try {
      if (!done.has(c.site_id)) await writeSiteConfig(env, c.site_id, now);
      done.add(c.site_id);
      await env.DB.prepare("INSERT OR IGNORE INTO holiday_runs_written (campaign_id, run_start, written_at) VALUES (?, ?, ?)")
        .bind(c.id, runStart, now.toISOString())
        .run();
    } catch (err) {
      console.error("Could not refresh a holiday campaign's config", err instanceof Error ? err.message : err);
    }
  }
  return done.size;
}
