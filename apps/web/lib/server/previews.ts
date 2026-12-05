import {
  CONFIG_VERSION,
  previewConfigKey,
  SAMPLE_SITE_ID,
  validateSiteConfig,
  type SiteConfig,
  type ThemeDocument,
} from "@theme/shared";
import { getCampaign } from "./campaigns";
import { AppError } from "./errors";
import { randomId } from "./ids";
import { getSite } from "./sites";
import { getTheme } from "./themes";
import type { Bindings } from "./types";

/**
 * Private preview links (spec: Preview flow). A draft config is written to KV
 * under a random token and expires on its own. Only a page opened with
 * ?theme_preview=TOKEN shows it; visitors never see it.
 */

export const PREVIEW_TTL_SECONDS = 24 * 60 * 60;

export interface Preview {
  token: string;
  siteId: string;
  expiresAt: string;
}

async function writePreview(
  env: Bindings,
  siteId: string,
  excludePaths: string[],
  theme: ThemeDocument,
  now: Date,
): Promise<Preview> {
  const token = randomId(32);
  const expiresAt = new Date(now.getTime() + PREVIEW_TTL_SECONDS * 1000);
  const candidate: SiteConfig = {
    v: CONFIG_VERSION,
    siteId,
    ...(excludePaths.length ? { excludePaths } : {}),
    campaigns: [
      {
        // Its own ID, so closing the preview banner never hides the real campaign.
        id: `preview-${token.slice(0, 12)}`,
        // Live for the whole life of the link, whatever the campaign's dates.
        startsAt: new Date(now.getTime() - 60 * 60 * 1000).toISOString(),
        endsAt: expiresAt.toISOString(),
        theme,
      },
    ],
  };
  const checked = validateSiteConfig(candidate);
  if (!checked.ok) throw new AppError("invalid", "This theme cannot be previewed yet", checked.errors);
  await env.CONFIG_KV.put(previewConfigKey(token), JSON.stringify(checked.value), { expirationTtl: PREVIEW_TTL_SECONDS });
  return { token, siteId, expiresAt: expiresAt.toISOString() };
}

/** Preview of a campaign's saved settings on its own site. */
export async function createCampaignPreview(env: Bindings, accountId: string, campaignId: string, now = new Date()): Promise<Preview> {
  const campaign = await getCampaign(env, accountId, campaignId, now);
  const site = await getSite(env, accountId, campaign.siteId);
  return writePreview(env, site.id, site.excludePaths, campaign.settings, now);
}

/** Preview of a saved theme, on one of the account's sites or on the sample page. */
export async function createThemePreview(
  env: Bindings,
  accountId: string,
  themeId: string,
  siteId: string | null,
  now = new Date(),
): Promise<Preview> {
  const theme = await getTheme(env, accountId, themeId);
  if (!siteId) return writePreview(env, SAMPLE_SITE_ID, [], theme.document, now);
  const site = await getSite(env, accountId, siteId);
  return writePreview(env, site.id, site.excludePaths, theme.document, now);
}
