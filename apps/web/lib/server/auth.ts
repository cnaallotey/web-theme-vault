import { isText } from "@theme/shared";
import { sha256Hex } from "./crypto";
import { AppError } from "./errors";
import { newId, randomId } from "./ids";
import type { Mailer } from "./mailer";
import type { Role } from "./roles";
import type { Bindings, Session } from "./types";

/**
 * Passwordless sign-in by emailed link (approved Dec 5, 2026).
 * - Link tokens: 43 random characters (about 256 bits), stored only as SHA-256,
 *   single use, valid for 15 minutes.
 * - Sessions: same token format, stored only as SHA-256, 30 days, extended
 *   while in use, deleted on sign-out.
 * - The reply never says whether an email has an account.
 */

export const LINK_TTL_MS = 15 * 60 * 1000;
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SLIDE_AFTER_MS = 24 * 60 * 60 * 1000;
export const RATE_LIMITS = { perEmail: 5, perIp: 20, windowMs: 60 * 60 * 1000 } as const;

const TOKEN = /^[A-Za-z0-9]{43}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const email = input.trim().toLowerCase();
  return email.length <= 254 && EMAIL.test(email) ? email : null;
}

export function normalizeAccountName(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const name = input.trim().replace(/\s+/g, " ");
  return isText(name, 80) ? name : null;
}

/** Fixed-window counter (one hour). Returns false once `limit` is passed inside the window. */
export async function withinRateLimit(db: D1Database, key: string, limit: number, now: Date): Promise<boolean> {
  const at = now.toISOString();
  const windowOpenedAfter = new Date(now.getTime() - RATE_LIMITS.windowMs).toISOString();
  const row = await db
    .prepare(
      `INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)
       ON CONFLICT (key) DO UPDATE SET
         count = CASE WHEN window_start <= ?3 THEN 1 ELSE count + 1 END,
         window_start = CASE WHEN window_start <= ?3 THEN ?2 ELSE window_start END
       RETURNING count`,
    )
    .bind(key, at, windowOpenedAfter)
    .first<{ count: number }>();
  return (row?.count ?? 1) <= limit;
}

export interface LinkRequest {
  purpose: "signin" | "signup";
  email: unknown;
  accountName?: unknown;
  ip: string;
  appOrigin: string;
}

/**
 * Emails a sign-in link. Resolves the same way whether or not the email has an
 * account: sign-in for an unknown email sends nothing, and sign-up for a known
 * email sends a sign-in link instead.
 */
export async function requestSignInLink(env: Bindings, mailer: Mailer, req: LinkRequest, now = new Date()): Promise<void> {
  const email = normalizeEmail(req.email);
  if (!email) throw new AppError("invalid", "Enter a valid email address.");
  const accountName = req.purpose === "signup" ? normalizeAccountName(req.accountName) : null;
  if (req.purpose === "signup" && !accountName) throw new AppError("invalid", "Enter your agency or shop name (up to 80 characters).");

  const okEmail = await withinRateLimit(env.DB, `link:email:${email}`, RATE_LIMITS.perEmail, now);
  const okIp = await withinRateLimit(env.DB, `link:ip:${req.ip}`, RATE_LIMITS.perIp, now);
  if (!okEmail || !okIp) throw new AppError("rate_limited", "Too many sign-in emails. Try again in an hour.");

  const exists = await env.DB.prepare("SELECT 1 FROM users WHERE email = ?").bind(email).first();
  if (req.purpose === "signin" && !exists) return;
  const purpose = exists ? "signin" : "signup";

  const token = randomId(43);
  await env.DB.prepare(
    `INSERT INTO login_tokens (id, email, purpose, account_name, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(await sha256Hex(token), email, purpose, accountName, now.toISOString(), new Date(now.getTime() + LINK_TTL_MS).toISOString())
    .run();

  await mailer.sendSignInLink(email, `${req.appOrigin}/auth/verify?token=${token}`, purpose);
}

export interface NewSession {
  token: string;
  expiresAt: Date;
}

/** Starts a dashboard session for a user. Used after a sign-in link or a team invitation. */
export async function createSession(db: D1Database, userId: string, now: Date): Promise<NewSession> {
  const token = randomId(43);
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  await db
    .prepare("INSERT INTO sessions (id, user_id, created_at, expires_at, last_seen_at) VALUES (?, ?, ?, ?, ?)")
    .bind(await sha256Hex(token), userId, now.toISOString(), expiresAt.toISOString(), now.toISOString())
    .run();
  return { token, expiresAt };
}

const expired = () => new AppError("invalid", "This sign-in link has expired or was already used. Request a new one.");

/** Uses up a sign-in link (once) and starts a session. Creates the account on first sign-up. */
export async function consumeLoginToken(env: Bindings, token: unknown, now = new Date()): Promise<NewSession> {
  if (typeof token !== "string" || !TOKEN.test(token)) throw expired();
  const at = now.toISOString();

  // Marking it used and checking it are one statement, so a link works exactly once.
  const row = await env.DB.prepare(
    `UPDATE login_tokens SET used_at = ?1 WHERE id = ?2 AND used_at IS NULL AND expires_at > ?1 AND audience = 'account'
     RETURNING email, purpose, account_name`,
  )
    .bind(at, await sha256Hex(token))
    .first<{ email: string; purpose: "signin" | "signup"; account_name: string | null }>();
  if (!row) throw expired();

  // Housekeeping: forget links that expired more than a day ago.
  await env.DB.prepare("DELETE FROM login_tokens WHERE expires_at < ?")
    .bind(new Date(now.getTime() - SLIDE_AFTER_MS).toISOString())
    .run();

  const findUser = () => env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(row.email).first<{ id: string }>();
  let user = await findUser();
  if (!user && row.purpose === "signup" && row.account_name) {
    const accountId = newId("acc");
    const userId = newId("usr");
    try {
      await env.DB.batch([
        env.DB.prepare("INSERT INTO accounts (id, name, created_at) VALUES (?, ?, ?)").bind(accountId, row.account_name, at),
        env.DB.prepare("INSERT INTO users (id, account_id, email, role, team_role, created_at) VALUES (?, ?, ?, 'owner', 'owner', ?)").bind(userId, accountId, row.email, at),
      ]);
    } catch {
      // Two sign-up links used at once: the other one created the user.
    }
    user = await findUser();
  }
  if (!user) throw expired();
  return createSession(env.DB, user.id, now);
}

/** Returns the signed-in user for a session cookie value, or null. */
export async function getSession(env: Bindings, token: unknown, now = new Date()): Promise<Session | null> {
  if (typeof token !== "string" || !TOKEN.test(token)) return null;
  const id = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT s.last_seen_at, u.id AS user_id, u.account_id, u.email, u.team_role, a.name AS account_name
     FROM sessions s JOIN users u ON u.id = s.user_id JOIN accounts a ON a.id = u.account_id
     WHERE s.id = ? AND s.expires_at > ?`,
  )
    .bind(id, now.toISOString())
    .first<{ last_seen_at: string; user_id: string; account_id: string; email: string; team_role: Role; account_name: string }>();
  if (!row) return null;

  if (now.getTime() - Date.parse(row.last_seen_at) > SLIDE_AFTER_MS) {
    await env.DB.prepare("UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?")
      .bind(now.toISOString(), new Date(now.getTime() + SESSION_TTL_MS).toISOString(), id)
      .run();
  }
  return { userId: row.user_id, accountId: row.account_id, email: row.email, accountName: row.account_name, role: row.team_role };
}

export async function deleteSession(env: Bindings, token: unknown): Promise<void> {
  if (typeof token !== "string" || !TOKEN.test(token)) return;
  await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(await sha256Hex(token)).run();
}
