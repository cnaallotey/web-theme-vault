import { createSession, normalizeEmail, withinRateLimit, type NewSession } from "./auth";
import { accountPlan, limitMessage, plural } from "./plans";
import { logActivity } from "./activity";
import { sha256Hex } from "./crypto";
import { AppError, notFound } from "./errors";
import { newId, randomId } from "./ids";
import type { Mailer } from "./mailer";
import { isRole, ROLE_LABELS, type Role } from "./roles";
import type { Bindings, Session } from "./types";

/**
 * Team members (Dec 11). Owners invite people by email with a role; the
 * emailed link opens /join/<token>, and joining needs a click there. An
 * account always keeps at least one owner. Every function is scoped to the
 * account it is given; people in other accounts are not found.
 */

/** Placeholders: see the open question in spec.md. */
/** How many people each plan allows is in PLANS (plans.ts, Dec 13). */
export const TEAM_LIMITS = { invitesPerHour: 20 } as const;
export const TEAM_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const TOKEN = /^[A-Za-z0-9]{43}$/;

export interface Teammate {
  id: string;
  email: string;
  role: Role;
  createdAt: string;
}

export interface TeamInvite {
  id: string;
  email: string;
  role: Role;
  invitedBy: string;
  createdAt: string;
  expiresAt: string;
}

export async function listTeam(env: Bindings, accountId: string): Promise<Teammate[]> {
  const { results } = await env.DB.prepare("SELECT id, email, team_role, created_at FROM users WHERE account_id = ? ORDER BY created_at, email")
    .bind(accountId)
    .all<{ id: string; email: string; team_role: Role; created_at: string }>();
  return results.map((r) => ({ id: r.id, email: r.email, role: r.team_role, createdAt: r.created_at }));
}

const PENDING = "account_id = ?1 AND used_at IS NULL AND cancelled_at IS NULL AND expires_at > ?2";

export async function listTeamInvites(env: Bindings, accountId: string, now = new Date()): Promise<TeamInvite[]> {
  const { results } = await env.DB.prepare(`SELECT id, email, team_role, invited_by, created_at, expires_at FROM team_invites WHERE ${PENDING} ORDER BY created_at DESC`)
    .bind(accountId, now.toISOString())
    .all<{ id: string; email: string; team_role: Role; invited_by: string; created_at: string; expires_at: string }>();
  return results.map((r) => ({ id: r.id, email: r.email, role: r.team_role, invitedBy: r.invited_by, createdAt: r.created_at, expiresAt: r.expires_at }));
}

const readRole = (input: unknown): Role => {
  if (!isRole(input)) throw new AppError("invalid", "Choose owner, publisher or editor.");
  return input;
};

/**
 * Invites someone to the account, or sends a fresh link to someone already
 * invited (the older link stops working). The reply never says whether the
 * email has a themejs account elsewhere: they find out when they open the link.
 */
export async function inviteTeammate(
  env: Bindings,
  mailer: Mailer,
  by: Pick<Session, "accountId" | "email" | "accountName">,
  emailInput: unknown,
  roleInput: unknown,
  appOrigin: string,
  now = new Date(),
): Promise<TeamInvite> {
  const email = normalizeEmail(emailInput);
  if (!email) throw new AppError("invalid", "Enter a valid email address.");
  const role = readRole(roleInput);
  const onTeam = await env.DB.prepare("SELECT 1 FROM users WHERE account_id = ? AND email = ?").bind(by.accountId, email).first();
  if (onTeam) throw new AppError("conflict", `${email} is already on your team.`);
  if (!(await withinRateLimit(env.DB, `team-invite:account:${by.accountId}`, TEAM_LIMITS.invitesPerHour, now))) {
    throw new AppError("rate_limited", "Too many invitations in the last hour. Try again later.");
  }

  const { plan, info } = await accountPlan(env, by.accountId);
  const at = now.toISOString();
  const token = randomId(43);
  const id = await sha256Hex(token);
  const expiresAt = new Date(now.getTime() + TEAM_INVITE_TTL_MS).toISOString();
  // One statement each, in one batch: the older link for this email stops working, and the
  // new one is only added while people plus open invitations stay within the limit.
  const [, added] = await env.DB.batch([
    env.DB.prepare(`UPDATE team_invites SET cancelled_at = ?2 WHERE ${PENDING} AND email = ?3`).bind(by.accountId, at, email),
    env.DB.prepare(
      `INSERT INTO team_invites (id, account_id, email, team_role, invited_by, created_at, expires_at)
       SELECT ?3, ?1, ?4, ?5, ?6, ?2, ?7
       WHERE (SELECT COUNT(*) FROM users WHERE account_id = ?1) + (SELECT COUNT(*) FROM team_invites WHERE ${PENDING}) < ?8`,
    ).bind(by.accountId, at, id, email, role, by.email, expiresAt, info.team),
  ]);
  if (!added!.meta.changes) throw new AppError("forbidden", `${limitMessage(plan, `${plural(info.team, "person", "people")} on the team`)} Open invitations count too.`);

  await mailer.sendTeamInvite(email, `${appOrigin}/join/${token}`, { agency: by.accountName, role: ROLE_LABELS[role].toLowerCase(), invitedBy: by.email });
  return { id, email, role, invitedBy: by.email, createdAt: at, expiresAt };
}

/** Stops an open invitation's link. Returns the email it was for. */
export async function cancelTeamInvite(env: Bindings, accountId: string, inviteId: string, now = new Date()): Promise<string> {
  const row = await env.DB.prepare(`UPDATE team_invites SET cancelled_at = ?2 WHERE ${PENDING} AND id = ?3 RETURNING email`)
    .bind(accountId, now.toISOString(), inviteId)
    .first<{ email: string }>();
  if (!row) throw notFound("Invitation");
  return row.email;
}

export interface InviteView {
  agency: string;
  email: string;
  role: Role;
  invitedBy: string;
  expiresAt: string;
}

interface InviteRow {
  account_id: string;
  agency: string;
  email: string;
  team_role: Role;
  invited_by: string;
  expires_at: string;
}

async function openInvite(env: Bindings, token: unknown, now: Date): Promise<(InviteRow & { id: string }) | null> {
  if (typeof token !== "string" || !TOKEN.test(token)) return null;
  const id = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT i.account_id, a.name AS agency, i.email, i.team_role, i.invited_by, i.expires_at FROM team_invites i JOIN accounts a ON a.id = i.account_id
     WHERE i.id = ? AND i.used_at IS NULL AND i.cancelled_at IS NULL AND i.expires_at > ?`,
  )
    .bind(id, now.toISOString())
    .first<InviteRow>();
  return row ? { ...row, id } : null;
}

/** What the join page shows, or null when the link is unknown, used, stopped or expired. */
export async function viewTeamInvite(env: Bindings, token: unknown, now = new Date()): Promise<InviteView | null> {
  const row = await openInvite(env, token, now);
  return row ? { agency: row.agency, email: row.email, role: row.team_role, invitedBy: row.invited_by, expiresAt: row.expires_at } : null;
}

const gone = () => new AppError("invalid", "This invitation no longer works. Ask the person who invited you for a new one.");

/**
 * Uses an invitation (once) and signs the person in. Someone already on this
 * team is just signed in. An email that belongs to another themejs account
 * cannot join a second one: each person has one account.
 */
export async function joinTeam(env: Bindings, token: unknown, now = new Date()): Promise<NewSession> {
  const invite = await openInvite(env, token, now);
  if (!invite) throw gone();
  const existing = () => env.DB.prepare("SELECT id, account_id FROM users WHERE email = ?").bind(invite.email).first<{ id: string; account_id: string }>();
  const before = await existing();
  if (before && before.account_id !== invite.account_id) {
    throw new AppError("conflict", `${invite.email} already uses themejs with another account. Each email can belong to one account: ask to be invited with a different email.`);
  }

  const at = now.toISOString();
  const used = await env.DB.prepare("UPDATE team_invites SET used_at = ?1 WHERE id = ?2 AND used_at IS NULL AND cancelled_at IS NULL AND expires_at > ?1")
    .bind(at, invite.id)
    .run();
  if (!used.meta.changes) throw gone();

  if (!before) {
    try {
      await env.DB.prepare("INSERT INTO users (id, account_id, email, role, team_role, created_at) VALUES (?, ?, ?, 'member', ?, ?)")
        .bind(newId("usr"), invite.account_id, invite.email, invite.team_role, at)
        .run();
    } catch {
      // The same email signed up or joined a moment ago: checked below.
    }
  }
  const user = await existing();
  if (!user || user.account_id !== invite.account_id) throw new AppError("conflict", `${invite.email} already uses themejs with another account.`);
  if (!before) await logActivity(env, invite.account_id, { name: invite.email, kind: "team" }, { action: "team.joined", detail: invite.team_role }, now);
  return createSession(env.DB, user.id, now);
}

// Keeps at least one owner: a change that would leave none matches no row.
const KEEPS_AN_OWNER = "(team_role <> 'owner' OR (SELECT COUNT(*) FROM users WHERE account_id = ?2 AND team_role = 'owner') > 1)";
const lastOwner = () => new AppError("conflict", "Every account needs an owner. Make someone else an owner first.");

async function teammate(env: Bindings, accountId: string, userId: string) {
  const row = await env.DB.prepare("SELECT email, team_role FROM users WHERE id = ? AND account_id = ?").bind(userId, accountId).first<{ email: string; team_role: Role }>();
  if (!row) throw notFound("Person");
  return row;
}

/** Changes someone's role. Returns their email. */
export async function setTeammateRole(env: Bindings, accountId: string, userId: string, roleInput: unknown): Promise<string> {
  const role = readRole(roleInput);
  const { email } = await teammate(env, accountId, userId);
  const done = await env.DB.prepare(`UPDATE users SET team_role = ?3 WHERE id = ?1 AND account_id = ?2 AND (?3 = 'owner' OR ${KEEPS_AN_OWNER})`)
    .bind(userId, accountId, role)
    .run();
  if (!done.meta.changes) throw lastOwner();
  return email;
}

/** Removes someone from the team and signs them out everywhere. Their entries in the activity log stay. Returns their email. */
export async function removeTeammate(env: Bindings, accountId: string, userId: string): Promise<string> {
  const { email } = await teammate(env, accountId, userId);
  const done = await env.DB.prepare(`DELETE FROM users WHERE id = ?1 AND account_id = ?2 AND ${KEEPS_AN_OWNER}`).bind(userId, accountId).run();
  if (!done.meta.changes) throw lastOwner();
  return email;
}
