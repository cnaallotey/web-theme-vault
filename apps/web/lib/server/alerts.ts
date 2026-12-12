import { runOf, type HolidayKey, type Repeat } from "@theme/shared";
import { answerEmail, endingEmail, startingEmail, type AlertCampaign, type StartWarnings } from "./alert-mail";
import { approvalStatusOf } from "./approvals";
import type { Mail, Mailer } from "./mailer";
import type { Bindings } from "./types";

/**
 * Email alerts (Dec 11). Each person in an account chooses which ones they
 * get; all are on until they turn them off (a placeholder default).
 *
 * - answers: sent when a client approves a campaign or asks for changes.
 * - starting / ending: sent by the timed job (worker/index.ts) about a day
 *   before a published campaign's run starts or ends, once per run, so a
 *   yearly campaign is announced every year.
 *
 * Alerts go only to people in the campaign's own account. Sending never
 * changes a campaign, and a failed email never undoes what it reports.
 */

export type AlertKind = "answers" | "starting" | "ending" | "nudges";
export const ALERT_KINDS: readonly AlertKind[] = ["answers", "starting", "ending", "nudges"];
export const ALERT_LABELS: Record<AlertKind, string> = {
  answers: "A client approves a campaign or asks for changes",
  starting: "A published campaign starts within a day",
  ending: "A published campaign ends within a day",
  nudges: "A holiday is two weeks away and a site has nothing planned for it",
};
export type AlertPrefs = Record<AlertKind, boolean>;

/** How far ahead the timed job looks, and how close is too close to bother. */
export const ALERT_LEAD_MS = 24 * 3_600_000;
export const ALERT_MIN_LEAD_MS = 3_600_000;
/** Most runs announced in one go of the timed job; the rest wait for the next go. */
export const ALERT_BATCH = 50;
/** The script counts as missing when not seen for this many days (as on the Sites page). */
const STALE_DAYS = 7;
const DAY_MS = 86_400_000;

const COLUMN: Record<AlertKind, string> = { answers: "alert_answers", starting: "alert_starting", ending: "alert_ending", nudges: "alert_nudges" };

export async function getAlertPrefs(env: Bindings, userId: string): Promise<AlertPrefs> {
  const r = await env.DB.prepare("SELECT alert_answers, alert_starting, alert_ending, alert_nudges FROM users WHERE id = ?")
    .bind(userId)
    .first<{ alert_answers: number; alert_starting: number; alert_ending: number; alert_nudges: number }>();
  return { answers: r?.alert_answers === 1, starting: r?.alert_starting === 1, ending: r?.alert_ending === 1, nudges: r?.alert_nudges === 1 };
}

/** Saves the signed-in person's own choices. Kinds left out are turned off. */
export async function setAlertPrefs(env: Bindings, userId: string, prefs: Partial<AlertPrefs>): Promise<AlertPrefs> {
  const on = (k: AlertKind) => (prefs[k] === true ? 1 : 0);
  await env.DB.prepare("UPDATE users SET alert_answers = ?, alert_starting = ?, alert_ending = ?, alert_nudges = ? WHERE id = ?")
    .bind(on("answers"), on("starting"), on("ending"), on("nudges"), userId)
    .run();
  return getAlertPrefs(env, userId);
}

/** Emails of the people in the account who want this kind of alert. */
export async function recipients(env: Bindings, accountId: string, kind: AlertKind): Promise<string[]> {
  const { results } = await env.DB.prepare(`SELECT email FROM users WHERE account_id = ? AND ${COLUMN[kind]} = 1 ORDER BY email`)
    .bind(accountId)
    .all<{ email: string }>();
  return results.map((r) => r.email);
}

/** Sends one email to each person; a failure for one does not stop the rest. Returns how many went. */
export async function sendAll(mailer: Mailer, to: string[], mail: Mail): Promise<number> {
  let sent = 0;
  for (const address of to) {
    try {
      await mailer.sendAlert(address, mail);
      sent += 1;
    } catch (err) {
      // No address in logs.
      console.error("An alert email could not be sent", err instanceof Error ? err.message : err);
    }
  }
  return sent;
}

interface CampaignInfo {
  id: string;
  account_id: string;
  agency: string;
  theme: string | null;
  domain: string;
  client: string | null;
  last_seen_at: string | null;
  starts_at: string;
  ends_at: string;
  repeat: Repeat | null;
  holiday: HolidayKey | null;
}

const dates = (c: CampaignInfo) => ({ startsAt: c.starts_at, endsAt: c.ends_at, ...(c.repeat ? { repeat: c.repeat } : {}), ...(c.repeat && c.holiday ? { holiday: c.holiday } : {}) });

const INFO = `SELECT c.id, s.account_id, a.name AS agency, t.name AS theme, s.domain, cl.name AS client, s.last_seen_at,
  c.starts_at, c.ends_at, c.repeat, c.holiday
  FROM campaigns c JOIN sites s ON s.id = c.site_id JOIN accounts a ON a.id = s.account_id
  LEFT JOIN themes t ON t.id = c.theme_id
  LEFT JOIN clients cl ON cl.id = s.client_id AND cl.account_id = s.account_id`;

const about = (r: CampaignInfo, appOrigin: string): AlertCampaign => ({
  agency: r.agency,
  theme: r.theme ?? "Campaign",
  domain: r.domain,
  url: `${appOrigin}/campaigns/${r.id}`,
});
export const settingsUrl = (appOrigin: string) => `${appOrigin}/team#emails`;

export interface Answer {
  decision: "approved" | "changes";
  /** The name typed on the approval link, or the client member's email. */
  name: string;
  note: string | null;
}

/** Tells the campaign's team that a client answered. Never throws. Returns how many emails went. */
export async function notifyAnswer(env: Bindings, mailer: Mailer, appOrigin: string, campaignId: string, answer: Answer): Promise<number> {
  try {
    const r = await env.DB.prepare(`${INFO} WHERE c.id = ?`).bind(campaignId).first<CampaignInfo>();
    if (!r) return 0;
    const to = await recipients(env, r.account_id, "answers");
    if (!to.length) return 0;
    return await sendAll(mailer, to, answerEmail(about(r, appOrigin), { ...answer, client: r.client }, settingsUrl(appOrigin)));
  } catch (err) {
    console.error("Could not send answer alerts", err instanceof Error ? err.message : err);
    return 0;
  }
}

/** What to warn about before a run starts: a missing script, a client who has not approved. */
async function startWarnings(env: Bindings, r: CampaignInfo, now: Date): Promise<StartWarnings> {
  const warn: StartWarnings = {};
  if (!r.last_seen_at) warn.scriptDays = null;
  else {
    const days = Math.floor((now.getTime() - Date.parse(r.last_seen_at)) / DAY_MS);
    if (days >= STALE_DAYS) warn.scriptDays = days;
  }
  if (r.client) {
    const status = await approvalStatusOf(env, r.id, now);
    if (status.state !== "approved") {
      warn.notApprovedBy = r.client;
      warn.changedSinceApproval = status.state === "changed" && status.latest?.decision === "approved";
    }
  }
  return warn;
}

interface Due {
  kind: "starting" | "ending";
  campaign: CampaignInfo;
  start: number;
  end: number;
}

/** The runs whose start or end falls between an hour and a day from now. */
function dueRuns(rows: CampaignInfo[], now: number): Due[] {
  const from = now + ALERT_MIN_LEAD_MS;
  const to = now + ALERT_LEAD_MS;
  const due: Due[] = [];
  for (const c of rows) {
    const run = runOf(dates(c), now);
    if (!run) continue;
    const [start, end] = run;
    if (start > from && start <= to) due.push({ kind: "starting", campaign: c, start, end });
    // Only for a run already live: one starting later today is announced as starting first.
    if (start <= now && end > from && end <= to) due.push({ kind: "ending", campaign: c, start, end });
  }
  return due;
}

export interface AlertRun {
  /** Runs announced (each once, ever). */
  announced: number;
  /** Emails that went out. */
  emails: number;
}

/**
 * The timed job: announces runs that start or end within a day. Each run is
 * claimed in alerts_sent before its emails go, so overlapping jobs never send
 * one twice. A run claimed but not emailed (the job stopped) is not retried:
 * a late "starts tomorrow" is worse than none.
 */
export async function sendDueAlerts(env: Bindings, mailer: Mailer, appOrigin: string, now = new Date()): Promise<AlertRun> {
  const t = now.getTime();
  const from = new Date(t + ALERT_MIN_LEAD_MS).toISOString();
  const to = new Date(t + ALERT_LEAD_MS).toISOString();
  // One-off runs are found by their dates; yearly ones are worked out below.
  const { results } = await env.DB.prepare(
    `${INFO} WHERE c.status = 'published' AND c.starts_at IS NOT NULL AND c.ends_at IS NOT NULL
       AND (c.repeat IS NOT NULL OR (c.starts_at > ?1 AND c.starts_at <= ?2) OR (c.ends_at > ?1 AND c.ends_at <= ?2))`,
  )
    .bind(from, to)
    .all<CampaignInfo>();

  // Runs already announced are skipped without a write; the claim below still guards races.
  const { results: done } = await env.DB.prepare("SELECT kind, campaign_id, run_start FROM alerts_sent WHERE sent_at > ?")
    .bind(new Date(t - 2 * ALERT_LEAD_MS).toISOString())
    .all<{ kind: string; campaign_id: string; run_start: string }>();
  const announced = new Set(done.map((d) => `${d.kind} ${d.campaign_id} ${d.run_start}`));
  const fresh = dueRuns(results, t).filter((d) => !announced.has(`${d.kind} ${d.campaign.id} ${new Date(d.start).toISOString()}`));

  const out: AlertRun = { announced: 0, emails: 0 };
  const at = now.toISOString();
  for (const due of fresh.slice(0, ALERT_BATCH)) {
    const claim = await env.DB.prepare("INSERT OR IGNORE INTO alerts_sent (kind, campaign_id, run_start, sent_at) VALUES (?, ?, ?, ?)")
      .bind(due.kind, due.campaign.id, new Date(due.start).toISOString(), at)
      .run();
    if (claim.meta.changes === 0) continue; // already announced
    out.announced += 1;
    try {
      const people = await recipients(env, due.campaign.account_id, due.kind);
      if (!people.length) continue;
      const c = about(due.campaign, appOrigin);
      const mail =
        due.kind === "starting"
          ? startingEmail(c, { start: due.start, end: due.end, now: t }, await startWarnings(env, due.campaign, now), settingsUrl(appOrigin))
          : endingEmail(c, { end: due.end, now: t, nextStart: runOf(dates(due.campaign), due.end)?.[0] ?? null }, settingsUrl(appOrigin));
      out.emails += await sendAll(mailer, people, mail);
    } catch (err) {
      console.error("Could not send a timed alert", err instanceof Error ? err.message : err);
    }
  }
  // Runs more than a year past need no record: the next year's run has its own start.
  await env.DB.prepare("DELETE FROM alerts_sent WHERE sent_at < ?").bind(new Date(t - 400 * DAY_MS).toISOString()).run();
  return out;
}
