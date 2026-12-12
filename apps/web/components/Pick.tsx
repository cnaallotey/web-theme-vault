"use client";

import { PICK_MESSAGE } from "@theme/shared";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { startPickAction } from "../app/(app)/actions";
import { readPickReply } from "./pick-messages";
import { inputClass } from "./ui";

/**
 * Click-to-pick: opens the owner's site in a new tab in preview mode with the
 * picker on, and fills a field with the ID or class they click there.
 *
 * The tab says it is ready; this page answers with the preview token, and
 * accepts a pick only from that tab, from the site's own origins, carrying the
 * same token, and only in the form a theme accepts.
 */

export type PickTarget = { campaignId: string; domain: string } | { themeId: string; sites: { id: string; domain: string }[] };

interface PickState {
  target: PickTarget;
  siteId: string;
  setSiteId: (id: string) => void;
}

const PickContext = createContext<PickState | null>(null);

export function PickProvider({ target, children }: { target?: PickTarget; children: ReactNode }) {
  const [siteId, setSiteId] = useState(target && "sites" in target ? (target.sites[0]?.id ?? "") : "");
  if (!target) return <>{children}</>;
  return <PickContext.Provider value={{ target, siteId, setSiteId }}>{children}</PickContext.Provider>;
}

type Status = { kind: "idle" | "waiting" | "connected" | "done" | "error"; text?: string };

const buttonClass =
  "rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40";

/** A button that fills `onPick` with an element picked on the site. Shows nothing outside a PickProvider. */
export function PickButton({ onPick }: { onPick: (selector: string) => void }) {
  const ctx = useContext(PickContext);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const stopRef = useRef<() => void>(() => {});
  useEffect(() => () => stopRef.current(), []);
  if (!ctx) return null;

  const { target, siteId, setSiteId } = ctx;
  const sites = "sites" in target ? target.sites : null;
  if (sites && !sites.length) return <p className="a-hint">Add a site to pick elements on it.</p>;
  const domain = "sites" in target ? target.sites.find((s) => s.id === siteId)?.domain : target.domain;
  const busy = status.kind === "waiting" || status.kind === "connected";

  const start = async () => {
    stopRef.current();
    // Opened now, while the click still counts, so pop-up blockers allow it. Not noopener: the tab answers through window.opener.
    const win = window.open("", "themejs-pick");
    if (!win) return setStatus({ kind: "error", text: "Your browser blocked the new tab. Allow pop-ups for this dashboard, then try again." });
    try {
      win.document.title = "Opening your site…";
      win.document.body.textContent = "Opening your site…";
    } catch {
      // The tab already shows another site: it is about to be replaced.
    }
    setStatus({ kind: "waiting", text: "Opening your site in a new tab…" });
    const r = await startPickAction("campaignId" in target ? { campaignId: target.campaignId } : { themeId: target.themeId, siteId });
    if (!r.ok || !r.data) {
      win.close();
      return setStatus({ kind: "error", text: r.message ?? "Your site could not be opened for picking." });
    }
    const { url, token, origins } = r.data;
    win.location.href = url;

    const onMessage = (e: MessageEvent) => {
      const reply = readPickReply(e, win, origins, token);
      if (reply?.kind === "ready") {
        // Every page the owner opens in that tab says it is ready; each gets the token.
        win.postMessage({ type: PICK_MESSAGE.hello, token }, reply.origin);
        setStatus({ kind: "connected", text: `Click the element on ${domain ?? "your site"}, then choose Use this.` });
      } else if (reply?.kind === "picked") {
        stop();
        onPick(reply.selector);
        setStatus({ kind: "done", text: `Picked ${reply.selector}. Save to keep it.` });
      }
    };
    const closed = window.setInterval(() => {
      if (!win.closed) return;
      stop();
      setStatus((s) => (s.kind === "done" ? s : { kind: "idle", text: "The tab was closed before anything was picked." }));
    }, 1000);
    const slow = window.setTimeout(() => {
      setStatus((s) =>
        s.kind === "waiting" ? { kind: "waiting", text: "Still waiting. Check that the script tag is on that page and the page has finished loading." } : s,
      );
    }, 15_000);
    function stop() {
      window.removeEventListener("message", onMessage);
      window.clearInterval(closed);
      window.clearTimeout(slow);
      stopRef.current = () => {};
    }
    window.addEventListener("message", onMessage);
    stopRef.current = stop;
  };

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        {sites && sites.length > 1 && (
          <select aria-label="Site to pick on" className={`${inputClass} w-auto`} value={siteId} disabled={busy} onChange={(e) => setSiteId(e.target.value)}>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.domain}
              </option>
            ))}
          </select>
        )}
        {busy ? (
          <button
            type="button"
            className={buttonClass}
            onClick={() => {
              stopRef.current();
              setStatus({ kind: "idle" });
            }}
          >
            Stop waiting
          </button>
        ) : (
          <button type="button" className={buttonClass} onClick={() => void start()}>
            Pick on {domain ?? "your site"}
          </button>
        )}
      </div>
      <p className={status.kind === "error" ? "text-xs text-red-700" : "text-xs text-slate-500"} role="status">
        {status.text ?? "Opens the site in a new tab with the last saved version of this design. Click the element there."}
      </p>
    </div>
  );
}
