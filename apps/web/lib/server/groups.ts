import { isText, type HolidayKey, type Repeat } from "@theme/shared";
import { approvalStatusOf, type ApprovalState } from "./approvals";
import { campaignState, publishCampaign, readCampaignDates, switchOffCampaign, updateCampaign } from "./campaigns";
import { AppError, notFound } from "./errors";
import { newId } from "./ids";
import { getTheme } from "./themes";
import type { Bindings, CampaignState, CampaignStatus } from "./types";

/**
 * Campaign groups (Dec 11): one theme put on several sites at once, with the
 * same dates. Each site gets its own draft campaign, which can still be
 * changed on its own (a different promo code, say). The group then publishes
 * them, switches them off or changes their dates together, one campaign at a
 * time through the same checks as doing it by hand, and reports each site's
 * result: one site's clash does not stop the others.
 *
 * Every query is scoped to the account: groups by account_id, their campaigns
 * through both the group and the site.
 */

/** Placeholders: see the open questions in spec.md. */
export const GROUP_LIMITS = { sites: 50, name: 80 } as const;

export interface GroupSummary {
  id: string;
  name: string;
  themeName: string;
  createdBy: string;
  createdAt: string;
  total: number;
  counts: Partial<Record<CampaignState, number>>;
}

export interface GroupMember {
  campaignId: string;
  siteId: string;
  domain: string;
  clientName: string | null;
  lastSeenAt: string | null;
  startsAt: string | null;
  endsAt: string | null;
  repeat: Repeat | null;
  holiday: HolidayKey | null;
  state: CampaignState;
  /** The client's answer, for a client's site; null otherwise. */
  approval: ApprovalState | null;
}

export interface Group {
  id: string;
  name: string;
  themeId: string;
  themeName: string;
  createdBy: string;
  createdAt: string;
  campaigns: GroupMember[];
}

/** What happened to one site's campaign when the group acted. */
export interface GroupOutcome {
  campaignId: string;
  domain: string;
  ok: boolean;
  /** Why it did not work, in words. */
  message?: string;
}

export interface NewGroup {
  name?: unknown;
  themeId: unknown;
  siteIds: unknown;
  startsAt: unknown;
  endsAt: unknown;
  repeat?: unknown;
  holiday?: unknown;
}

function readSiteIds(value: unknown): string[] {
  const ids = Array.isArray(value) ? [...new Set(value.filter((v): v is string => typeof v === "string" && v.length > 0))] : [];
  if (ids.length === 0) throw new AppError("invalid", "Choose at least one site.");
  if (ids.length > GROUP_LIMITS.sites) throw new AppError("invalid", `A group can have at most ${GROUP_LIMITS.sites} sites.`);
  return ids;
}

/** Makes the group and a draft campaign on each site, all in one batch. */
export async function createGroup(env: Bindings, accountId: string, createdBy: string, input: NewGroup, now = new Date()): Promise<{ id: string; name: string; themeName: string; campaignIds: string[] }> {
  const siteIds = readSiteIds(input.siteIds);
  const theme = await getTheme(env, accountId, typeof input.themeId === "string" ? input.themeId : "");
  const dates = readCampaignDates({ startsAt: input.startsAt, endsAt: input.endsAt, repeat: input.repeat, holiday: input.holiday }, now);

  const marks = siteIds.map(() => "?").join(", ");
  const { results: owned } = await env.DB.prepare(`SELECT id FROM sites WHERE account_id = ? AND id IN (${marks})`)
    .bind(accountId, ...siteIds)
    .all<{ id: string }>();
  if (owned.length !== siteIds.length) throw notFound("Site");

  const typed = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  const name = typed || `${theme.name} on ${siteIds.length} ${siteIds.length === 1 ? "site" : "sites"}`;
  if (!isText(name, GROUP_LIMITS.name)) throw new AppError("invalid", `Keep the name to ${GROUP_LIMITS.name} characters of plain text.`);

  const id = newId("grp");
  const at = now.toISOString();
  const settings = JSON.stringify(theme.document);
  const campaignIds = siteIds.map(() => newId("cmp"));
  await env.DB.batch([
    env.DB.prepare("INSERT INTO campaign_groups (id, account_id, name, theme_id, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(
      id,
      accountId,
      name,
      theme.id,
      createdBy,
      at,
    ),
    ...siteIds.map((siteId, i) =>
      env.DB.prepare(
        `INSERT INTO campaigns (id, site_id, theme_id, settings, starts_at, ends_at, repeat, holiday, status, group_id, created_at, updated_at)
         SELECT ?, id, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ? FROM sites WHERE id = ? AND account_id = ?`,
      ).bind(campaignIds[i], theme.id, settings, dates.startsAt, dates.endsAt, dates.repeat, dates.holiday, id, at, at, siteId, accountId),
    ),
  ]);
  return { id, name, themeName: theme.name, campaignIds };
}

export async function listGroups(env: Bindings, accountId: string, now = new Date()): Promise<GroupSummary[]> {
  const { results } = await env.DB.prepare(
    `SELECT g.id, g.name, g.created_by, g.created_at, t.name AS theme_name, c.status, c.starts_at, c.ends_at, c.repeat, c.holiday
     FROM campaign_groups g LEFT JOIN themes t ON t.id = g.theme_id
     LEFT JOIN campaigns c ON c.group_id = g.id AND c.site_id IN (SELECT id FROM sites WHERE account_id = g.account_id)
     WHERE g.account_id = ? ORDER BY g.created_at DESC, g.id`,
  )
    .bind(accountId)
    .all<{ id: string; name: string; created_by: string; created_at: string; theme_name: string | null; status: CampaignStatus | null; starts_at: string | null; ends_at: string | null; repeat: Repeat | null; holiday: HolidayKey | null }>();
  const groups = new Map<string, GroupSummary>();
  for (const r of results) {
    let g = groups.get(r.id);
    if (!g) {
      g = { id: r.id, name: r.name, themeName: r.theme_name ?? "Theme", createdBy: r.created_by, createdAt: r.created_at, total: 0, counts: {} };
      groups.set(r.id, g);
    }
    if (!r.status) continue; // a group whose sites were all removed
    const state = campaignState(r.status, r.starts_at, r.ends_at, now, r.repeat, r.holiday);
    g.total += 1;
    g.counts[state] = (g.counts[state] ?? 0) + 1;
  }
  return [...groups.values()];
}

export async function getGroup(env: Bindings, accountId: string, groupId: string, now = new Date()): Promise<Group> {
  const g = await env.DB.prepare(
    `SELECT g.id, g.name, g.theme_id, g.created_by, g.created_at, t.name AS theme_name
     FROM campaign_groups g LEFT JOIN themes t ON t.id = g.theme_id WHERE g.id = ? AND g.account_id = ?`,
  )
    .bind(groupId, accountId)
    .first<{ id: string; name: string; theme_id: string; created_by: string; created_at: string; theme_name: string | null }>();
  if (!g) throw notFound("Group");
  const { results } = await env.DB.prepare(
    `SELECT c.id, c.site_id, s.domain, s.last_seen_at, cl.name AS client_name, c.starts_at, c.ends_at, c.repeat, c.holiday, c.status
     FROM campaigns c JOIN sites s ON s.id = c.site_id
     LEFT JOIN clients cl ON cl.id = s.client_id AND cl.account_id = s.account_id
     WHERE c.group_id = ? AND s.account_id = ? ORDER BY s.domain`,
  )
    .bind(groupId, accountId)
    .all<{ id: string; site_id: string; domain: string; last_seen_at: string | null; client_name: string | null; starts_at: string | null; ends_at: string | null; repeat: Repeat | null; holiday: HolidayKey | null; status: CampaignStatus }>();
  const campaigns: GroupMember[] = [];
  for (const r of results) {
    campaigns.push({
      campaignId: r.id,
      siteId: r.site_id,
      domain: r.domain,
      clientName: r.client_name,
      lastSeenAt: r.last_seen_at,
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      repeat: r.repeat,
      holiday: r.repeat ? r.holiday : null,
      state: campaignState(r.status, r.starts_at, r.ends_at, now, r.repeat, r.holiday),
      approval: r.client_name ? (await approvalStatusOf(env, r.id, now)).state : null,
    });
  }
  return { id: g.id, name: g.name, themeId: g.theme_id, themeName: g.theme_name ?? "Theme", createdBy: g.created_by, createdAt: g.created_at, campaigns };
}

async function members(env: Bindings, accountId: string, groupId: string): Promise<{ id: string; domain: string; status: CampaignStatus }[]> {
  const exists = await env.DB.prepare("SELECT 1 FROM campaign_groups WHERE id = ? AND account_id = ?").bind(groupId, accountId).first();
  if (!exists) throw notFound("Group");
  const { results } = await env.DB.prepare(
    "SELECT c.id, s.domain, c.status FROM campaigns c JOIN sites s ON s.id = c.site_id WHERE c.group_id = ? AND s.account_id = ? ORDER BY s.domain",
  )
    .bind(groupId, accountId)
    .all<{ id: string; domain: string; status: CampaignStatus }>();
  return results;
}

/** Runs one change per campaign; an expected refusal becomes that site's message. */
async function each(list: { id: string; domain: string }[], fn: (campaignId: string) => Promise<unknown>): Promise<GroupOutcome[]> {
  const out: GroupOutcome[] = [];
  for (const c of list) {
    try {
      await fn(c.id);
      out.push({ campaignId: c.id, domain: c.domain, ok: true });
    } catch (err) {
      if (!(err instanceof AppError)) throw err;
      const why = err.details?.length ? `${err.message}: ${err.details.join("; ")}` : err.message;
      out.push({ campaignId: c.id, domain: c.domain, ok: false, message: why });
    }
  }
  return out;
}

/** Publishes every campaign in the group that is not live or scheduled already. */
export async function publishGroup(env: Bindings, accountId: string, groupId: string, now = new Date()): Promise<GroupOutcome[]> {
  const list = (await members(env, accountId, groupId)).filter((c) => c.status !== "published");
  return each(list, (id) => publishCampaign(env, accountId, id, now));
}

/** Switches off every published campaign in the group. */
export async function switchOffGroup(env: Bindings, accountId: string, groupId: string, now = new Date()): Promise<GroupOutcome[]> {
  const list = (await members(env, accountId, groupId)).filter((c) => c.status === "published");
  return each(list, (id) => switchOffCampaign(env, accountId, id, now));
}

/**
 * Gives every campaign in the group the same dates. Published ones change on
 * the site at once; for people who may not change what visitors see, they are
 * refused one by one and the drafts still change.
 */
export async function setGroupDates(
  env: Bindings,
  accountId: string,
  groupId: string,
  input: { startsAt: unknown; endsAt: unknown; repeat?: unknown; holiday?: unknown },
  now = new Date(),
  mayChangeLive = true,
): Promise<GroupOutcome[]> {
  const list = await members(env, accountId, groupId);
  const dates = readCampaignDates({ startsAt: input.startsAt, endsAt: input.endsAt, repeat: input.repeat, holiday: input.holiday }, now);
  return each(list, (id) => updateCampaign(env, accountId, id, dates, now, mayChangeLive));
}
