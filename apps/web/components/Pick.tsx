"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { startPickAction } from "../app/(app)/actions";
import { openSiteTab } from "./site-tab";
import { inputClass } from "./ui";

/**
 * Click-to-pick: opens the owner's site in a new tab in preview mode with the
 * picker on, and fills a field with the ID or class they click there. The tab
 * and this page talk as site-tab.ts describes.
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

/** The site picks and scans open on, shared by every pick button and the suggestion panel (Dec 12). */
export interface PickSite {
  /** What the server is told: the campaign, or the theme and the chosen site. */
  place: { campaignId: string } | { themeId: string; siteId: string };
  domain: string | undefined;
  /** The account's sites, when there is a choice to make; null for a campaign. */
  sites: { id: string; domain: string }[] | null;
  siteId: string;
  setSiteId: (id: string) => void;
}

export function usePickSite(): PickSite | null {
  const ctx = useContext(PickContext);
  if (!ctx) return null;
  const { target, siteId, setSiteId } = ctx;
  if ("campaignId" in target) return { place: { campaignId: target.campaignId }, domain: target.domain, sites: null, siteId, setSiteId };
  return { place: { themeId: target.themeId, siteId }, domain: target.sites.find((s) => s.id === siteId)?.domain, sites: target.sites, siteId, setSiteId };
}

/** Chooses the site, when the account has more than one. */
export function SiteSelect({ site, disabled, label }: { site: PickSite; disabled?: boolean; label: string }) {
  if (!site.sites || site.sites.length < 2) return null;
  return (
    <select aria-label={label} className={`${inputClass} w-auto`} value={site.siteId} disabled={disabled} onChange={(e) => site.setSiteId(e.target.value)}>
      {site.sites.map((s) => (
        <option key={s.id} value={s.id}>
          {s.domain}
        </option>
      ))}
    </select>
  );
}

type Status = { kind: "idle" | "waiting" | "connected" | "done" | "error"; text?: string };

export const tabButtonClass =
  "rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40";

/** A button that fills `onPick` with an element picked on the site. Shows nothing outside a PickProvider. */
export function PickButton({ onPick }: { onPick: (selector: string) => void }) {
  const site = usePickSite();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const stopRef = useRef<() => void>(() => {});
  useEffect(() => () => stopRef.current(), []);
  if (!site) return null;
  if (site.sites && !site.sites.length) return <p className="a-hint">Add a site to pick elements on it.</p>;
  const { domain, place } = site;
  const busy = status.kind === "waiting" || status.kind === "connected";

  const start = () => {
    stopRef.current();
    stopRef.current = openSiteTab(
      () => startPickAction(place),
      {
        onWaiting: (text) => setStatus({ kind: "waiting", text }),
        onConnected: () => setStatus({ kind: "connected", text: `Click the element on ${domain ?? "your site"}, then choose Use this.` }),
        onSlow: () =>
          setStatus((s) => (s.kind === "waiting" ? { kind: "waiting", text: "Still waiting. Check that the script tag is on that page and the page has finished loading." } : s)),
        onReply: (reply) => {
          if (reply.kind !== "picked") return false;
          onPick(reply.selector);
          setStatus({ kind: "done", text: `Picked ${reply.selector}. Save to keep it.` });
          return true;
        },
        onError: (text) => setStatus({ kind: "error", text }),
        onClosed: () => setStatus((s) => (s.kind === "done" ? s : { kind: "idle", text: "The tab was closed before anything was picked." })),
      },
      "Your site could not be opened for picking.",
    );
  };

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <SiteSelect site={site} disabled={busy} label="Site to pick on" />
        {busy ? (
          <button
            type="button"
            className={tabButtonClass}
            onClick={() => {
              stopRef.current();
              setStatus({ kind: "idle" });
            }}
          >
            Stop waiting
          </button>
        ) : (
          <button type="button" className={tabButtonClass} onClick={start}>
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
