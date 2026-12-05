import { activeCampaign, hasPendingCampaign, isValidSiteId } from "@theme/shared";
import { fetchConfig } from "./fetch-config";
import { isExcludedPath } from "./paths";
import { renderCampaign } from "./render";
import { isDismissed, setDismissed } from "./storage";

const FLAG = "__themePlatformLoaded";
const TIMEOUT_MS = 8000;
const TICK_MS = 1000;

/**
 * Finds the site ID on the script tag:
 * <script async src=".../theme.js" data-site="SITE_ID"></script>
 */
export function readSiteId(script: Element | null): string | null {
  const id = script?.getAttribute("data-site");
  return isValidSiteId(id) ? id : null;
}

export interface StartOptions {
  win?: Window;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface Controller {
  stop(): void;
}

/**
 * Loads the config and keeps the page in step with it. Spec rules:
 * on any error or missing config it does nothing, and it never throws into
 * the host page. A once-a-second check starts and ends campaigns on time,
 * and follows single-page-app navigation onto and off checkout pages.
 */
export async function start(script: Element | null, opts: StartOptions = {}): Promise<Controller | null> {
  try {
    const w = opts.win ?? window;
    const siteId = readSiteId(script);
    const src = script?.getAttribute("src");
    if (!siteId || !src) return null;
    const flags = w as unknown as Record<string, unknown>;
    if (flags[FLAG]) return null; // Tag included twice.
    flags[FLAG] = true;

    if (isExcludedPath(w.location.pathname)) return null; // No request at all on checkout.

    const base = new URL(src, w.location.href).origin;
    const loaded = await fetchConfig(
      `${base}/v1/config/${siteId}`,
      siteId,
      opts.fetchImpl ?? w.fetch.bind(w),
      opts.timeoutMs ?? TIMEOUT_MS,
    );
    if (!loaded) return null;
    const { config, clockOffset } = loaded;
    const now = () => Date.now() + clockOffset;

    let current: { id: string; teardown: () => void } | null = null;
    let timer: number | undefined;

    const clear = () => {
      const c = current;
      current = null;
      c?.teardown();
    };
    const stop = () => {
      if (timer) w.clearInterval(timer);
      timer = undefined;
      clear();
    };

    const sync = () => {
      try {
        const t = now();
        if (!hasPendingCampaign(config.campaigns, t)) return stop();
        if (!w.document.body) return; // Try again on the next tick.
        const excluded = isExcludedPath(w.location.pathname, config.excludePaths);
        const campaign = excluded ? null : activeCampaign(config.campaigns, t);
        if (campaign?.id === current?.id) return;
        clear();
        if (!campaign) return;
        current = {
          id: campaign.id,
          teardown: renderCampaign(campaign, {
            win: w,
            assetBase: base,
            now,
            dismissed: isDismissed(w, campaign.id),
            onDismiss: () => setDismissed(w, campaign.id),
          }),
        };
      } catch {
        stop(); // Something unexpected: remove everything and stay quiet.
      }
    };

    sync();
    if (hasPendingCampaign(config.campaigns, now())) timer = w.setInterval(sync, TICK_MS);
    return { stop };
  } catch {
    return null;
  }
}
