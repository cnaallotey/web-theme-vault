import {
  checkTheme,
  HOLIDAYS,
  holidayProblem,
  isHolidayKey,
  isLiveAt,
  LIMITS,
  parseUtc,
  repeatLengthOk,
  REPEAT_MAX_DAYS,
  runOf,
  runsOverlap,
  type HolidayKey,
  type Repeat,
  type ThemeDocument,
} from "@theme/shared";
import { assertOwnUploads } from "./uploads";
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
  repeat: Repeat | null;
  holiday: HolidayKey | null;
  status: CampaignStatus;
  group_id: string | null;
  created_at: string;
  updated_at: string;
}

// Joins through sites so a campaign is only ever found by its own account.
const OWNED = "site_id IN (SELECT id FROM sites WHERE account_id = ?)";
const COLUMNS = "id, site_id, theme_id, settings, starts_at, ends_at, repeat, holiday, status, group_id, created_at, updated_at";

export function campaignState(
  status: CampaignStatus,
  startsAt: string | null,
  endsAt: string | null,
  now: Date,
  repeat: Repeat | null = null,
  /** A moving holiday the yearly runs follow (Dec 12). */
  holiday: HolidayKey | null = null,
): CampaignState {
  if (status !== "published") return status;
  const t = now.getTime();
  // A yearly campaign never ends: between runs it waits for the next one. One that follows
  // a holiday ends only when its dates table runs out.
  if (repeat) {
    const c = { startsAt: startsAt!, endsAt: endsAt!, repeat, ...(holiday ? { holiday } : {}) };
    if (holiday && runOf(c, t) === null) return "ended";
    return isLiveAt(c, t) ? "live" : "scheduled";
  }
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
  repeat: r.repeat,
  holiday: r.holiday,
  status: r.status,
  state: campaignState(r.status, r.starts_at, r.ends_at, now, r.repeat, r.holiday),
  groupId: r.group_id,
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
  /** "yearly" brings it back every year on the same dates; null runs it once. */
  repeat?: Repeat | null;
  /** With "yearly": a moving holiday the runs follow instead of the same dates (Dec 12). Checked against the list. */
  holiday?: string | null;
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

function readRepeat(value: unknown, current: Repeat | null, errors: string[]): Repeat | null {
  if (value === undefined) return current;
  if (value === null || value === "yearly") return value;
  errors.push("repeat: must be yearly or empty");
  return current;
}

function readHoliday(value: unknown, current: HolidayKey | null, errors: string[]): HolidayKey | null {
  if (value === undefined) return current;
  if (value === null || value === "") return null;
  if (isHolidayKey(value) && HOLIDAYS[value].moves) return value;
  errors.push("holiday: must be a holiday that moves");
  return current;
}

/** Problems with following a holiday, once both dates are known. */
function holidayProblems(startsAt: string | null, endsAt: string | null, holiday: HolidayKey | null): string[] {
  if (!holiday || !startsAt || !endsAt) return [];
  const problem = holidayProblem(holiday, Date.parse(startsAt), Date.parse(endsAt));
  return problem ? [problem] : [];
}

const repeatTooLong = (startsAt: string | null, endsAt: string | null, repeat: Repeat | null) =>
  !!(repeat && startsAt && endsAt && !repeatLengthOk(Date.parse(startsAt), Date.parse(endsAt)));
const REPEAT_TOO_LONG = `A campaign that repeats every year can run for at most ${REPEAT_MAX_DAYS} days`;

/** Checks a campaign is ready to be live. Returns the problems, if any. */
function publishProblems(startsAt: string | null, endsAt: string | null, repeat: Repeat | null, now: Date, holiday: HolidayKey | null = null): string[] {
  if (!startsAt || !endsAt) return ["Set a start and end date before publishing"];
  if (Date.parse(endsAt) <= Date.parse(startsAt)) return ["The end date must be after the start date"];
  if (repeatTooLong(startsAt, endsAt, repeat)) return [REPEAT_TOO_LONG];
  if (holiday) {
    const problems = holidayProblems(startsAt, endsAt, holiday);
    if (problems.length) return problems;
    if (runOf({ startsAt, endsAt, repeat: "yearly", holiday }, now.getTime()) === null) {
      return [`No more dates for ${HOLIDAYS[holiday].name} are known yet, so it has no run left to publish.`];
    }
  }
  // A yearly campaign whose first run has passed still has next year's.
  if (!repeat && Date.parse(endsAt) <= now.getTime()) return ["The end date has already passed"];
  return [];
}

/**
 * Reads the dates for campaigns made ready to publish in one go (groups, Dec 11):
 * both dates are needed, and they must pass the same checks as publishing.
 */
export function readCampaignDates(
  input: { startsAt: unknown; endsAt: unknown; repeat: unknown; holiday?: unknown },
  now: Date,
): { startsAt: string; endsAt: string; repeat: Repeat | null; holiday: HolidayKey | null } {
  const errors: string[] = [];
  const date = (v: unknown, field: string) => (typeof v === "string" && v ? readDate(v, null, field, errors) : null);
  const startsAt = date(input.startsAt, "startsAt");
  const endsAt = date(input.endsAt, "endsAt");
  const repeat = readRepeat(input.repeat || null, null, errors);
  const holiday = repeat ? readHoliday(input.holiday || null, null, errors) : null;
  if (!errors.length) errors.push(...publishProblems(startsAt, endsAt, repeat, now, holiday));
  if (errors.length) throw new AppError("invalid", "Check the dates", errors);
  return { startsAt: startsAt!, endsAt: endsAt!, repeat, holiday };
}

/**
 * True if the dates clash with another published campaign on the site, in any
 * year. NO_OVERLAP below also checks first runs in the same statement as the
 * write; this adds the later runs of yearly campaigns.
 */
async function clashes(
  env: Bindings,
  siteId: string,
  campaignId: string,
  w: { startsAt: string; endsAt: string; repeat: Repeat | null; holiday?: HolidayKey | null },
): Promise<boolean> {
  const { results } = await env.DB.prepare(
    "SELECT starts_at, ends_at, repeat, holiday FROM campaigns WHERE site_id = ? AND id <> ? AND status = 'published'",
  )
    .bind(siteId, campaignId)
    .all<{ starts_at: string; ends_at: string; repeat: Repeat | null; holiday: HolidayKey | null }>();
  const dates = (startsAt: string, endsAt: string, repeat: Repeat | null, holiday: HolidayKey | null | undefined) => ({
    startsAt,
    endsAt,
    ...(repeat ? { repeat } : {}),
    ...(repeat && holiday ? { holiday } : {}),
  });
  const me = dates(w.startsAt, w.endsAt, w.repeat, w.holiday);
  return results.some((o) => runsOverlap(me, dates(o.starts_at, o.ends_at, o.repeat, o.holiday)));
}

// No other published campaign on the same site may overlap [?start, ?end).
const NO_OVERLAP = `NOT EXISTS (
  SELECT 1 FROM campaigns o
  WHERE o.site_id = campaigns.site_id AND o.id <> campaigns.id AND o.status = 'published'
    AND o.starts_at < ? AND o.ends_at > ?)`;

const overlapError = () =>
  new AppError("conflict", "These dates overlap another published campaign on this site. A site runs one campaign at a time.");

const publishedRefusal = () =>
  new AppError("forbidden", "This campaign is published, so saving would change the live site. Only owners and publishers can do that.");

export async function updateCampaign(
  env: Bindings,
  accountId: string,
  campaignId: string,
  patch: CampaignPatch,
  now = new Date(),
  /** False for people who may not change what visitors see (editors, Dec 11): a published campaign is refused. */
  mayChangeLive = true,
): Promise<Campaign> {
  const row = await getRow(env, accountId, campaignId);
  if (!mayChangeLive && row.status === "published") throw publishedRefusal();
  const errors: string[] = [];

  let settings = row.settings;
  if (patch.settings !== undefined) {
    const checked = checkTheme(patch.settings, "settings");
    if (checked.ok) {
      await assertOwnUploads(env, accountId, checked.value, "This campaign");
      settings = JSON.stringify(checked.value);
    } else errors.push(...checked.errors);
  }
  const startsAt = readDate(patch.startsAt, row.starts_at, "startsAt", errors);
  const endsAt = readDate(patch.endsAt, row.ends_at, "endsAt", errors);
  if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) errors.push("endsAt: must be after startsAt");
  const repeat = readRepeat(patch.repeat, row.repeat, errors);
  if (repeatTooLong(startsAt, endsAt, repeat)) errors.push(REPEAT_TOO_LONG);
  // A holiday only goes with a yearly repeat; running once forgets it.
  const holiday = repeat ? readHoliday(patch.holiday, row.holiday, errors) : null;
  errors.push(...holidayProblems(startsAt, endsAt, holiday));

  const published = row.status === "published";
  if (published) errors.push(...publishProblems(startsAt, endsAt, repeat, now, holiday));
  if (errors.length) throw new AppError("invalid", "The campaign could not be saved", [...new Set(errors)]);
  if (published && (await clashes(env, row.site_id, campaignId, { startsAt: startsAt!, endsAt: endsAt!, repeat, holiday }))) throw overlapError();

  const result = await env.DB.prepare(
    `UPDATE campaigns SET settings = ?, starts_at = ?, ends_at = ?, repeat = ?, holiday = ?, updated_at = ?
     WHERE id = ? AND ${OWNED} AND (status <> 'published' OR (? AND ${NO_OVERLAP}))`,
  )
    .bind(settings, startsAt, endsAt, repeat, holiday, now.toISOString(), campaignId, accountId, mayChangeLive ? 1 : 0, endsAt, startsAt)
    .run();
  if (result.meta.changes === 0) throw mayChangeLive ? overlapError() : publishedRefusal();

  // Edits to a published campaign go live straight away.
  if (published) await writeSiteConfig(env, row.site_id, now);
  return getCampaign(env, accountId, campaignId, now);
}

export async function publishCampaign(env: Bindings, accountId: string, campaignId: string, now = new Date()): Promise<Campaign> {
  const row = await getRow(env, accountId, campaignId);

  if (row.status !== "published") {
    const problems = publishProblems(row.starts_at, row.ends_at, row.repeat, now, row.repeat ? row.holiday : null);
    const theme = checkTheme(JSON.parse(row.settings), "settings");
    if (!theme.ok) problems.push(...theme.errors);
    if (problems.length) throw new AppError("invalid", "The campaign is not ready to publish", problems);

    const pending = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM campaigns WHERE site_id = ? AND ${OWNED} AND status = 'published' AND (ends_at > ? OR repeat IS NOT NULL)`,
    )
      .bind(row.site_id, accountId, now.toISOString())
      .first<{ n: number }>();
    if ((pending?.n ?? 0) >= LIMITS.campaigns) {
      throw new AppError("conflict", `A site can have at most ${LIMITS.campaigns} live or upcoming campaigns`);
    }
    if (await clashes(env, row.site_id, campaignId, { startsAt: row.starts_at!, endsAt: row.ends_at!, repeat: row.repeat, holiday: row.holiday })) throw overlapError();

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
