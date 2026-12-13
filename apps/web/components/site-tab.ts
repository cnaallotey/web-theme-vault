import { PICK_MESSAGE } from "@theme/shared";
import type { ActionResult } from "../lib/next/action-result";
import { readPickReply, type PickReply } from "./pick-messages";

/**
 * The tab on the owner's own site that click-to-pick and the scan for
 * suggestions (Dec 12) open. The tab says it is ready; this page answers with
 * the preview token, and accepts replies only from that tab, from the site's
 * own origins, carrying the same token (see readPickReply).
 */

export interface TabStart {
  /** The site's page in preview mode, with the picker or the scan bar on. */
  url: string;
  token: string;
  /** The only origins replies are accepted from. */
  origins: string[];
}

export type TabReply = Exclude<PickReply, null | { kind: "ready" }>;

export interface SiteTabEvents {
  onWaiting(text: string): void;
  /** The tab's page answered; it can be told again for every page the owner opens there. */
  onConnected(): void;
  /** Nothing has answered after 15 seconds. */
  onSlow(): void;
  /** A pick or a scan from the tab. Returns true when it ends the session. */
  onReply(reply: TabReply): boolean;
  onError(text: string): void;
  /** The owner closed the tab before the session ended. */
  onClosed(): void;
}

/**
 * Opens the tab now, while the click still counts, so pop-up blockers allow
 * it; then starts the session on the server and listens to that tab only.
 * Returns a function that stops listening.
 */
export function openSiteTab(start: () => Promise<ActionResult<TabStart>>, ev: SiteTabEvents, cannotOpen: string): () => void {
  let stopped = false;
  let cleanup = () => {};
  const stop = () => {
    stopped = true;
    cleanup();
  };
  // Not noopener: the tab answers through window.opener.
  const win = window.open("", "themejs-pick");
  if (!win) {
    ev.onError("Your browser blocked the new tab. Allow pop-ups for this dashboard, then try again.");
    return stop;
  }
  try {
    win.document.title = "Opening your site…";
    win.document.body.textContent = "Opening your site…";
  } catch {
    // The tab already shows another site: it is about to be replaced.
  }
  ev.onWaiting("Opening your site in a new tab…");

  const begin = (r: ActionResult<TabStart>) => {
    if (stopped) return;
    if (!r.ok || !r.data) {
      win.close();
      ev.onError(r.message ?? cannotOpen);
      return;
    }
    const { url, token, origins } = r.data;
    win.location.href = url;
    const onMessage = (e: MessageEvent) => {
      const reply = readPickReply(e, win, origins, token);
      if (!reply) return;
      if (reply.kind === "ready") {
        win.postMessage({ type: PICK_MESSAGE.hello, token }, reply.origin);
        ev.onConnected();
      } else if (ev.onReply(reply)) stop();
    };
    const closed = window.setInterval(() => {
      if (!win.closed) return;
      stop();
      ev.onClosed();
    }, 1000);
    const slow = window.setTimeout(() => ev.onSlow(), 15_000);
    window.addEventListener("message", onMessage);
    cleanup = () => {
      window.removeEventListener("message", onMessage);
      window.clearInterval(closed);
      window.clearTimeout(slow);
    };
  };
  start().then(begin, () => {
    if (stopped) return;
    win.close();
    ev.onError(cannotOpen);
  });
  return stop;
}
