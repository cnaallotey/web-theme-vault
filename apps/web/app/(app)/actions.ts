"use server";

import { env } from "cloudflare:workers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PICK_PARAM } from "@theme/shared";
import type { ActionResult } from "../../lib/next/action-result";
import { samplePreviewUrl, sitePreviewUrl } from "../../lib/next/preview-urls";
import { dateOrNull, json, log, run, text } from "./action-kit";
import {
  AppError,
  ALERT_KINDS,
  setAlertPrefs,
  can,
  cancelTeamInvite,
  inviteTeammate,
  isRole,
  ROLE_LABELS,
  removeTeammate,
  setTeammateRole,
  getClient,
  copyTheme,
  createCampaign,
  createCampaignPreview,
  createSite,
  createThemePreview,
  cancelApprovalLink,
  createApprovalLink,
  createClient,
  deleteClient,
  getMailer,
  inviteMember,
  removeMember,
  renameClient,
  setSiteClient,
  createUpload,
  deleteUpload,
  getSite,
  publishCampaign,
  readPickPlace,
  siteOrigins,
  startPick,
  savePalette,
  switchOffCampaign,
  updateCampaign,
  updateExcludePaths,
  updateTheme,
  type Upload,
} from "../../lib/server";

const roleWord = (role: string) => (isRole(role) ? ROLE_LABELS[role].toLowerCase() : role);
const article = (role: string) => (role === "publisher" ? "a" : "an");

export async function createSiteAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  let siteId = "";
  const result = await run<undefined>("publish", async (s) => {
    siteId = (await createSite(env, s.accountId, text(form, "domain"))).id;
    await log(s, { action: "site.added", siteId });
    return { ok: true };
  });
  if (result.ok) redirect(`/sites/${siteId}`);
  return result;
}

export async function saveExcludePathsAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run("publish", async (s) => {
    const siteId = text(form, "siteId");
    await updateExcludePaths(env, s.accountId, siteId, text(form, "paths").split(/\r?\n/));
    await log(s, { action: "site.paths_saved", siteId });
    revalidatePath(`/sites/${siteId}`);
    return { ok: true, message: "Saved. Visitors get the change within a few minutes." };
  });
}

export async function createCampaignAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  let campaignId = "";
  const result = await run<undefined>("edit", async (s) => {
    campaignId = (await createCampaign(env, s.accountId, { siteId: text(form, "siteId"), themeId: text(form, "themeId") })).id;
    await log(s, { action: "campaign.created", campaignId });
    return { ok: true };
  });
  if (result.ok) redirect(`/campaigns/${campaignId}`);
  return result;
}

export async function saveCampaignAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run("edit", async (s) => {
    const id = text(form, "campaignId");
    const patch = {
      settings: json(form, "document"),
      startsAt: dateOrNull(form, "startsAt"),
      endsAt: dateOrNull(form, "endsAt"),
      repeat: form.get("repeat") === "yearly" ? ("yearly" as const) : null,
      holiday: text(form, "holiday") || null,
    };
    // Editors save drafts; saving a published campaign changes the live site.
    const c = await updateCampaign(env, s.accountId, id, patch, new Date(), can(s.role, "publish"));
    await log(s, { action: "campaign.saved", campaignId: id, detail: c.status === "published" ? "live" : null });
    revalidatePath(`/campaigns/${id}`);
    return { ok: true, message: c.status === "published" ? "Saved and sent to the live site." : "Saved." };
  });
}

export async function publishAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run("publish", async (s) => {
    const id = text(form, "campaignId");
    const c = await publishCampaign(env, s.accountId, id);
    await log(s, { action: "campaign.published", campaignId: id });
    revalidatePath(`/campaigns/${id}`);
    return { ok: true, message: c.state === "live" ? "Published. Visitors see it within a few minutes." : "Published. It starts on its start date." };
  });
}

export async function switchOffAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run("publish", async (s) => {
    const id = text(form, "campaignId");
    await switchOffCampaign(env, s.accountId, id);
    await log(s, { action: "campaign.switched_off", campaignId: id });
    revalidatePath(`/campaigns/${id}`);
    return { ok: true, message: "Switched off. It leaves the site within a few minutes." };
  });
}

export interface PreviewLinks {
  siteUrl: string | null;
  sampleUrl: string;
  expiresAt: string;
}

export async function campaignPreviewAction(_prev: ActionResult<PreviewLinks>, form: FormData): Promise<ActionResult<PreviewLinks>> {
  return run("edit", async (s) => {
    const p = await createCampaignPreview(env, s.accountId, text(form, "campaignId"));
    const site = await getSite(env, s.accountId, p.siteId);
    return {
      ok: true,
      data: { siteUrl: sitePreviewUrl(site.domain, p.token), sampleUrl: samplePreviewUrl(p.siteId, p.token), expiresAt: p.expiresAt },
    };
  });
}

export async function copyThemeAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  let themeId = "";
  const result = await run<undefined>("edit", async (s) => {
    const theme = await copyTheme(env, s.accountId, text(form, "sourceId"), text(form, "name"));
    themeId = theme.id;
    await log(s, { action: "theme.copied", target: theme.name });
    return { ok: true };
  });
  if (result.ok) redirect(`/themes/${themeId}`);
  return result;
}

export async function saveThemeAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run("edit", async (s) => {
    const id = text(form, "themeId");
    const theme = await updateTheme(env, s.accountId, id, { name: text(form, "name"), document: json(form, "document") });
    await log(s, { action: "theme.saved", target: theme.name });
    revalidatePath(`/themes/${id}`);
    return { ok: true, message: "Theme saved. Campaigns already using it keep their own copy." };
  });
}

export async function themePreviewAction(_prev: ActionResult<PreviewLinks>, form: FormData): Promise<ActionResult<PreviewLinks>> {
  return run("edit", async (s) => {
    const siteId = text(form, "siteId") || null;
    const p = await createThemePreview(env, s.accountId, text(form, "themeId"), siteId);
    const site = siteId ? await getSite(env, s.accountId, siteId) : null;
    return {
      ok: true,
      data: {
        siteUrl: site ? sitePreviewUrl(site.domain, p.token) : null,
        sampleUrl: samplePreviewUrl(p.siteId, p.token),
        expiresAt: p.expiresAt,
      },
    };
  });
}

export interface PickStart {
  /** The site's page in preview mode with the picker on. */
  url: string;
  /** The preview token: the dashboard sends it to the page, and the page sends it back with the pick. */
  token: string;
  /** The only origins a pick is accepted from. */
  origins: string[];
}

/** Opens click-to-pick on the owner's own site. Called from the theme editor, outside any form. */
export async function startPickAction(place: unknown): Promise<ActionResult<PickStart>> {
  return run("edit", async (s) => {
    const p = await startPick(env, s.accountId, readPickPlace(place));
    return {
      ok: true,
      data: { url: `${sitePreviewUrl(p.domain, p.token)}&${PICK_PARAM}=1`, token: p.token, origins: siteOrigins(p.domain, env.LOCALHOST_SITE_ORIGIN) },
    };
  });
}

/** Saves the account's brand colours. Called from the theme builder, outside the theme form. */
export async function savePaletteAction(colors: string[]): Promise<ActionResult<string[]>> {
  return run("edit", async (s) => {
    const data = await savePalette(env, s.accountId, colors);
    await log(s, { action: "palette.saved" });
    return { ok: true, message: "Brand colours saved", data };
  });
}

/** Adds a picture or font to the account's files. Called from the Files page and the theme editor, outside any form. */
export async function uploadFileAction(form: FormData): Promise<ActionResult<Upload>> {
  return run("edit", async (s) => {
    const file = form.get("file");
    if (!(file instanceof File)) throw new AppError("invalid", "Choose a file to upload.");
    const upload = await createUpload(env, s.accountId, { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
    await log(s, { action: "file.uploaded", target: upload.name });
    revalidatePath("/files");
    return { ok: true, message: `Uploaded ${upload.name}`, data: upload };
  });
}

export async function deleteUploadAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run("edit", async (s) => {
    const name = await deleteUpload(env, s.accountId, text(form, "uploadId"));
    await log(s, { action: "file.deleted", target: name });
    revalidatePath("/files");
    return { ok: true, message: "File deleted" };
  });
}

/* Client workspaces (Dec 7) */

export async function createClientAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  let id = "";
  const result = await run<undefined>("publish", async (s) => {
    const client = await createClient(env, s.accountId, text(form, "name"));
    id = client.id;
    await log(s, { action: "client.created", target: client.name });
    return { ok: true };
  });
  if (result.ok) redirect(`/clients/${id}`);
  return result;
}

export async function renameClientAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run("publish", async (s) => {
    const id = text(form, "clientId");
    const before = await getClient(env, s.accountId, id);
    const client = await renameClient(env, s.accountId, id, text(form, "name"));
    await log(s, { action: "client.renamed", target: client.name, detail: before.name });
    revalidatePath(`/clients/${id}`);
    return { ok: true, message: "Renamed" };
  });
}

export async function deleteClientAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const result = await run<undefined>("publish", async (s) => {
    const client = await deleteClient(env, s.accountId, text(form, "clientId"));
    await log(s, { action: "client.deleted", target: client.name });
    return { ok: true };
  });
  if (result.ok) redirect("/clients");
  return result;
}

/** Puts a site under a client, or under none. Used on the site page and the client page. */
export async function setSiteClientAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run("publish", async (s) => {
    const siteId = text(form, "siteId");
    const clientId = text(form, "clientId") || null;
    await setSiteClient(env, s.accountId, siteId, clientId);
    await log(s, { action: "site.client_set", siteId, detail: clientId ? (await getClient(env, s.accountId, clientId)).name : null });
    revalidatePath(`/sites/${siteId}`);
    if (clientId) revalidatePath(`/clients/${clientId}`);
    const back = text(form, "back");
    if (back) revalidatePath(`/clients/${back}`);
    return { ok: true, message: clientId ? "Saved. The client's people can now see this site." : "Saved. This site belongs to no client." };
  });
}

export async function inviteMemberAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run("publish", async (s) => {
    const clientId = text(form, "clientId");
    const m = await inviteMember(env, getMailer(env), s.accountId, clientId, text(form, "email"), env.APP_ORIGIN);
    await log(s, { action: "client.invited", target: m.email, detail: (await getClient(env, s.accountId, clientId)).name });
    revalidatePath(`/clients/${clientId}`);
    return {
      ok: true,
      message:
        env.MAIL_MODE === "console"
          ? `Invited ${m.email}. Local development: the link is printed in the terminal running the dashboard.`
          : `Invitation sent to ${m.email}. The link in it works for 7 days.`,
    };
  });
}

export async function removeMemberAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run("publish", async (s) => {
    const clientId = text(form, "clientId");
    const email = await removeMember(env, s.accountId, clientId, text(form, "memberId"));
    await log(s, { action: "client.removed", target: email, detail: (await getClient(env, s.accountId, clientId)).name });
    revalidatePath(`/clients/${clientId}`);
    return { ok: true, message: "Removed. They can no longer see this client's sites." };
  });
}

/* Approval links (Dec 7) */

export interface ApprovalLinkMade {
  url: string;
  expiresAt: string;
  /** An older link was still working and now is not. */
  replaced: boolean;
}

export async function createApprovalLinkAction(_prev: ActionResult<ApprovalLinkMade>, form: FormData): Promise<ActionResult<ApprovalLinkMade>> {
  return run("edit", async (s) => {
    const id = text(form, "campaignId");
    const link = await createApprovalLink(env, s.accountId, id);
    await log(s, { action: "approval.link_made", campaignId: id });
    revalidatePath(`/campaigns/${id}`);
    return { ok: true, data: { url: `${env.APP_ORIGIN}/approve/${link.token}`, expiresAt: link.expiresAt, replaced: link.replaced } };
  });
}

export async function cancelApprovalLinkAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run("edit", async (s) => {
    const id = text(form, "campaignId");
    await cancelApprovalLink(env, s.accountId, id);
    await log(s, { action: "approval.link_stopped", campaignId: id });
    revalidatePath(`/campaigns/${id}`);
    return { ok: true, message: "The link no longer works." };
  });
}

/* Team (Dec 11) */

export async function inviteTeammateAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run("team", async (s) => {
    const invite = await inviteTeammate(env, getMailer(env), s, text(form, "email"), text(form, "role"), env.APP_ORIGIN);
    await log(s, { action: "team.invited", target: invite.email, detail: invite.role });
    revalidatePath("/team");
    return {
      ok: true,
      message:
        env.MAIL_MODE === "console"
          ? `Invited ${invite.email}. Local development: the link is printed in the terminal running the dashboard.`
          : `Invitation sent to ${invite.email}. The link in it works for 7 days.`,
    };
  });
}

export async function cancelTeamInviteAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run("team", async (s) => {
    const email = await cancelTeamInvite(env, s.accountId, text(form, "inviteId"));
    await log(s, { action: "team.invite_cancelled", target: email });
    revalidatePath("/team");
    return { ok: true, message: "The invitation no longer works." };
  });
}

export async function setTeammateRoleAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run("team", async (s) => {
    const role = text(form, "role");
    const email = await setTeammateRole(env, s.accountId, text(form, "userId"), role);
    await log(s, { action: "team.role_changed", target: email, detail: role });
    revalidatePath("/team");
    return { ok: true, message: `Saved. ${email} is now ${article(role)} ${roleWord(role)}.` };
  });
}

export async function removeTeammateAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const result = await run<undefined>("team", async (s) => {
    const userId = text(form, "userId");
    const email = await removeTeammate(env, s.accountId, userId);
    await log(s, { action: "team.removed", target: email });
    return { ok: true, message: `${email} is no longer on the team.` };
  });
  // Removing yourself signs you out: the next page sends you to sign in.
  if (result.ok) revalidatePath("/team");
  return result;
}

/** Each person chooses their own alert emails (Dec 11). Everyone may; it changes nothing others see, so it is not logged. */
export async function saveAlertPrefsAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run("edit", async (s) => {
    const prefs = Object.fromEntries(ALERT_KINDS.map((k) => [k, form.get(k) === "on"]));
    const saved = await setAlertPrefs(env, s.userId, prefs);
    revalidatePath("/team");
    return { ok: true, message: Object.values(saved).some(Boolean) ? "Saved. You get the emails you ticked." : "Saved. You get no alert emails." };
  });
}
