import { REPORT_EVENTS, type HolidayKey, type ReportEvent } from "@theme/shared";
import { campaignState, getCampaign } from "./campaigns";
import { toCsv, type Cell } from "./csv";
import { AppError, notFound } from "./errors";
import type { Bindings, Campaign, CampaignState } from "./types";

/**
 * Reports for one campaign: counts per UTC day of banner views (from Dec 12),
 * banner clicks, popup views, popup button clicks and promo codes copied. Counted by the Delivery
 * Worker; nothing about visitors is stored. Scoped to the account like every
 * other query: someone else's campaign is not found.
 */

export const REPORT_EVENT_NAMES = Object.values(REPORT_EVENTS) as ReportEvent[];
export type Counts = Record<ReportEvent, number>;

export interface CampaignReport {
  totals: Counts;
  /** Days with any event, newest first, at most REPORT_DAYS of them (the totals count every day). */
  days: { day: string; counts: Counts }[];
}

export const REPORT_DAYS = 60;
const zero = (): Counts => Object.fromEntries(REPORT_EVENT_NAMES.map((e) => [e, 0])) as Counts;

/** `maxDays` limits the days listed (the page shows REPORT_DAYS; the CSV export lists them all). */
export async function getCampaignReport(env: Bindings, accountId: string, campaignId: string, maxDays = REPORT_DAYS): Promise<CampaignReport> {
  await getCampaign(env, accountId, campaignId); // not_found for another account's campaign
  const { results } = await env.DB.prepare(
    `SELECT day, event, count FROM campaign_stats
     WHERE campaign_id = ? AND campaign_id IN (SELECT id FROM campaigns WHERE site_id IN (SELECT id FROM sites WHERE account_id = ?))
     ORDER BY day DESC`,
  )
    .bind(campaignId, accountId)
    .all<{ day: string; event: ReportEvent; count: number }>();

  const totals = zero();
  const byDay = new Map<string, Counts>();
  for (const r of results) {
    totals[r.event] += r.count;
    if (!byDay.has(r.day)) byDay.set(r.day, zero());
    byDay.get(r.day)![r.event] += r.count;
  }
  return { totals, days: [...byDay].slice(0, maxDays).map(([day, counts]) => ({ day, counts })) };
}

const pct = (part: number, whole: number) => `${Math.round((part / whole) * 1000) / 10}%`;

/** Share of popup views that led to a button click, or null before any view. */
export function clickRate(c: Counts): string | null {
  return c.popup_view ? pct(c.popup_click, c.popup_view) : null;
}

/**
 * Share of banner views that led to a click, or null before any view. Clicks
 * were counted from Dec 7 and views only from Dec 12, so it is also null when
 * there are more clicks than views.
 */
export function bannerClickRate(c: Counts): string | null {
  return c.banner_view && c.banner_click <= c.banner_view ? pct(c.banner_click, c.banner_view) : null;
}

/* ---------- Reports across campaigns (Dec 12) ---------- */

export interface ReportFilter {
  /** First and last UTC day, YYYY-MM-DD, both included. */
  from: string;
  to: string;
  siteId?: string;
  clientId?: string;
}

export interface ReportRow {
  campaignId: string;
  siteId: string;
  domain: string;
  clientName: string | null;
  themeName: string;
  state: CampaignState;
  startsAt: string | null;
  endsAt: string | null;
  repeat: "yearly" | null;
  holiday: HolidayKey | null;
  counts: Counts;
}

export interface AccountReport {
  filter: ReportFilter;
  totals: Counts;
  /** Campaigns with anything counted in the range, most banner views first. */
  campaigns: ReportRow[];
  /** Every day of the range with anything counted, newest first. */
  days: { day: string; counts: Counts }[];
}

/** The longest range a report covers, so one request stays small. */
export const REPORT_MAX_DAYS = 366;
export const REPORT_RANGES = [7, 30, 90, 365] as const;
const DAY_MS = 86_400_000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const realDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && isoDay(Date.parse(`${v}T00:00:00Z`)) === v;

/**
 * Reads a report's range from the address: `days` (one of REPORT_RANGES) or
 * `from` and `to`. Anything else falls back to the last 30 days, ending today
 * (UTC). A range is cut to its last REPORT_MAX_DAYS days.
 */
export function readReportFilter(q: Record<string, string | string[] | undefined>, now: Date): ReportFilter {
  const one = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : undefined);
  const today = isoDay(now.getTime());
  let from: string;
  let to = today;
  const f = one("from");
  const t = one("to");
  if (realDay(f) && realDay(t) && f <= t) {
    from = f;
    to = t;
  } else {
    const days = Number(one("days"));
    const n = (REPORT_RANGES as readonly number[]).includes(days) ? days : 30;
    from = isoDay(now.getTime() - (n - 1) * DAY_MS);
  }
  const earliest = isoDay(Date.parse(`${to}T00:00:00Z`) - (REPORT_MAX_DAYS - 1) * DAY_MS);
  if (from < earliest) from = earliest;
  const filter: ReportFilter = { from, to };
  const site = one("site");
  const client = one("client");
  if (site) filter.siteId = site;
  if (client) filter.clientId = client;
  return filter;
}

interface StatRow {
  campaign_id: string;
  day: string;
  event: ReportEvent;
  count: number;
  site_id: string;
  domain: string;
  client_name: string | null;
  theme_name: string | null;
  status: Campaign["status"];
  starts_at: string | null;
  ends_at: string | null;
  repeat: "yearly" | null;
  holiday: HolidayKey | null;
}

/**
 * Counts across every campaign of the account in a range of UTC days, per
 * campaign and per day, optionally for one site or one client's sites. A site
 * or client of another account is not found.
 */
export async function getAccountReport(env: Bindings, accountId: string, filter: ReportFilter, now: Date): Promise<AccountReport> {
  if (!realDay(filter.from) || !realDay(filter.to) || filter.from > filter.to) throw new AppError("invalid", "Choose a start day before the end day.");
  if (filter.siteId) {
    const own = await env.DB.prepare("SELECT 1 FROM sites WHERE id = ? AND account_id = ?").bind(filter.siteId, accountId).first();
    if (!own) throw notFound("Site");
  }
  if (filter.clientId) {
    const own = await env.DB.prepare("SELECT 1 FROM clients WHERE id = ? AND account_id = ?").bind(filter.clientId, accountId).first();
    if (!own) throw notFound("Client");
  }
  const { results } = await env.DB.prepare(
    `SELECT st.campaign_id, st.day, st.event, st.count, s.id AS site_id, s.domain, cl.name AS client_name, t.name AS theme_name,
            c.status, c.starts_at, c.ends_at, c.repeat, c.holiday
     FROM campaign_stats st
     JOIN campaigns c ON c.id = st.campaign_id
     JOIN sites s ON s.id = c.site_id
     LEFT JOIN clients cl ON cl.id = s.client_id AND cl.account_id = s.account_id
     LEFT JOIN themes t ON t.id = c.theme_id
     WHERE s.account_id = ?1 AND st.day BETWEEN ?2 AND ?3
       AND (?4 IS NULL OR s.id = ?4) AND (?5 IS NULL OR s.client_id = ?5)`,
  )
    .bind(accountId, filter.from, filter.to, filter.siteId ?? null, filter.clientId ?? null)
    .all<StatRow>();

  const totals = zero();
  const byDay = new Map<string, Counts>();
  const byCampaign = new Map<string, ReportRow>();
  for (const r of results) {
    totals[r.event] += r.count;
    if (!byDay.has(r.day)) byDay.set(r.day, zero());
    byDay.get(r.day)![r.event] += r.count;
    let row = byCampaign.get(r.campaign_id);
    if (!row) {
      row = {
        campaignId: r.campaign_id,
        siteId: r.site_id,
        domain: r.domain,
        clientName: r.client_name,
        themeName: r.theme_name ?? "Deleted theme",
        state: campaignState(r.status, r.starts_at, r.ends_at, now, r.repeat, r.holiday),
        startsAt: r.starts_at,
        endsAt: r.ends_at,
        repeat: r.repeat,
        holiday: r.holiday,
        counts: zero(),
      };
      byCampaign.set(r.campaign_id, row);
    }
    row.counts[r.event] += r.count;
  }
  const campaigns = [...byCampaign.values()].sort(
    (x, y) => y.counts.banner_view - x.counts.banner_view || y.counts.banner_click - x.counts.banner_click || x.domain.localeCompare(y.domain),
  );
  const days = [...byDay].sort(([x], [y]) => (x < y ? 1 : -1)).map(([day, counts]) => ({ day, counts }));
  return { filter, totals, campaigns, days };
}

/* ---------- CSV exports ---------- */

export const EVENT_LABELS: Record<ReportEvent, string> = {
  banner_view: "Banner views (estimated)",
  banner_click: "Banner clicks",
  popup_view: "Popup views (estimated)",
  popup_click: "Popup button clicks",
  promo_copy: "Codes copied",
};
const countCells = (c: Counts): Cell[] => REPORT_EVENT_NAMES.map((e) => c[e]);
const labels = REPORT_EVENT_NAMES.map((e) => EVENT_LABELS[e]);

/** One campaign, one row per day with anything counted. */
export function campaignReportCsv(report: CampaignReport): string {
  return toCsv([["Day (UTC)", ...labels], ...report.days.map(({ day, counts }) => [day, ...countCells(counts)]), ["Total", ...countCells(report.totals)]]);
}

/** Every campaign in the range, one row each, then one row per day. */
export function accountReportCsv(report: AccountReport): string {
  const rows: Cell[][] = [
    ["Campaign ID", "Site", "Client", "Theme", "Status", "Starts (UTC)", "Ends (UTC)", "Repeat", ...labels, "Banner click rate", "Popup click rate"],
    ...report.campaigns.map((r) => [
      r.campaignId,
      r.domain,
      r.clientName,
      r.themeName,
      r.state,
      r.startsAt,
      r.endsAt,
      r.repeat ? (r.holiday ?? "yearly") : "",
      ...countCells(r.counts),
      bannerClickRate(r.counts),
      clickRate(r.counts),
    ]),
    [],
    ["Day (UTC)", ...labels],
    ...report.days.map(({ day, counts }) => [day, ...countCells(counts)]),
    ["Total", ...countCells(report.totals)],
  ];
  return toCsv(rows);
}
