import { normalizeEmail, RATE_LIMITS, SESSION_TTL_MS, withinRateLimit, LINK_TTL_MS, type NewSession } from "./auth";
import { brandForClientEmail, mailBrand } from "./branding";
import { sha256Hex } from "./crypto";
import { AppError } from "./errors";
import { randomId } from "./ids";
import type { Mailer } from "./mailer";
import type { Bindings, ClientSession } from "./types";

/**
 * Sign-in for the client pages (Dec 7): people an agency invited to see a
 * client's sites. Same link and session rules as the dashboard (auth.ts), kept
 * apart from it: client links never open the dashboard and dashboard links
 * never open the client pages. A session names only an email; what it can see
 * is looked up in client_members on every request.
 */

const TOKEN = /^[A-Za-z0-9]{43}$/;
const SLIDE_AFTER_MS = 24 * 60 * 60 * 1000;

const isMember = async (env: Bindings, email: string) =>
  !!(await env.DB.prepare(
    "SELECT 1 FROM client_members m JOIN clients c ON c.id = m.client_id WHERE m.email = ? LIMIT 1",
  )
    .bind(email)
    .first());

/** Emails a sign-in link to someone invited to a client. Says the same thing whether or not they were invited. */
export async function requestClientLink(env: Bindings, mailer: Mailer, req: { email: unknown; ip: string; appOrigin: string }, now = new Date()): Promise<void> {
  const email = normalizeEmail(req.email);
  if (!email) throw new AppError("invalid", "Enter a valid email address.");
  const okEmail = await withinRateLimit(env.DB, `link:email:${email}`, RATE_LIMITS.perEmail, now);
  const okIp = await withinRateLimit(env.DB, `link:ip:${req.ip}`, RATE_LIMITS.perIp, now);
  if (!okEmail || !okIp) throw new AppError("rate_limited", "Too many sign-in emails. Try again in an hour.");
  if (!(await isMember(env, email))) return;

  const token = randomId(43);
  await env.DB.prepare("INSERT INTO login_tokens (id, email, purpose, audience, created_at, expires_at) VALUES (?, ?, 'signin', 'client', ?, ?)")
    .bind(await sha256Hex(token), email, now.toISOString(), new Date(now.getTime() + LINK_TTL_MS).toISOString())
    .run();
  // Branded only when everyone who invited this person is the same agency (Dec 12).
  const brand = await brandForClientEmail(env, email);
  await mailer.sendClientLink(email, `${req.appOrigin}/client/verify?token=${token}`, undefined, brand ? mailBrand(brand, env) : undefined);
}

const expired = () => new AppError("invalid", "This link has expired or was already used. Ask for a new one on the sign-in page.");

/** Uses up a client link (once) and starts a client session, if the person is still invited somewhere. */
export async function consumeClientToken(env: Bindings, token: unknown, now = new Date()): Promise<NewSession> {
  if (typeof token !== "string" || !TOKEN.test(token)) throw expired();
  const at = now.toISOString();
  const row = await env.DB.prepare(
    `UPDATE login_tokens SET used_at = ?1 WHERE id = ?2 AND used_at IS NULL AND expires_at > ?1 AND audience = 'client'
     RETURNING email`,
  )
    .bind(at, await sha256Hex(token))
    .first<{ email: string }>();
  if (!row || !(await isMember(env, row.email))) throw expired();

  const session = randomId(43);
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  await env.DB.prepare("INSERT INTO client_sessions (id, email, created_at, expires_at, last_seen_at) VALUES (?, ?, ?, ?, ?)")
    .bind(await sha256Hex(session), row.email, at, expiresAt.toISOString(), at)
    .run();
  return { token: session, expiresAt };
}

export async function getClientSession(env: Bindings, token: unknown, now = new Date()): Promise<ClientSession | null> {
  if (typeof token !== "string" || !TOKEN.test(token)) return null;
  const id = await sha256Hex(token);
  const row = await env.DB.prepare("SELECT email, last_seen_at FROM client_sessions WHERE id = ? AND expires_at > ?")
    .bind(id, now.toISOString())
    .first<{ email: string; last_seen_at: string }>();
  if (!row) return null;
  if (now.getTime() - Date.parse(row.last_seen_at) > SLIDE_AFTER_MS) {
    await env.DB.prepare("UPDATE client_sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?")
      .bind(now.toISOString(), new Date(now.getTime() + SESSION_TTL_MS).toISOString(), id)
      .run();
  }
  return { email: row.email };
}

export async function deleteClientSession(env: Bindings, token: unknown): Promise<void> {
  if (typeof token !== "string" || !TOKEN.test(token)) return;
  await env.DB.prepare("DELETE FROM client_sessions WHERE id = ?").bind(await sha256Hex(token)).run();
}
