import { AppError } from "./errors";
import { createCampaignPreview, createThemePreview } from "./previews";
import { getSite } from "./sites";
import type { Bindings } from "./types";

/**
 * Click-to-pick (spec: Preview flow). Picking happens on a private preview
 * link of the owner's own site, so it needs a site the account owns: the
 * campaign's site, or one chosen on the theme page.
 */

export type PickPlace = { campaignId: string } | { themeId: string; siteId: string };

export interface PickSession {
  token: string;
  domain: string;
}

/** Reads a place sent by the browser; anything else is refused. */
export function readPickPlace(x: unknown): PickPlace {
  const o = (x ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => typeof v === "string" && v.length > 0 && v.length <= 64;
  if (str(o.campaignId)) return { campaignId: o.campaignId as string };
  if (str(o.themeId) && str(o.siteId)) return { themeId: o.themeId as string, siteId: o.siteId as string };
  throw new AppError("invalid", "Choose a site to pick on.");
}

export async function startPick(env: Bindings, accountId: string, place: PickPlace, now = new Date()): Promise<PickSession> {
  const preview =
    "campaignId" in place
      ? await createCampaignPreview(env, accountId, place.campaignId, now)
      : await createThemePreview(env, accountId, place.themeId, place.siteId, now);
  const site = await getSite(env, accountId, preview.siteId);
  return { token: preview.token, domain: site.domain };
}

/**
 * Where the site's pages can be: its domain with and without www, always
 * https. The dashboard accepts picks only from these.
 */
export function siteOrigins(domain: string, localhostOrigin = "http://localhost"): string[] {
  if (domain === "localhost") return [localhostOrigin];
  const bare = domain.replace(/^www\./, "");
  return [`https://${bare}`, `https://www.${bare}`];
}
