"use server";

import { env } from "cloudflare:workers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "../../lib/next/action-result";
import { samplePreviewUrl, sitePreviewUrl } from "../../lib/next/preview-urls";
import { assertSameOrigin, requireAccount } from "../../lib/next/session";
import {
  AppError,
  copyTheme,
  createCampaign,
  createCampaignPreview,
  createSite,
  createThemePreview,
  getSite,
  publishCampaign,
  savePalette,
  switchOffCampaign,
  updateCampaign,
  updateExcludePaths,
  updateTheme,
  type Session,
} from "../../lib/server";

/**
 * Every dashboard action: same-origin check, signed-in account, then the
 * account-scoped data layer. Expected failures come back as messages.
 */
async function run<T>(fn: (s: Session) => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    await assertSameOrigin();
    return await fn(await requireAccount());
  } catch (err) {
    if (err instanceof AppError) return { ok: false, message: err.message, details: err.details };
    throw err; // redirects and unexpected errors
  }
}

const text = (form: FormData, key: string) => {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
};

function json(form: FormData, key: string): unknown {
  try {
    return JSON.parse(text(form, key));
  } catch {
    throw new AppError("invalid", "The form data could not be read. Reload the page and try again.");
  }
}

const dateOrNull = (form: FormData, key: string) => text(form, key) || null;

export async function createSiteAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  let siteId = "";
  const result = await run<undefined>(async (s) => {
    siteId = (await createSite(env, s.accountId, text(form, "domain"))).id;
    return { ok: true };
  });
  if (result.ok) redirect(`/sites/${siteId}`);
  return result;
}

export async function saveExcludePathsAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run(async (s) => {
    const siteId = text(form, "siteId");
    await updateExcludePaths(env, s.accountId, siteId, text(form, "paths").split(/\r?\n/));
    revalidatePath(`/sites/${siteId}`);
    return { ok: true, message: "Saved. Visitors get the change within a few minutes." };
  });
}

export async function createCampaignAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  let campaignId = "";
  const result = await run<undefined>(async (s) => {
    campaignId = (await createCampaign(env, s.accountId, { siteId: text(form, "siteId"), themeId: text(form, "themeId") })).id;
    return { ok: true };
  });
  if (result.ok) redirect(`/campaigns/${campaignId}`);
  return result;
}

export async function saveCampaignAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run(async (s) => {
    const id = text(form, "campaignId");
    const c = await updateCampaign(env, s.accountId, id, {
      settings: json(form, "document"),
      startsAt: dateOrNull(form, "startsAt"),
      endsAt: dateOrNull(form, "endsAt"),
    });
    revalidatePath(`/campaigns/${id}`);
    return { ok: true, message: c.status === "published" ? "Saved and sent to the live site." : "Saved." };
  });
}

export async function publishAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run(async (s) => {
    const id = text(form, "campaignId");
    const c = await publishCampaign(env, s.accountId, id);
    revalidatePath(`/campaigns/${id}`);
    return { ok: true, message: c.state === "live" ? "Published. Visitors see it within a few minutes." : "Published. It starts on its start date." };
  });
}

export async function switchOffAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run(async (s) => {
    const id = text(form, "campaignId");
    await switchOffCampaign(env, s.accountId, id);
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
  return run(async (s) => {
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
  const result = await run<undefined>(async (s) => {
    themeId = (await copyTheme(env, s.accountId, text(form, "sourceId"), text(form, "name"))).id;
    return { ok: true };
  });
  if (result.ok) redirect(`/themes/${themeId}`);
  return result;
}

export async function saveThemeAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run(async (s) => {
    const id = text(form, "themeId");
    await updateTheme(env, s.accountId, id, { name: text(form, "name"), document: json(form, "document") });
    revalidatePath(`/themes/${id}`);
    return { ok: true, message: "Theme saved. Campaigns already using it keep their own copy." };
  });
}

export async function themePreviewAction(_prev: ActionResult<PreviewLinks>, form: FormData): Promise<ActionResult<PreviewLinks>> {
  return run(async (s) => {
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

/** Saves the account's brand colours. Called from the theme builder, outside the theme form. */
export async function savePaletteAction(colors: string[]): Promise<ActionResult<string[]>> {
  return run(async (s) => ({ ok: true, message: "Brand colours saved", data: await savePalette(env, s.accountId, colors) }));
}
