import { newId } from "./ids";
import type { Bindings, Session } from "./types";

/**
 * The activity log (Dec 11): who did what, and when. Dashboard actions write
 * it after they succeed; approval answers and team joins write it where they
 * happen. Names are copied as text, so the history still reads the same after
 * a person leaves or a file is deleted. Every read is scoped to one account.
 */

export type ActivityAction =
  | "site.added"
  | "site.paths_saved"
  | "site.client_set"
  | "site.holidays_saved"
  | "campaign.created"
  | "campaign.saved"
  | "campaign.published"
  | "campaign.switched_off"
  | "group.created"
  | "theme.copied"
  | "theme.saved"
  | "theme.suggested"
  | "suggestions.agreed"
  | "palette.saved"
  | "file.uploaded"
  | "file.deleted"
  | "client.created"
  | "client.renamed"
  | "client.deleted"
  | "client.invited"
  | "client.removed"
  | "account.branding_saved"
  | "billing.checkout_started"
  | "billing.plan_cancelled"
  | "approval.link_made"
  | "approval.link_stopped"
  | "approval.approved"
  | "approval.changes"
  | "team.invited"
  | "team.invite_cancelled"
  | "team.joined"
  | "team.role_changed"
  | "team.removed";

export interface Actor {
  name: string;
  kind: "team" | "client" | "link";
}

export interface ActivityEntry {
  id: string;
  actor: string;
  actorKind: Actor["kind"];
  action: ActivityAction;
  target: string;
  siteId: string | null;
  campaignId: string | null;
  detail: string | null;
  createdAt: string;
}

export interface NewActivity {
  action: ActivityAction;
  /** What it was done to. Left out for a campaign or site, it is filled in as "<theme> on <domain>" or the domain. */
  target?: string;
  siteId?: string | null;
  campaignId?: string | null;
  detail?: string | null;
}

/** How long entries are kept. Placeholder: see the open question in spec.md. */
export const ACTIVITY_KEEP_DAYS = 365;
export const ACTIVITY_PAGE = 50;
const DETAIL_MAX = 300;

export const teamActor = (s: Pick<Session, "email">): Actor => ({ name: s.email, kind: "team" });

const clip = (s: string | null | undefined, max: number) => (s ? (s.length > max ? `${s.slice(0, max - 1)}…` : s) : null);

/**
 * Writes one entry and forgets the account's entries older than ACTIVITY_KEEP_DAYS.
 * A campaign or site from another account writes nothing. Never throws: the
 * change it records has already happened, and a missing line must not undo that.
 */
export async function logActivity(env: Bindings, accountId: string, actor: Actor, entry: NewActivity, now = new Date()): Promise<void> {
  const at = now.toISOString();
  const cutoff = new Date(now.getTime() - ACTIVITY_KEEP_DAYS * 86_400_000).toISOString();
  const target = clip(entry.target, 200);
  const detail = clip(entry.detail, DETAIL_MAX);
  const common = [newId("act"), accountId, clip(actor.name, 254), actor.kind, entry.action];
  let insert: D1PreparedStatement;
  if (entry.campaignId) {
    insert = env.DB.prepare(
      `INSERT INTO activity (id, account_id, actor, actor_kind, action, target, site_id, campaign_id, detail, created_at)
       SELECT ?1, ?2, ?3, ?4, ?5, COALESCE(?6, COALESCE(t.name, 'Campaign') || ' on ' || s.domain), s.id, c.id, ?7, ?8
       FROM campaigns c JOIN sites s ON s.id = c.site_id LEFT JOIN themes t ON t.id = c.theme_id
       WHERE c.id = ?9 AND s.account_id = ?2`,
    ).bind(...common, target, detail, at, entry.campaignId);
  } else if (entry.siteId) {
    insert = env.DB.prepare(
      `INSERT INTO activity (id, account_id, actor, actor_kind, action, target, site_id, detail, created_at)
       SELECT ?1, ?2, ?3, ?4, ?5, COALESCE(?6, s.domain), s.id, ?7, ?8 FROM sites s WHERE s.id = ?9 AND s.account_id = ?2`,
    ).bind(...common, target, detail, at, entry.siteId);
  } else {
    insert = env.DB.prepare(
      "INSERT INTO activity (id, account_id, actor, actor_kind, action, target, detail, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
    ).bind(...common, target ?? "", detail, at);
  }
  try {
    await env.DB.batch([insert, env.DB.prepare("DELETE FROM activity WHERE account_id = ? AND created_at < ?").bind(accountId, cutoff)]);
  } catch (err) {
    console.error("Could not write to the activity log", err instanceof Error ? err.message : err);
  }
}

/** Logs a campaign answer for the campaign's own account (approval link or client member). */
export async function logCampaignActivity(env: Bindings, campaignId: string, actor: Actor, entry: Omit<NewActivity, "campaignId">, now = new Date()) {
  const owner = await env.DB.prepare("SELECT s.account_id FROM campaigns c JOIN sites s ON s.id = c.site_id WHERE c.id = ?")
    .bind(campaignId)
    .first<{ account_id: string }>();
  if (owner) await logActivity(env, owner.account_id, actor, { ...entry, campaignId }, now);
}

interface Row {
  id: string;
  actor: string;
  actor_kind: Actor["kind"];
  action: ActivityAction;
  target: string;
  site_id: string | null;
  campaign_id: string | null;
  detail: string | null;
  created_at: string;
}

const toEntry = (r: Row): ActivityEntry => ({
  id: r.id,
  actor: r.actor,
  actorKind: r.actor_kind,
  action: r.action,
  target: r.target,
  siteId: r.site_id,
  campaignId: r.campaign_id,
  detail: r.detail,
  createdAt: r.created_at,
});

export interface ActivityQuery {
  campaignId?: string;
  /** Only this person's entries (exact actor text). */
  actor?: string;
  /** Opaque cursor from the previous page's `next`. */
  before?: string;
  limit?: number;
  /** Leave out approval answers (the campaign page shows them in its own card). */
  withoutAnswers?: boolean;
}

export interface ActivityPage {
  entries: ActivityEntry[];
  /** Pass as `before` for the next page; null on the last page. */
  next: string | null;
}

const CURSOR = /^(\d{4}-\d\d-\d\dT[\d:.]+Z)~(act_[A-Za-z0-9]{16})$/;

export async function listActivity(env: Bindings, accountId: string, q: ActivityQuery = {}): Promise<ActivityPage> {
  const limit = Math.min(Math.max(q.limit ?? ACTIVITY_PAGE, 1), 200);
  const where = ["account_id = ?"];
  const args: unknown[] = [accountId];
  if (q.campaignId) {
    where.push("campaign_id = ?");
    args.push(q.campaignId);
  }
  if (q.actor) {
    where.push("actor = ?");
    args.push(q.actor);
  }
  if (q.withoutAnswers) where.push("action NOT IN ('approval.approved', 'approval.changes')");
  const cursor = q.before ? CURSOR.exec(q.before) : null;
  if (cursor) {
    where.push("(created_at < ? OR (created_at = ? AND id < ?))");
    args.push(cursor[1], cursor[1], cursor[2]);
  }
  const { results } = await env.DB.prepare(
    `SELECT id, actor, actor_kind, action, target, site_id, campaign_id, detail, created_at FROM activity
     WHERE ${where.join(" AND ")} ORDER BY created_at DESC, id DESC LIMIT ?`,
  )
    .bind(...args, limit + 1)
    .all<Row>();
  const entries = results.slice(0, limit).map(toEntry);
  const last = entries.at(-1);
  return { entries, next: results.length > limit && last ? `${last.createdAt}~${last.id}` : null };
}

/** Everyone who appears in the account's log, for the filter on the Activity page. */
export async function listActivityActors(env: Bindings, accountId: string): Promise<string[]> {
  const { results } = await env.DB.prepare("SELECT DISTINCT actor FROM activity WHERE account_id = ? ORDER BY actor COLLATE NOCASE LIMIT 200")
    .bind(accountId)
    .all<{ actor: string }>();
  return results.map((r) => r.actor);
}
