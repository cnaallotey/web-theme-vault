import { activeCampaign, hasPendingCampaign, isPreviewToken, isValidSiteId, SCAN_VALUE, type SiteConfig } from "@theme/shared";
import { fetchConfig, type LoadedConfig } from "./fetch-config";
import { isExcludedPath } from "./paths";
import { eventSender, sendPing } from "./ping";
import { renderCampaign } from "./render";
import { withPart } from "./lazy";
import { loadPicker } from "./picker-loader";
import { claimPing, clearPreviewToken, isDismissed, isPopupSeen, readPickFlag, readPreviewToken, setDismissed, setPopupSeen } from "./storage";

const FLAG = "__themePlatformLoaded";
const TIMEOUT_MS = 8000;
const TICK_MS = 1000;
/** Long-open pages re-check the config so the off switch and edits reach them. */
export const REFRESH_MS = 5 * 60 * 1000;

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
 * the host page. A once-a-second check starts and ends campaigns on time and
 * follows single-page-app navigation onto and off checkout pages; every five
 * minutes, while the tab is visible, the config is fetched again.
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
    const fetchImpl = opts.fetchImpl ?? w.fetch.bind(w);
    const timeout = opts.timeoutMs ?? TIMEOUT_MS;
    const liveUrl = `${base}/v1/config/${siteId}`;

    let previewToken = readPreviewToken(w, isPreviewToken);
    let loaded: LoadedConfig | null = null;
    if (previewToken) {
      loaded = await fetchConfig(`${base}/v1/preview/${previewToken}`, siteId, fetchImpl, timeout);
      if (!loaded) {
        // Expired or wrong site: leave preview mode and show the live site.
        clearPreviewToken(w);
        previewToken = null;
      }
    }
    const url = previewToken ? `${base}/v1/preview/${previewToken}` : liveUrl;
    // Click-to-pick: only on a working preview link, so a made-up link shows nothing.
    const token = previewToken;
    const mode = token && readPickFlag(w);
    const scan = mode === SCAN_VALUE;
    const stopPicker = mode ? withPart(loadPicker(w, base, scan), (p) => p.start({ win: w, token })) : undefined;
    // A scan reads the site as it is, so the theme is not drawn (Dec 12).
    if (scan) return { stop: () => stopPicker?.() };
    loaded ??= await fetchConfig(url, siteId, fetchImpl, timeout);
    if (!loaded) return null;

    // Install detection: real pages only (not previews, not skipped paths), once a day per browser.
    if (!previewToken && !isExcludedPath(w.location.pathname, loaded.config.excludePaths) && claimPing(w, siteId, Date.now())) {
      sendPing(base, siteId, fetchImpl);
    }

    let config: SiteConfig = loaded.config;
    let clockOffset = loaded.clockOffset;
    const now = () => Date.now() + clockOffset;

    let current: { key: string; teardown: () => void } | null = null;
    let ticker: number | undefined;
    let refresher: number | undefined;

    const clear = () => {
      const c = current;
      current = null;
      c?.teardown();
    };
    const stop = () => {
      stopPicker?.();
      if (ticker) w.clearInterval(ticker);
      if (refresher) w.clearInterval(refresher);
      ticker = refresher = undefined;
      clear();
    };

    const sync = () => {
      try {
        const t = now();
        if (!hasPendingCampaign(config.campaigns, t)) return stop();
        if (!w.document.body) return; // Try again on the next tick.
        const excluded = isExcludedPath(w.location.pathname, config.excludePaths);
        const campaign = excluded ? null : activeCampaign(config.campaigns, t);
        // Keyed on the whole campaign, so an edit to a live campaign re-renders it.
        const key = campaign ? JSON.stringify(campaign) : "";
        if (key === (current?.key ?? "")) return;
        clear();
        if (!campaign) return;
        current = {
          key,
          teardown: renderCampaign(campaign, {
            win: w,
            assetBase: base,
            now,
            preview: previewToken !== null,
            dismissed: isDismissed(w, campaign.id),
            onDismiss: () => setDismissed(w, campaign.id),
            popupSeen: isPopupSeen(w, campaign.id, campaign.theme.popup?.frequency),
            onPopupShown: () => {
              if (!previewToken) setPopupSeen(w, campaign.id, campaign.theme.popup?.frequency);
            },
            onEvent: previewToken ? undefined : eventSender(base, siteId, campaign.id, fetchImpl),
          }),
        };
      } catch {
        stop(); // Something unexpected: remove everything and stay quiet.
      }
    };

    const refresh = async () => {
      try {
        if (w.document.visibilityState === "hidden") return;
        const next = await fetchConfig(url, siteId, fetchImpl, timeout);
        if (!next) return; // Platform unreachable: keep what is showing.
        config = next.config;
        clockOffset = next.clockOffset;
        sync();
      } catch {
        // Keep what is showing.
      }
    };

    sync();
    if (hasPendingCampaign(config.campaigns, now())) {
      ticker = w.setInterval(sync, TICK_MS);
      refresher = w.setInterval(refresh, REFRESH_MS);
    }
    return { stop };
  } catch {
    return null;
  }
}
