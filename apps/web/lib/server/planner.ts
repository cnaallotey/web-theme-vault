import { campaignRuns, HOLIDAY_KEYS, HOLIDAYS, holidayDates, isHolidayKey, suggestedRun, type HolidayKey, type Repeat } from "@theme/shared";
import { nudgeEmail } from "./alert-mail";
import { recipients, sendAll, settingsUrl } from "./alerts";
import { campaignState, createCampaign, updateCampaign } from "./campaigns";
import { AppError, notFound } from "./errors";
import { createGroup } from "./groups";
import type { Mailer } from "./mailer";
import type { Bindings, Campaign } from "./types";

/**
 * The holiday planner (Dec 12): the coming holidays each site plans for, what
 * each site has for them, and a nudge when one is near and a site has
 * nothing. Every query is scoped to one account. A site plans for every
 * holiday until someone unticks some (a placeholder default).
 */

/** How far ahead the planner looks. */
export const PLANNER_DAYS = 366;
/** Placeholders: see the open questions in spec.md. The nudge goes out once, at 08:00 UTC, this many days before. */
export const NUDGE_DAYS = 14;
export const NUDGE_HOUR_UTC = 8;
const DAY = 86_400_000;

/** What a site has for a holiday: a published or draft campaign whose run covers the day. */
export interface Coverage {
  state: "live" | "scheduled" | "draft";
  campaignId: string;
  themeName: string;
}

export interface PlannedSite {
  siteId: string;
  domain: string;
  clientName: string | null;
  coverage: Coverage | null;
}

export interface PlannerEntry {
  key: HolidayKey;
  name: string;
  themeId: string;
  /** Midnight UTC of the holiday's day. */
  day: number;
  /** The date changes each year. */
  moves: boolean;
  /** From the placeholder Eid table, not worked out. */
  expected: boolean;
  rule: string;
  suggested: [number, number];
  sites: PlannedSite[];
  /** Sites with nothing for it. */
  missing: number;
}

interface SiteRow {
  id: string;
  domain: string;
  holidays: string | null;
  client_name: string | null;
}
interface CampaignRow {
  id: string;
  site_id: string;
  status: "draft" | "published";
  starts_at: string;
  ends_at: string;
  repeat: Repeat | null;
  holiday: HolidayKey | null;
  theme_name: string | null;
}

const follows = (site: SiteRow, key: HolidayKey) => {
  if (site.holidays === null) return true;
  try {
    const list = JSON.parse(site.holidays) as unknown;
    return Array.isArray(list) ? list.includes(key) : true;
  } catch {
    return true;
  }
};

function coverageOf(campaigns: CampaignRow[], day: number, now: Date): Coverage | null {
  let draft: Coverage | null = null;
  for (const c of campaigns) {
    const dates = { startsAt: c.starts_at, endsAt: c.ends_at, ...(c.repeat ? { repeat: c.repeat } : {}), ...(c.repeat && c.holiday ? { holiday: c.holiday } : {}) };
    const covers = campaignRuns(dates, new Date(day).getUTCFullYear()).some(([s, e]) => s < day + DAY && day < e);
    if (!covers) continue;
    const themeName = c.theme_name ?? "Campaign";
    if (c.status === "draft") draft ??= { state: "draft", campaignId: c.id, themeName };
    else {
      const state = campaignState("published", c.starts_at, c.ends_at, now, c.repeat, c.holiday);
      if (state === "live" || state === "scheduled") return { state, campaignId: c.id, themeName };
    }
  }
  return draft;
}

/** The coming holidays, soonest first, with what each site has for them. With siteId, that site only. */
export async function getPlanner(env: Bindings, accountId: string, now = new Date(), opts: { siteId?: string; days?: number } = {}): Promise<PlannerEntry[]> {
  const { results: sites } = await env.DB.prepare(
    `SELECT s.id, s.domain, s.holidays, cl.name AS client_name FROM sites s
     LEFT JOIN clients cl ON cl.id = s.client_id AND cl.account_id = s.account_id
     WHERE s.account_id = ?1 AND (?2 IS NULL OR s.id = ?2) ORDER BY s.domain`,
  )
    .bind(accountId, opts.siteId ?? null)
    .all<SiteRow>();
  if (opts.siteId && sites.length === 0) throw notFound("Site");
  const { results: campaigns } = await env.DB.prepare(
    `SELECT c.id, c.site_id, c.status, c.starts_at, c.ends_at, c.repeat, c.holiday, t.name AS theme_name
     FROM campaigns c JOIN sites s ON s.id = c.site_id LEFT JOIN themes t ON t.id = c.theme_id
     WHERE s.account_id = ? AND c.status IN ('draft', 'published') AND c.starts_at IS NOT NULL AND c.ends_at IS NOT NULL`,
  )
    .bind(accountId)
    .all<CampaignRow>();
  const bySite = new Map<string, CampaignRow[]>();
  for (const c of campaigns) bySite.set(c.site_id, [...(bySite.get(c.site_id) ?? []), c]);

  const t = now.getTime();
  const today = t - (t % DAY);
  const until = t + (opts.days ?? PLANNER_DAYS) * DAY;
  const year = new Date(t).getUTCFullYear();
  const entries: PlannerEntry[] = [];
  for (const key of HOLIDAY_KEYS) {
    const h = HOLIDAYS[key];
    const mine = sites.filter((s) => follows(s, key));
    if (!mine.length) continue;
    for (const day of holidayDates(key, year, year + 1)) {
      if (day < today || day > until) continue;
      const planned = mine.map((s) => ({ siteId: s.id, domain: s.domain, clientName: s.client_name, coverage: coverageOf(bySite.get(s.id) ?? [], day, now) }));
      entries.push({
        key,
        name: h.name,
        themeId: h.themeId,
        day,
        moves: h.moves,
        expected: key === "eid-al-fitr" || key === "eid-al-adha",
        rule: h.rule,
        suggested: suggestedRun(key, day),
        sites: planned,
        missing: planned.filter((p) => !p.coverage).length,
      });
    }
  }
  return entries.sort((a, b) => a.day - b.day || a.name.localeCompare(b.name));
}

/** Checks a holiday and day came from the planner: a real day of that holiday, still to come. */
function readHolidayDay(key: unknown, day: unknown, now: Date): { key: HolidayKey; day: number } {
  const d = typeof day === "string" ? Date.parse(`${day}T00:00:00Z`) : NaN;
  if (!isHolidayKey(key) || !Number.isFinite(d)) throw new AppError("invalid", "Choose a holiday from the planner.");
  const y = new Date(d).getUTCFullYear();
  if (!holidayDates(key, y, y).includes(d)) throw new AppError("invalid", "That is not a day of this holiday.");
  if (d + DAY <= now.getTime()) throw new AppError("invalid", "That holiday has passed.");
  return { key, day: d };
}

const iso = (ms: number) => new Date(ms).toISOString();

/** Starts a draft on one site with the holiday's theme and suggested dates. */
export async function startHolidayCampaign(env: Bindings, accountId: string, siteId: string, holiday: unknown, day: unknown, now = new Date()): Promise<Campaign> {
  const h = readHolidayDay(holiday, day, now);
  const [start, end] = suggestedRun(h.key, h.day);
  const draft = await createCampaign(env, accountId, { siteId, themeId: HOLIDAYS[h.key].themeId }, now);
  return updateCampaign(env, accountId, draft.id, { startsAt: iso(start), endsAt: iso(end) }, now);
}

/** Starts drafts on several sites at once, as a campaign group. */
export async function startHolidayGroup(env: Bindings, accountId: string, createdBy: string, holiday: unknown, day: unknown, siteIds: unknown, now = new Date()) {
  const h = readHolidayDay(holiday, day, now);
  const [start, end] = suggestedRun(h.key, h.day);
  return createGroup(
    env,
    accountId,
    createdBy,
    { name: `${HOLIDAYS[h.key].name} ${new Date(h.day).getUTCFullYear()}`, themeId: HOLIDAYS[h.key].themeId, siteIds, startsAt: iso(start), endsAt: iso(end) },
    now,
  );
}

/** True for the one go of the timed job each day that sends nudges. */
export const nudgeTime = (now: Date) => now.getUTCHours() === NUDGE_HOUR_UTC && now.getUTCMinutes() < 15;

/**
 * For the timed job: emails each account about holidays within NUDGE_DAYS
 * that some of its sites have nothing for, once per holiday day. Never throws
 * for one account's failure. Returns how many nudges went out.
 */
export async function sendNudges(env: Bindings, mailer: Mailer, appOrigin: string, now = new Date()): Promise<number> {
  const { results } = await env.DB.prepare("SELECT DISTINCT s.account_id, a.name FROM sites s JOIN accounts a ON a.id = s.account_id").all<{ account_id: string; name: string }>();
  let sent = 0;
  for (const account of results) {
    try {
      const near = (await getPlanner(env, account.account_id, now, { days: NUDGE_DAYS })).filter((e) => e.missing > 0 && e.day > now.getTime());
      for (const e of near) {
        const claim = await env.DB.prepare("INSERT OR IGNORE INTO nudges_sent (account_id, holiday, day, sent_at) VALUES (?, ?, ?, ?)")
          .bind(account.account_id, e.key, iso(e.day).slice(0, 10), now.toISOString())
          .run();
        if (claim.meta.changes === 0) continue;
        const to = await recipients(env, account.account_id, "nudges");
        if (!to.length) continue;
        const mail = nudgeEmail(
          {
            agency: account.name,
            holiday: e.name,
            day: e.day,
            now: now.getTime(),
            sites: e.sites.filter((s) => !s.coverage).map((s) => s.domain),
            expected: e.expected,
            plannerUrl: `${appOrigin}/planner`,
          },
          settingsUrl(appOrigin),
        );
        if ((await sendAll(mailer, to, mail)) > 0) sent += 1;
      }
    } catch (err) {
      console.error("Could not send holiday nudges", err instanceof Error ? err.message : err);
    }
  }
  // Nudges for days long gone need no record.
  await env.DB.prepare("DELETE FROM nudges_sent WHERE sent_at < ?").bind(iso(now.getTime() - 400 * DAY)).run();
  return sent;
}
