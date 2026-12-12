import { isText, type HolidayKey, type Repeat } from "@theme/shared";
import { brandOf, type Brand } from "./branding";
import { withinRateLimit } from "./auth";
import { sha256Hex } from "./crypto";
import { logCampaignActivity } from "./activity";
import { AppError, notFound } from "./errors";
import { newId, randomId } from "./ids";
import { createCampaignPreview, type Preview } from "./previews";
import type { Bindings, CampaignState } from "./types";
import { campaignState } from "./campaigns";

/**
 * Approval links (Dec 7). The agency makes a link for one campaign and sends
 * it however it likes. Whoever opens it sees the campaign, can preview it on
 * the real site, and approves it or asks for changes, giving their name. No
 * sign-in. Invited client members can do the same from the client pages.
 *
 * Each decision records a hash of the design and dates it was made on, so an
 * approval covers exactly that version: after any change the campaign shows
 * "changed since". Approving never publishes: the agency still does that.
 */

export const APPROVAL_TTL_MS = 14 * 24 * 60 * 60 * 1000;
export const APPROVAL_LIMITS = { name: 80, note: 1000, decisionsPerHour: 20, previewsPerHour: 30 } as const;

export type Decision = "approved" | "changes";

export interface ApprovalDecision {
  decision: Decision;
  name: string;
  via: "link" | "member";
  note: string | null;
  createdAt: string;
  /** True when made on the campaign as it is now. */
  current: boolean;
}

/** none: nobody has decided yet; changed: the campaign changed after the last decision. */
export type ApprovalState = "none" | "approved" | "changes" | "changed";

export interface ApprovalStatus {
  state: ApprovalState;
  latest: ApprovalDecision | null;
  /** Newest first. */
  history: ApprovalDecision[];
  /** The open link's dates; the link itself is shown only once, when made. */
  link: { createdAt: string; expiresAt: string } | null;
  /** The version a decision now would cover. */
  version: string;
}

interface VersionRow {
  settings: string;
  starts_at: string | null;
  ends_at: string | null;
  repeat: Repeat | null;
  holiday?: HolidayKey | null;
}

/**
 * The design and dates as one hash: what an approval covers. A holiday the
 * runs follow (Dec 12) is added only when set, so approvals made before then
 * still match.
 */
export const campaignVersion = (r: VersionRow) =>
  sha256Hex(JSON.stringify([r.settings, r.starts_at, r.ends_at, r.repeat, ...(r.repeat && r.holiday ? [r.holiday] : [])]));

async function versionRow(env: Bindings, campaignId: string): Promise<VersionRow> {
  const row = await env.DB.prepare("SELECT settings, starts_at, ends_at, repeat, holiday FROM campaigns WHERE id = ?").bind(campaignId).first<VersionRow>();
  if (!row) throw notFound("Campaign");
  return row;
}

/** Status for a campaign the caller has already been allowed to see. */
export async function approvalStatusOf(env: Bindings, campaignId: string, now = new Date()): Promise<ApprovalStatus> {
  const version = await campaignVersion(await versionRow(env, campaignId));
  const { results } = await env.DB.prepare(
    "SELECT decision, name, via, note, version, created_at FROM approval_decisions WHERE campaign_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 50",
  )
    .bind(campaignId)
    .all<{ decision: Decision; name: string; via: "link" | "member"; note: string | null; version: string; created_at: string }>();
  const history = results.map((r) => ({ decision: r.decision, name: r.name, via: r.via, note: r.note, createdAt: r.created_at, current: r.version === version }));
  const latest = history[0] ?? null;
  const link = await env.DB.prepare(
    "SELECT created_at, expires_at FROM approval_links WHERE campaign_id = ? AND cancelled_at IS NULL AND expires_at > ? ORDER BY created_at DESC LIMIT 1",
  )
    .bind(campaignId, now.toISOString())
    .first<{ created_at: string; expires_at: string }>();
  return {
    state: !latest ? "none" : !latest.current ? "changed" : latest.decision,
    latest,
    history,
    link: link ? { createdAt: link.created_at, expiresAt: link.expires_at } : null,
    version,
  };
}

const OWNED = "id = ? AND site_id IN (SELECT id FROM sites WHERE account_id = ?)";

async function assertOwnCampaign(env: Bindings, accountId: string, campaignId: string) {
  if (!(await env.DB.prepare(`SELECT 1 FROM campaigns WHERE ${OWNED}`).bind(campaignId, accountId).first())) throw notFound("Campaign");
}

export async function getApprovalStatus(env: Bindings, accountId: string, campaignId: string, now = new Date()): Promise<ApprovalStatus> {
  await assertOwnCampaign(env, accountId, campaignId);
  return approvalStatusOf(env, campaignId, now);
}

/** Makes a new link for the campaign, closing any older one. The token is returned only here. */
export async function createApprovalLink(
  env: Bindings,
  accountId: string,
  campaignId: string,
  now = new Date(),
): Promise<{ token: string; expiresAt: string; replaced: boolean }> {
  await assertOwnCampaign(env, accountId, campaignId);
  const token = randomId(43);
  const at = now.toISOString();
  const expiresAt = new Date(now.getTime() + APPROVAL_TTL_MS).toISOString();
  const [closedOld] = await env.DB.batch([
    env.DB.prepare("UPDATE approval_links SET cancelled_at = ?1 WHERE campaign_id = ?2 AND cancelled_at IS NULL AND expires_at > ?1").bind(at, campaignId),
    env.DB.prepare("INSERT INTO approval_links (id, campaign_id, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(await sha256Hex(token), campaignId, at, expiresAt),
  ]);
  return { token, expiresAt, replaced: (closedOld?.meta.changes ?? 0) > 0 };
}

/** Stops the campaign's link from working. Decisions already made stay. */
export async function cancelApprovalLink(env: Bindings, accountId: string, campaignId: string, now = new Date()): Promise<void> {
  await assertOwnCampaign(env, accountId, campaignId);
  await env.DB.prepare("UPDATE approval_links SET cancelled_at = ? WHERE campaign_id = ? AND cancelled_at IS NULL").bind(now.toISOString(), campaignId).run();
}

/** What the approval page shows. Holds nothing about the agency beyond its name. */
export interface ApprovalView {
  agencyName: string;
  clientName: string | null;
  domain: string;
  themeName: string;
  startsAt: string | null;
  endsAt: string | null;
  repeat: Repeat | null;
  holiday: HolidayKey | null;
  state: CampaignState;
  status: ApprovalStatus;
}

const TOKEN = /^[A-Za-z0-9]{43}$/;
const closed = () => new AppError("not_found", "This approval link has expired or was replaced. Ask for a new one.");

interface LinkRow {
  link_id: string;
  campaign_id: string;
  account_id: string;
}

async function openLink(env: Bindings, token: unknown, now: Date): Promise<LinkRow> {
  if (typeof token !== "string" || !TOKEN.test(token)) throw closed();
  const row = await env.DB.prepare(
    `SELECT l.id AS link_id, l.campaign_id, s.account_id FROM approval_links l
     JOIN campaigns c ON c.id = l.campaign_id JOIN sites s ON s.id = c.site_id
     WHERE l.id = ? AND l.cancelled_at IS NULL AND l.expires_at > ?`,
  )
    .bind(await sha256Hex(token), now.toISOString())
    .first<LinkRow>();
  if (!row) throw closed();
  return row;
}

/** The campaign behind a campaign ID, with the names a client sees. Callers check access first. */
export async function describeCampaign(env: Bindings, campaignId: string, now = new Date()): Promise<Omit<ApprovalView, "status">> {
  const r = await env.DB.prepare(
    `SELECT COALESCE(a.brand_name, a.name) AS agency_name, cl.name AS client_name, s.domain, t.name AS theme_name, c.starts_at, c.ends_at, c.repeat, c.holiday, c.status
     FROM campaigns c JOIN sites s ON s.id = c.site_id JOIN accounts a ON a.id = s.account_id
     LEFT JOIN clients cl ON cl.id = s.client_id AND cl.account_id = s.account_id
     LEFT JOIN themes t ON t.id = c.theme_id
     WHERE c.id = ?`,
  )
    .bind(campaignId)
    .first<{ agency_name: string; client_name: string | null; domain: string; theme_name: string | null; starts_at: string | null; ends_at: string | null; repeat: Repeat | null; holiday: HolidayKey | null; status: "draft" | "published" | "off" }>();
  if (!r) throw notFound("Campaign");
  return {
    agencyName: r.agency_name,
    clientName: r.client_name,
    domain: r.domain,
    themeName: r.theme_name ?? "Campaign",
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    repeat: r.repeat,
    holiday: r.repeat ? r.holiday : null,
    state: campaignState(r.status, r.starts_at, r.ends_at, now, r.repeat, r.holiday),
  };
}

export async function viewApprovalLink(env: Bindings, token: unknown, now = new Date()): Promise<ApprovalView> {
  const link = await openLink(env, token, now);
  return { ...(await describeCampaign(env, link.campaign_id, now)), status: await approvalStatusOf(env, link.campaign_id, now) };
}

/** Opens a preview of the campaign on its site for whoever holds the link. */
export async function previewFromLink(env: Bindings, token: unknown, now = new Date()): Promise<Preview> {
  const link = await openLink(env, token, now);
  if (!(await withinRateLimit(env.DB, `approval:preview:${link.link_id}`, APPROVAL_LIMITS.previewsPerHour, now))) {
    throw new AppError("rate_limited", "Too many previews from this link in the last hour. Try again later.");
  }
  return createCampaignPreview(env, link.account_id, link.campaign_id, now);
}

export interface DecisionInput {
  decision: unknown;
  /** The version the person was shown, from the page. */
  version: unknown;
  note?: unknown;
  name?: unknown;
}

function readDecision(input: DecisionInput): { decision: Decision; note: string | null } {
  if (input.decision !== "approved" && input.decision !== "changes") throw new AppError("invalid", "Choose Approve or Ask for changes.");
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (note.length > APPROVAL_LIMITS.note || (note && !isText(note.replace(/\r?\n/g, " "), APPROVAL_LIMITS.note))) {
    throw new AppError("invalid", `Keep the note to ${APPROVAL_LIMITS.note} characters of plain text.`);
  }
  if (input.decision === "changes" && !note) throw new AppError("invalid", "Say what should change, so the agency knows what to do.");
  return { decision: input.decision, note: note || null };
}

/** Called after an answer is saved, to send the email alerts (Dec 11). Must never throw. */
export type OnAnswer = (campaignId: string, answer: { decision: Decision; name: string; note: string | null }) => Promise<unknown>;

async function record(
  env: Bindings,
  campaignId: string,
  input: DecisionInput,
  by: { name: string; via: "link" | "member" },
  now: Date,
  onAnswer?: OnAnswer,
): Promise<ApprovalStatus> {
  const { decision, note } = readDecision(input);
  const version = await campaignVersion(await versionRow(env, campaignId));
  if (input.version !== version) {
    throw new AppError("conflict", "The agency changed this campaign while you were looking at it. Reload the page to see the latest version, then decide.");
  }
  await env.DB.prepare("INSERT INTO approval_decisions (id, campaign_id, decision, version, name, via, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(newId("dec"), campaignId, decision, version, by.name, by.via, note, now.toISOString())
    .run();
  await logCampaignActivity(
    env,
    campaignId,
    { name: by.name, kind: by.via === "link" ? "link" : "client" },
    { action: decision === "approved" ? "approval.approved" : "approval.changes", detail: note },
    now,
  );
  if (onAnswer) {
    try {
      await onAnswer(campaignId, { decision, name: by.name, note });
    } catch (err) {
      console.error("Could not send answer alerts", err instanceof Error ? err.message : err);
    }
  }
  return approvalStatusOf(env, campaignId, now);
}

/** A decision from the approval link. The person gives their name, which the agency sees. */
export async function decideByLink(env: Bindings, token: unknown, input: DecisionInput, now = new Date(), onAnswer?: OnAnswer): Promise<ApprovalStatus> {
  const link = await openLink(env, token, now);
  const name = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  if (!name || !isText(name, APPROVAL_LIMITS.name)) throw new AppError("invalid", `Enter your name (up to ${APPROVAL_LIMITS.name} characters), so the agency knows who decided.`);
  if (!(await withinRateLimit(env.DB, `approval:decide:${link.link_id}`, APPROVAL_LIMITS.decisionsPerHour, now))) {
    throw new AppError("rate_limited", "Too many answers from this link in the last hour. Try again later.");
  }
  return record(env, link.campaign_id, input, { name, via: "link" }, now, onAnswer);
}

/** A decision from a signed-in client member. `campaignId` must already be checked as theirs (client-view.ts). */
export async function recordMemberDecision(
  env: Bindings,
  email: string,
  campaignId: string,
  input: DecisionInput,
  now = new Date(),
  onAnswer?: OnAnswer,
): Promise<ApprovalStatus> {
  return record(env, campaignId, input, { name: email, via: "member" }, now, onAnswer);
}

/** The agency's brand for an approval link's page (white label, Dec 12). An expired or wrong link gets no brand. */
export async function brandForApprovalLink(env: Bindings, token: unknown, now = new Date()): Promise<Brand | null> {
  try {
    return await brandOf(env, (await openLink(env, token, now)).account_id);
  } catch (e) {
    if (e instanceof AppError) return null;
    throw e;
  }
}
