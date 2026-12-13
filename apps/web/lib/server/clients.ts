import { isText } from "@theme/shared";
import { accountPlan, limitMessage, plural } from "./plans";
import { normalizeEmail, withinRateLimit } from "./auth";
import { brandOf, mailBrand } from "./branding";
import { sha256Hex } from "./crypto";
import { AppError, notFound } from "./errors";
import { newId, randomId } from "./ids";
import type { Mailer } from "./mailer";
import type { Bindings, Site } from "./types";
import { getSite } from "./sites";

/**
 * Client workspaces (Dec 7): an agency groups its sites by client and invites
 * the client's people to see them. Every function here is scoped to the
 * agency's account; another account's client is not found.
 */

export interface Client {
  id: string;
  name: string;
  createdAt: string;
  siteCount: number;
  memberCount: number;
}

export interface ClientMember {
  id: string;
  email: string;
  createdAt: string;
}

/** How many clients and people a client each plan allows: see PLANS in plans.ts (Dec 13). */
export const CLIENT_LIMITS = {
  name: 60,
  /** Invitation emails an account can send in an hour. */
  invitesPerHour: 30,
} as const;

/** Invitation links last a week, so they survive a weekend in someone's inbox. */
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function cleanName(input: unknown): string {
  const name = typeof input === "string" ? input.trim().replace(/\s+/g, " ") : "";
  if (!isText(name, CLIENT_LIMITS.name) || !name) throw new AppError("invalid", `Give the client a name of up to ${CLIENT_LIMITS.name} characters.`);
  return name;
}

interface ClientRow {
  id: string;
  name: string;
  created_at: string;
  site_count: number;
  member_count: number;
}

const toClient = (r: ClientRow): Client => ({ id: r.id, name: r.name, createdAt: r.created_at, siteCount: r.site_count, memberCount: r.member_count });

const SELECT_CLIENT = `SELECT c.id, c.name, c.created_at,
  (SELECT COUNT(*) FROM sites s WHERE s.client_id = c.id AND s.account_id = c.account_id) AS site_count,
  (SELECT COUNT(*) FROM client_members m WHERE m.client_id = c.id) AS member_count
  FROM clients c`;

export async function listClients(env: Bindings, accountId: string): Promise<Client[]> {
  const { results } = await env.DB.prepare(`${SELECT_CLIENT} WHERE c.account_id = ? ORDER BY c.name COLLATE NOCASE`).bind(accountId).all<ClientRow>();
  return results.map(toClient);
}

export async function getClient(env: Bindings, accountId: string, clientId: string): Promise<Client> {
  const row = await env.DB.prepare(`${SELECT_CLIENT} WHERE c.id = ? AND c.account_id = ?`).bind(clientId, accountId).first<ClientRow>();
  if (!row) throw notFound("Client");
  return toClient(row);
}

export async function createClient(env: Bindings, accountId: string, nameInput: unknown, now = new Date()): Promise<Client> {
  const name = cleanName(nameInput);
  const { plan, info } = await accountPlan(env, accountId);
  const id = newId("cli");
  const added = await env.DB.prepare(
    `INSERT INTO clients (id, account_id, name, created_at)
     SELECT ?1, ?2, ?3, ?4
     WHERE (SELECT COUNT(*) FROM clients WHERE account_id = ?2) < ?5
       AND NOT EXISTS (SELECT 1 FROM clients WHERE account_id = ?2 AND name = ?3 COLLATE NOCASE)`,
  )
    .bind(id, accountId, name, now.toISOString(), info.clients)
    .run();
  if (!added.meta.changes) {
    const taken = await env.DB.prepare("SELECT 1 FROM clients WHERE account_id = ? AND name = ? COLLATE NOCASE").bind(accountId, name).first();
    throw taken ? new AppError("conflict", `You already have a client called ${name}.`) : new AppError("forbidden", limitMessage(plan, plural(info.clients, "client")));
  }
  return getClient(env, accountId, id);
}

export async function renameClient(env: Bindings, accountId: string, clientId: string, nameInput: unknown): Promise<Client> {
  await getClient(env, accountId, clientId);
  const name = cleanName(nameInput);
  const taken = await env.DB.prepare("SELECT 1 FROM clients WHERE account_id = ? AND name = ? COLLATE NOCASE AND id <> ?").bind(accountId, name, clientId).first();
  if (taken) throw new AppError("conflict", `You already have a client called ${name}.`);
  await env.DB.prepare("UPDATE clients SET name = ? WHERE id = ? AND account_id = ?").bind(name, clientId, accountId).run();
  return getClient(env, accountId, clientId);
}

/** Removes the client and everyone invited to it. Its sites stay, with no client. */
export async function deleteClient(env: Bindings, accountId: string, clientId: string): Promise<Client> {
  const client = await getClient(env, accountId, clientId);
  await env.DB.batch([
    env.DB.prepare("UPDATE sites SET client_id = NULL WHERE client_id = ? AND account_id = ?").bind(clientId, accountId),
    env.DB.prepare("DELETE FROM clients WHERE id = ? AND account_id = ?").bind(clientId, accountId),
  ]);
  return client;
}

/** Puts a site under one of the account's clients, or under none. */
export async function setSiteClient(env: Bindings, accountId: string, siteId: string, clientId: string | null): Promise<Site> {
  await getSite(env, accountId, siteId);
  if (clientId !== null) await getClient(env, accountId, clientId);
  await env.DB.prepare("UPDATE sites SET client_id = ? WHERE id = ? AND account_id = ?").bind(clientId, siteId, accountId).run();
  return getSite(env, accountId, siteId);
}

export async function listClientSites(env: Bindings, accountId: string, clientId: string): Promise<{ id: string; domain: string }[]> {
  await getClient(env, accountId, clientId);
  const { results } = await env.DB.prepare("SELECT id, domain FROM sites WHERE client_id = ? AND account_id = ? ORDER BY domain").bind(clientId, accountId).all<{ id: string; domain: string }>();
  return results;
}

export async function listMembers(env: Bindings, accountId: string, clientId: string): Promise<ClientMember[]> {
  await getClient(env, accountId, clientId);
  const { results } = await env.DB.prepare(
    "SELECT m.id, m.email, m.created_at FROM client_members m JOIN clients c ON c.id = m.client_id WHERE m.client_id = ? AND c.account_id = ? ORDER BY m.email",
  )
    .bind(clientId, accountId)
    .all<{ id: string; email: string; created_at: string }>();
  return results.map((r) => ({ id: r.id, email: r.email, createdAt: r.created_at }));
}

/**
 * Invites someone to see the client's sites, or sends a fresh invitation to
 * someone already invited. The email carries a one-time link to the client
 * pages, valid for a week.
 */
export async function inviteMember(
  env: Bindings,
  mailer: Mailer,
  accountId: string,
  clientId: string,
  emailInput: unknown,
  appOrigin: string,
  now = new Date(),
): Promise<ClientMember> {
  const client = await getClient(env, accountId, clientId);
  const email = normalizeEmail(emailInput);
  if (!email) throw new AppError("invalid", "Enter a valid email address.");
  if (!(await withinRateLimit(env.DB, `invite:account:${accountId}`, CLIENT_LIMITS.invitesPerHour, now))) {
    throw new AppError("rate_limited", "Too many invitations in the last hour. Try again later.");
  }

  const { info } = await accountPlan(env, accountId);
  const at = now.toISOString();
  await env.DB.prepare(
    `INSERT INTO client_members (id, client_id, email, created_at)
     SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM client_members WHERE client_id = ?2) < ?5
     ON CONFLICT (client_id, email) DO NOTHING`,
  )
    .bind(newId("mem"), clientId, email, at, info.peoplePerClient)
    .run();
  const member = await env.DB.prepare("SELECT id, email, created_at FROM client_members WHERE client_id = ? AND email = ?")
    .bind(clientId, email)
    .first<{ id: string; email: string; created_at: string }>();
  if (!member) throw new AppError("invalid", `A client can have up to ${info.peoplePerClient} people.`);

  // The client sees the agency as it chose to appear (white label, Dec 12).
  const brand = await brandOf(env, accountId);
  const token = randomId(43);
  await env.DB.prepare(
    "INSERT INTO login_tokens (id, email, purpose, audience, created_at, expires_at) VALUES (?, ?, 'signin', 'client', ?, ?)",
  )
    .bind(await sha256Hex(token), email, at, new Date(now.getTime() + INVITE_TTL_MS).toISOString())
    .run();
  await mailer.sendClientLink(email, `${appOrigin}/client/verify?token=${token}`, { agency: brand.name, client: client.name }, mailBrand(brand, env));
  return { id: member.id, email: member.email, createdAt: member.created_at };
}

/** Takes away someone's access to the client's sites at once. Returns their email. */
export async function removeMember(env: Bindings, accountId: string, clientId: string, memberId: string): Promise<string> {
  await getClient(env, accountId, clientId);
  const removed = await env.DB.prepare("DELETE FROM client_members WHERE id = ? AND client_id = ? RETURNING email").bind(memberId, clientId).first<{ email: string }>();
  if (!removed) throw notFound("Person");
  return removed.email;
}
