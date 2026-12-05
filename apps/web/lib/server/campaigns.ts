import { checkTheme, LIMITS, parseUtc, type ThemeDocument } from "@theme/shared";
import { AppError, notFound } from "./errors";
import { newId } from "./ids";
import { writeSiteConfig } from "./site-config";
import { getSite } from "./sites";
import { getTheme } from "./themes";
import type { Bindings, Campaign, CampaignState, CampaignStatus } from "./types";

/**
 * Campaign lifecycle. Every query is scoped to one account: campaigns are
 * reached through their site, and every statement filters on sites.account_id.
 * Publishing follows the spec: check ownership, validate, save to D1, then
 * write the site's config to KV. Switching off rewrites that key without it.
 */

interface CampaignRow {
  id: string;
  site_id: string;
  theme_id: string;
  settings: string;
  starts_at: string | null;
  ends_at: string | null;
  status: CampaignStatus;
  created_at: string;
  updated_at: string;
}

// Joins through sites so a campaign is only ever found by its own account.
const OWNED = "site_id IN (SELECT id FROM sites WHERE account_id = ?)";
const COLUMNS = "id, site_id, theme_id, settings, starts_at, ends_at, status, created_at, updated_at";

export function campaignState(status: CampaignStatus, startsAt: string | null, endsAt: string | null, now: Date): CampaignState {
  if (status !== "published") return status;
  const t = now.getTime();
  if (t < Date.parse(startsAt!)) return "scheduled";
  return t < Date.parse(endsAt!) ? "live" : "ended";
}

const toCampaign = (r: CampaignRow, now: Date): Campaign => ({
  id: r.id,
  siteId: r.site_id,
  themeId: r.theme_id,
  settings: JSON.parse(r.settings) as ThemeDocument,
  startsAt: r.starts_at,
  endsAt: r.ends_at,
  status: r.status,
  state: campaignState(r.status, r.starts_at, r.ends_at, now),
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

async function getRow(env: Bindings, accountId: string, campaignId: string): Promise<CampaignRow> {
  const row = await env.DB.prepare(`SELECT ${COLUMNS} FROM campaigns WHERE id = ? AND ${OWNED}`)
    .bind(campaignId, accountId)
    .first<CampaignRow>();
  if (!row) throw notFound("Campaign");
  return row;
}

export async function getCampaign(env: Bindings, accountId: string, campaignId: string, now = new Date()): Promise<Campaign> {
  return toCampaign(await getRow(env, accountId, campaignId), now);
}

export async function listCampaigns(env: Bindings, accountId: string, siteId: string, now = new Date()): Promise<Campaign[]> {
  await getSite(env, accountId, siteId); // not_found for someone else's site
  const { results } = await env.DB.prepare(
    `SELECT ${COLUMNS} FROM campaigns WHERE site_id = ? AND ${OWNED} ORDER BY starts_at IS NULL, starts_at DESC, created_at DESC`,
  )
    .bind(siteId, accountId)
    .all<CampaignRow>();
  return results.map((r) => toCampaign(r, now));
}

/** Starts a draft from a theme the account can see (built-in or its own). */
export async function createCampaign(
  env: Bindings,
  accountId: string,
  input: { siteId: string; themeId: string },
  now = new Date(),
): Promise<Campaign> {
  await getSite(env, accountId, input.siteId);
  const theme = await getTheme(env, accountId, input.themeId);
  const id = newId("cmp");
  const at = now.toISOString();
  await env.DB.prepare(
    `INSERT INTO campaigns (id, site_id, theme_id, settings, status, created_at, updated_at)
     SELECT ?, id, ?, ?, 'draft', ?, ? FROM sites WHERE id = ? AND account_id = ?`,
  )
    .bind(id, theme.id, JSON.stringify(theme.document), at, at, input.siteId, accountId)
    .run();
  return getCampaign(env, accountId, id, now);
}

export interface CampaignPatch {
  settings?: unknown;
  /** ISO 8601 UTC, e.g. 2026-12-01T00:00:00Z. null clears it (drafts only). */
  startsAt?: string | null;
  endsAt?: string | null;
}

function readDate(value: string | null | undefined, current: string | null, field: string, errors: string[]): string | null {
  if (value === undefined) return current;
  if (value === null) return null;
  const t = parseUtc(value);
  if (t === null) {
    errors.push(`${field}: must be a UTC date like 2026-12-01T00:00:00Z`);
    return current;
  }
  return new Date(t).toISOString();
}

/** Checks a campaign is ready to be live. Returns the problems, if any. */
function publishProblems(startsAt: string | null, endsAt: string | null, now: Date): string[] {
  if (!startsAt || !endsAt) return ["Set a start and end date before publishing"];
  if (Date.parse(endsAt) <= Date.parse(startsAt)) return ["The end date must be after the start date"];
  if (Date.parse(endsAt) <= now.getTime()) return ["The end date has already passed"];
  return [];
}

// No other published campaign on the same site may overlap [?start, ?end).
const NO_OVERLAP = `NOT EXISTS (
  SELECT 1 FROM campaigns o
  WHERE o.site_id = campaigns.site_id AND o.id <> campaigns.id AND o.status = 'published'
    AND o.starts_at < ? AND o.ends_at > ?)`;

const overlapError = () =>
  new AppError("conflict", "These dates overlap another published campaign on this site. A site runs one campaign at a time.");

export async function updateCampaign(
  env: Bindings,
  accountId: string,
  campaignId: string,
  patch: CampaignPatch,
  now = new Date(),
): Promise<Campaign> {
  const row = await getRow(env, accountId, campaignId);
  const errors: string[] = [];

  let settings = row.settings;
  if (patch.settings !== undefined) {
    const checked = checkTheme(patch.settings, "settings");
    if (checked.ok) settings = JSON.stringify(checked.value);
    else errors.push(...checked.errors);
  }
  const startsAt = readDate(patch.startsAt, row.starts_at, "startsAt", errors);
  const endsAt = readDate(patch.endsAt, row.ends_at, "endsAt", errors);
  if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) errors.push("endsAt: must be after startsAt");

  const published = row.status === "published";
  if (published) errors.push(...publishProblems(startsAt, endsAt, now));
  if (errors.length) throw new AppError("invalid", "The campaign could not be saved", errors);

  const result = await env.DB.prepare(
    `UPDATE campaigns SET settings = ?, starts_at = ?, ends_at = ?, updated_at = ?
     WHERE id = ? AND ${OWNED} AND (status <> 'published' OR ${NO_OVERLAP})`,
  )
    .bind(settings, startsAt, endsAt, now.toISOString(), campaignId, accountId, endsAt, startsAt)
    .run();
  if (result.meta.changes === 0) throw overlapError();

  // Edits to a published campaign go live straight away.
  if (published) await writeSiteConfig(env, row.site_id, now);
  return getCampaign(env, accountId, campaignId, now);
}

export async function publishCampaign(env: Bindings, accountId: string, campaignId: string, now = new Date()): Promise<Campaign> {
  const row = await getRow(env, accountId, campaignId);

  if (row.status !== "published") {
    const problems = publishProblems(row.starts_at, row.ends_at, now);
    const theme = checkTheme(JSON.parse(row.settings), "settings");
    if (!theme.ok) problems.push(...theme.errors);
    if (problems.length) throw new AppError("invalid", "The campaign is not ready to publish", problems);

    const pending = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM campaigns WHERE site_id = ? AND ${OWNED} AND status = 'published' AND ends_at > ?`,
    )
      .bind(row.site_id, accountId, now.toISOString())
      .first<{ n: number }>();
    if ((pending?.n ?? 0) >= LIMITS.campaigns) {
      throw new AppError("conflict", `A site can have at most ${LIMITS.campaigns} live or upcoming campaigns`);
    }

    // The overlap check and the status change happen in one statement.
    const result = await env.DB.prepare(
      `UPDATE campaigns SET status = 'published', updated_at = ?
       WHERE id = ? AND ${OWNED} AND ${NO_OVERLAP}`,
    )
      .bind(now.toISOString(), campaignId, accountId, row.ends_at, row.starts_at)
      .run();
    if (result.meta.changes === 0) throw overlapError();
  }

  // Also runs when already published, so a failed KV write can simply be retried.
  await writeSiteConfig(env, row.site_id, now);
  return getCampaign(env, accountId, campaignId, now);
}

/** The off switch: takes the campaign off the site at once and keeps it in D1. */
export async function switchOffCampaign(env: Bindings, accountId: string, campaignId: string, now = new Date()): Promise<Campaign> {
  const row = await getRow(env, accountId, campaignId);
  if (row.status === "draft") throw new AppError("invalid", "This campaign was never published");
  if (row.status === "published") {
    await env.DB.prepare(`UPDATE campaigns SET status = 'off', updated_at = ? WHERE id = ? AND ${OWNED}`)
      .bind(now.toISOString(), campaignId, accountId)
      .run();
  }
  // Also runs when already off, so a failed KV write can simply be retried.
  await writeSiteConfig(env, row.site_id, now);
  return getCampaign(env, accountId, campaignId, now);
}
