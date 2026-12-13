import { DEFAULT_SITE_HOLIDAYS, isExcludePath, isHolidayKey, LIMITS, type HolidayKey } from "@theme/shared";
import { AppError, notFound } from "./errors";
import { assertSiteAllowed } from "./billing";
import { normalizeDomain } from "./domain";
import { newSiteId } from "./ids";
import { writeSiteConfig } from "./site-config";
import type { Bindings, Site } from "./types";

/** Every function here is scoped to one account: each query filters on account_id. */

interface SiteRow {
  id: string;
  domain: string;
  exclude_paths: string;
  last_seen_at: string | null;
  created_at: string;
  client_id: string | null;
  holidays: string | null;
}

const toSite = (r: SiteRow): Site => ({
  id: r.id,
  domain: r.domain,
  excludePaths: JSON.parse(r.exclude_paths) as string[],
  lastSeenAt: r.last_seen_at,
  createdAt: r.created_at,
  clientId: r.client_id,
  holidays: readHolidays(r.holidays),
});

/** The stored holiday list; anything unknown is dropped. NULL means every holiday. */
function readHolidays(raw: string | null): HolidayKey[] | null {
  if (raw === null) return null;
  try {
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) ? list.filter(isHolidayKey) : null;
  } catch {
    return null;
  }
}

const COLUMNS = "id, domain, exclude_paths, last_seen_at, created_at, client_id, holidays";

export async function listSites(env: Bindings, accountId: string): Promise<Site[]> {
  const { results } = await env.DB.prepare(`SELECT ${COLUMNS} FROM sites WHERE account_id = ? ORDER BY domain`)
    .bind(accountId)
    .all<SiteRow>();
  return results.map(toSite);
}

export async function getSite(env: Bindings, accountId: string, siteId: string): Promise<Site> {
  const row = await env.DB.prepare(`SELECT ${COLUMNS} FROM sites WHERE id = ? AND account_id = ?`)
    .bind(siteId, accountId)
    .first<SiteRow>();
  if (!row) throw notFound("Site");
  return toSite(row);
}

export async function createSite(env: Bindings, accountId: string, domainInput: string, now = new Date()): Promise<Site> {
  const domain = normalizeDomain(domainInput);
  if (!domain) throw new AppError("invalid", "Enter a domain like shop.example.com");
  const existing = await env.DB.prepare("SELECT 1 FROM sites WHERE account_id = ? AND domain = ?").bind(accountId, domain).first();
  if (existing) throw new AppError("conflict", `${domain} is already one of your sites`);
  // The plan's site limit (Dec 13).
  await assertSiteAllowed(env, accountId);

  const id = newSiteId();
  // A new site starts with the holidays most sites mark (Dec 13).
  await env.DB.prepare("INSERT INTO sites (id, account_id, domain, created_at, holidays) VALUES (?, ?, ?, ?, ?)")
    .bind(id, accountId, domain, now.toISOString(), JSON.stringify(DEFAULT_SITE_HOLIDAYS))
    .run();
  // An empty config, so the script finds a valid answer as soon as it is installed.
  await writeSiteConfig(env, id, now);
  return getSite(env, accountId, id);
}

/** Extra paths where nothing runs on this site, on top of the default checkout paths. */
export async function updateExcludePaths(
  env: Bindings,
  accountId: string,
  siteId: string,
  input: string[],
  now = new Date(),
): Promise<Site> {
  await getSite(env, accountId, siteId);
  const paths = [...new Set(input.map((p) => p.trim()).filter(Boolean))];
  const bad = paths.filter((p) => !isExcludePath(p));
  if (bad.length || paths.length > LIMITS.excludePaths) {
    throw new AppError("invalid", `Use up to ${LIMITS.excludePaths} paths that each start with /`, bad.map((p) => `Not a path: ${p}`));
  }
  await env.DB.prepare("UPDATE sites SET exclude_paths = ? WHERE id = ? AND account_id = ?")
    .bind(JSON.stringify(paths), siteId, accountId)
    .run();
  await writeSiteConfig(env, siteId, now);
  return getSite(env, accountId, siteId);
}

/** The holidays the site plans for (Dec 12): shown in the planner and nudged about. Unknown keys are refused. */
export async function setSiteHolidays(env: Bindings, accountId: string, siteId: string, keys: unknown[]): Promise<Site> {
  await getSite(env, accountId, siteId);
  if (!keys.every(isHolidayKey)) throw new AppError("invalid", "Choose holidays from the list.");
  const list = [...new Set(keys as HolidayKey[])];
  await env.DB.prepare("UPDATE sites SET holidays = ? WHERE id = ? AND account_id = ?").bind(JSON.stringify(list), siteId, accountId).run();
  return getSite(env, accountId, siteId);
}
