"use server";

import { env } from "cloudflare:workers";
import { PICK_PARAM, SCAN_VALUE, type Suggestion } from "@theme/shared";
import type { ActionResult } from "../../lib/next/action-result";
import { sitePreviewUrl } from "../../lib/next/preview-urls";
import { agreeToSuggestions, assertSuggestAllowed, readPickPlace, siteOrigins, startPick, suggestTheme, type SuggestUsage } from "../../lib/server";
import { claudeSuggester } from "../../lib/server/suggest-claude";
import { log, run } from "./action-kit";
import type { PickStart } from "./actions";

/**
 * Theme suggestions from a page scan (Dec 12). Called from the theme editor,
 * outside any form, by anyone who may edit themes. Paid plans only, after the
 * account's one-time agreement (Dec 13).
 */

/** Records the one-time agreement that scans send the page outline to Anthropic (Dec 13). */
export async function agreeToSuggestionsAction(): Promise<ActionResult> {
  return run("edit", async (s) => {
    await agreeToSuggestions(env, s.accountId, s.userId);
    await log(s, { action: "suggestions.agreed" });
    return { ok: true };
  });
}

/** Opens a page of the owner's own site in a new tab, with the scan bar. */
export async function startScanAction(place: unknown): Promise<ActionResult<PickStart>> {
  return run("edit", async (s) => {
    await assertSuggestAllowed(env, s.accountId);
    const p = await startPick(env, s.accountId, readPickPlace(place));
    return {
      ok: true,
      data: { url: `${sitePreviewUrl(p.domain, p.token)}&${PICK_PARAM}=${SCAN_VALUE}`, token: p.token, origins: siteOrigins(p.domain, env.LOCALHOST_SITE_ORIGIN) },
    };
  });
}

export type SuggestReply = { suggestion: Suggestion } & SuggestUsage;

/** Makes a suggestion from the scanned outline. The editor shows it; nothing is saved here. */
export async function suggestThemeAction(place: unknown, outline: unknown): Promise<ActionResult<SuggestReply>> {
  return run("edit", async (s) => {
    const p = readPickPlace(place);
    const r = await suggestTheme(env, { accountId: s.accountId, userId: s.userId }, p, outline, { claude: claudeSuggester });
    await log(s, "campaignId" in p ? { action: "theme.suggested", campaignId: p.campaignId, detail: r.domain } : { action: "theme.suggested", target: r.occasion, detail: r.domain });
    return { ok: true, data: { suggestion: r.suggestion, used: r.used, limit: r.limit } };
  });
}
