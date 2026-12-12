import type { HolidayKey, Repeat } from "@theme/shared";
import { approvalStatusOf, describeCampaign, recordMemberDecision, type ApprovalState, type OnAnswer, type ApprovalStatus, type ApprovalView, type DecisionInput } from "./approvals";
import { campaignState } from "./campaigns";
import { notFound } from "./errors";
import { createCampaignPreview, type Preview } from "./previews";
import { getCampaignReport, type CampaignReport } from "./reports";
import type { Bindings, CampaignState } from "./types";

/**
 * What a signed-in client member can see (Dec 7): the sites of every client
 * they were invited to, those sites' campaigns, previews and click reports.
 * Read only, apart from approving. Every query starts from client_members by
 * the session's email, and a client counts only within its own account.
 */

// Sites the email may see: through a membership of a client in the site's own account.
const VISIBLE_SITES = `SELECT s.id FROM sites s
  JOIN clients cl ON cl.id = s.client_id AND cl.account_id = s.account_id
  JOIN client_members m ON m.client_id = cl.id
  WHERE m.email = ?`;

export interface WorkspaceCampaign {
  id: string;
  themeName: string;
  startsAt: string | null;
  endsAt: string | null;
  repeat: Repeat | null;
  holiday: HolidayKey | null;
  state: CampaignState;
  approval: ApprovalState;
}

export interface Workspace {
  clientId: string;
  clientName: string;
  agencyName: string;
  sites: { id: string; domain: string; campaigns: WorkspaceCampaign[] }[];
}

/** Every client the email was invited to, with their sites and campaigns. Switched-off campaigns are left out. */
export async function listWorkspaces(env: Bindings, email: string, now = new Date()): Promise<Workspace[]> {
  const { results: clients } = await env.DB.prepare(
    `SELECT cl.id, cl.name, COALESCE(a.brand_name, a.name) AS agency FROM client_members m
     JOIN clients cl ON cl.id = m.client_id JOIN accounts a ON a.id = cl.account_id
     WHERE m.email = ? ORDER BY agency, cl.name`,
  )
    .bind(email)
    .all<{ id: string; name: string; agency: string }>();
  const { results: rows } = await env.DB.prepare(
    `SELECT s.client_id, s.id AS site_id, s.domain, c.id, t.name AS theme_name, c.starts_at, c.ends_at, c.repeat, c.holiday, c.status
     FROM sites s LEFT JOIN campaigns c ON c.site_id = s.id AND c.status <> 'off' LEFT JOIN themes t ON t.id = c.theme_id
     WHERE s.id IN (${VISIBLE_SITES})
     ORDER BY s.domain, c.starts_at IS NULL, c.starts_at DESC, c.created_at DESC`,
  )
    .bind(email)
    .all<{ client_id: string; site_id: string; domain: string; id: string | null; theme_name: string | null; starts_at: string | null; ends_at: string | null; repeat: Repeat | null; holiday: HolidayKey | null; status: "draft" | "published" | "off" }>();

  const workspaces = clients.map((c): Workspace => ({ clientId: c.id, clientName: c.name, agencyName: c.agency, sites: [] }));
  for (const r of rows) {
    const ws = workspaces.find((w) => w.clientId === r.client_id);
    if (!ws) continue;
    let site = ws.sites.find((s) => s.id === r.site_id);
    if (!site) ws.sites.push((site = { id: r.site_id, domain: r.domain, campaigns: [] }));
    if (!r.id) continue;
    site.campaigns.push({
      id: r.id,
      themeName: r.theme_name ?? "Campaign",
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      repeat: r.repeat,
      holiday: r.repeat ? r.holiday : null,
      state: campaignState(r.status, r.starts_at, r.ends_at, now, r.repeat, r.holiday),
      approval: (await approvalStatusOf(env, r.id, now)).state,
    });
  }
  return workspaces;
}

/** The campaign's account, if the email may see it; otherwise not found, as for anyone else's campaign. */
async function visibleCampaign(env: Bindings, email: string, campaignId: string): Promise<{ accountId: string }> {
  const row = await env.DB.prepare(
    `SELECT s.account_id FROM campaigns c JOIN sites s ON s.id = c.site_id
     WHERE c.id = ? AND c.status <> 'off' AND c.site_id IN (${VISIBLE_SITES})`,
  )
    .bind(campaignId, email)
    .first<{ account_id: string }>();
  if (!row) throw notFound("Campaign");
  return { accountId: row.account_id };
}

export interface ClientCampaign extends ApprovalView {
  id: string;
  report: CampaignReport;
}

export async function getClientCampaign(env: Bindings, email: string, campaignId: string, now = new Date()): Promise<ClientCampaign> {
  const { accountId } = await visibleCampaign(env, email, campaignId);
  return {
    id: campaignId,
    ...(await describeCampaign(env, campaignId, now)),
    status: await approvalStatusOf(env, campaignId, now),
    report: await getCampaignReport(env, accountId, campaignId),
  };
}

export async function clientCampaignPreview(env: Bindings, email: string, campaignId: string, now = new Date()): Promise<Preview> {
  const { accountId } = await visibleCampaign(env, email, campaignId);
  return createCampaignPreview(env, accountId, campaignId, now);
}

export async function decideAsMember(
  env: Bindings,
  email: string,
  campaignId: string,
  input: DecisionInput,
  now = new Date(),
  onAnswer?: OnAnswer,
): Promise<ApprovalStatus> {
  await visibleCampaign(env, email, campaignId);
  return recordMemberDecision(env, email, campaignId, input, now, onAnswer);
}
