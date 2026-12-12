import { CONFIG_VERSION, siteConfigKey, validateSiteConfig, type ThemeDocument } from "@theme/shared";
import type { Bindings } from "./types";

/**
 * Try-outs: the landing page wears a built-in theme, through the real embed
 * script and the Delivery Worker, so visitors see exactly what a site would.
 *
 * Each built-in theme gets a published config under the site ID
 * `tryout-<theme>`. Real site IDs are 16 letters and digits with no "-", so
 * these can never meet one. The config is written only when it is missing or
 * differs from the built-in theme, so visitors cause a KV write at most once
 * per theme change. Only built-in themes can be tried: nothing an account
 * made is ever published this way.
 */

export const TRYOUT_PREFIX = "tryout-";
const SLUG = /^[a-z0-9-]{1,40}$/;

export interface TryoutTheme {
  slug: string;
  name: string;
  accent?: string;
  /** Artwork key of the banner icon, if any. */
  icon?: string;
}

interface Row {
  id: string;
  name: string;
  default_settings: string;
}

const slugOf = (id: string) => id.slice("builtin-".length);

/** The built-in themes, for the landing page's picker. */
export async function listTryoutThemes(env: Bindings): Promise<TryoutTheme[]> {
  const { results } = await env.DB.prepare("SELECT id, name, default_settings FROM themes WHERE visibility = 'builtin' AND account_id IS NULL ORDER BY name").all<Row>();
  return results.map((r) => {
    const doc = JSON.parse(r.default_settings) as ThemeDocument;
    return { slug: slugOf(r.id), name: r.name, ...(doc.accent ? { accent: doc.accent } : {}), ...(doc.banner?.icon ? { icon: doc.banner.icon } : {}) };
  });
}

/** The config a try-out publishes: the theme, live from 2026 to 2100. */
export function tryoutConfig(slug: string, theme: ThemeDocument) {
  return {
    v: CONFIG_VERSION,
    siteId: TRYOUT_PREFIX + slug,
    // A campaign ID of its own per theme, so closing one theme's banner never hides another's.
    campaigns: [{ id: TRYOUT_PREFIX + slug, startsAt: "2026-01-01T00:00:00Z", endsAt: "2100-01-01T00:00:00Z", theme }],
  };
}

/**
 * Makes sure the try-out for a built-in theme is published, and returns its
 * site ID, or null if there is no such built-in theme. A KV failure is not
 * fatal: the page then simply shows without the theme.
 */
export async function ensureTryout(env: Bindings, slug: unknown): Promise<string | null> {
  if (typeof slug !== "string" || !SLUG.test(slug)) return null;
  const row = await env.DB.prepare("SELECT id, name, default_settings FROM themes WHERE id = ? AND visibility = 'builtin' AND account_id IS NULL")
    .bind(`builtin-${slug}`)
    .first<Row>();
  if (!row) return null;
  const checked = validateSiteConfig(tryoutConfig(slug, JSON.parse(row.default_settings) as ThemeDocument));
  if (!checked.ok) return null;
  const key = siteConfigKey(checked.value.siteId);
  const json = JSON.stringify(checked.value);
  try {
    if ((await env.CONFIG_KV.get(key, "text")) !== json) await env.CONFIG_KV.put(key, json);
  } catch {
    // Shown without the theme this time; the next visit tries again.
  }
  return checked.value.siteId;
}
