"use client";

import { applySuggestion, HOLIDAYS, type Suggestion, type ThemeDocument } from "@theme/shared";
import { useEffect, useRef, useState } from "react";
import { agreeToSuggestionsAction, startScanAction, suggestThemeAction } from "../app/(app)/suggest-actions";
import type { SuggestInfo } from "../lib/server/suggest";
import { SiteSelect, tabButtonClass, usePickSite } from "./Pick";
import { openSiteTab } from "./site-tab";

/**
 * Suggest from my site (Dec 12): scans a page of the owner's site in a new tab,
 * asks for a suggestion, and shows what it would change. Nothing changes in
 * the theme until the owner applies it, and applying is one undo step.
 * Paid plans only, after the account's one-time agreement (Dec 13).
 */

const WHAT_IS_SENT =
  "A scan sends the page's layout, colours, fonts and element names, how its buttons, links, product cards and form fields look, and a few words from its headings, buttons and menu, cut short, to Anthropic, which makes the suggestion with Claude. Never prices, product lists, form fields or anything typed in. themejs keeps only a count of suggestions, not the scan.";

type Step =
  | { kind: "idle"; text?: string }
  | { kind: "waiting" | "connected"; text: string }
  | { kind: "thinking" }
  | { kind: "ready"; suggestion: Suggestion }
  | { kind: "error"; text: string };

const reasons = (s: Suggestion) => [s.banner.why, ...s.elements.map((e) => e.why), ...s.ornaments.map((o) => o.why)].filter(Boolean);

export function SuggestPanel({ info, doc, onApply }: { info: SuggestInfo; doc: ThemeDocument; onApply: (next: ThemeDocument) => void }) {
  const site = usePickSite();
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [used, setUsed] = useState(info.used);
  const [agreed, setAgreed] = useState(info.agreed);
  const [agreeing, setAgreeing] = useState(false);
  const stopRef = useRef<() => void>(() => {});
  const resultRef = useRef<HTMLHeadingElement>(null);
  const scanRef = useRef<HTMLButtonElement>(null);
  useEffect(() => () => stopRef.current(), []);
  // The suggestion appears below the button: focus moves to it so it is read out.
  useEffect(() => {
    if (step.kind === "ready") resultRef.current?.focus();
  }, [step.kind]);
  if (!info.available || !site) return null;
  if (site.sites && !site.sites.length) return null;
  if (!info.included) {
    return (
      <section className="a-suggest" aria-labelledby="suggest-title">
        <h3 id="suggest-title" className="a-suggest-title">
          Suggest from my site
        </h3>
        <p className="a-hint">
          Scan a page of your site to get colours, fonts, site element styles and ornaments that fit it. Theme suggestions come with the Shop and Agency plans.{" "}
          <a href="/billing">Choose a plan</a>
        </p>
      </section>
    );
  }
  if (!agreed) {
    const agree = async () => {
      setAgreeing(true);
      const r = await agreeToSuggestionsAction().catch(() => null);
      setAgreeing(false);
      if (r?.ok) setAgreed(true);
      else setStep({ kind: "error", text: r?.message ?? "That did not work. Try again." });
    };
    return (
      <section className="a-suggest" aria-labelledby="suggest-title">
        <h3 id="suggest-title" className="a-suggest-title">
          Suggest from my site
        </h3>
        <p className="a-hint">Scan a page of your site to get colours, fonts, site element styles and ornaments that fit it. Before the first scan:</p>
        <p className="a-hint">{WHAT_IS_SENT}</p>
        <button type="button" className={tabButtonClass} onClick={agree} disabled={agreeing}>
          Agree for this account
        </button>
        <p className="text-xs text-slate-500">
          Asked once for everyone in the account. <a href="/help/privacy">How your data is handled</a>
        </p>
        <p className="text-xs text-red-700" role="status">
          {step.kind === "error" ? step.text : null}
        </p>
      </section>
    );
  }

  const left = Math.max(0, info.limit - used);
  const busy = step.kind === "waiting" || step.kind === "connected" || step.kind === "thinking";
  const domain = site.domain ?? "your site";
  const place = site.place;

  const ask = async (outline: unknown) => {
    setStep({ kind: "thinking" });
    const r = await suggestThemeAction(place, outline).catch(() => null);
    if (!r?.ok || !r.data) return setStep({ kind: "error", text: r?.message ?? "A suggestion could not be made just now. Try again in a minute." });
    setUsed(r.data.used);
    setStep({ kind: "ready", suggestion: r.data.suggestion });
  };

  const scan = () => {
    stopRef.current();
    stopRef.current = openSiteTab(
      () => startScanAction(place),
      {
        onWaiting: (text) => setStep({ kind: "waiting", text }),
        onConnected: () => setStep({ kind: "connected", text: `In the new tab, go to the page that shows ${domain} best, then choose Scan this page.` }),
        onSlow: () =>
          setStep((s) => (s.kind === "waiting" ? { kind: "waiting", text: "Still waiting. Check that the script tag is on that page and the page has finished loading." } : s)),
        onReply: (reply) => {
          if (reply.kind !== "scanned") return false;
          void ask(reply.outline);
          return true;
        },
        onError: (text) => setStep({ kind: "error", text }),
        onClosed: () => setStep((s) => (s.kind === "waiting" || s.kind === "connected" ? { kind: "idle", text: "The tab was closed before the page was scanned." } : s)),
      },
      "Your site could not be opened for a scan.",
    );
  };

  const applied = step.kind === "ready" ? applySuggestion(doc, step.suggestion) : null;
  const apply = () => {
    if (!applied) return;
    onApply(applied.doc);
    finish("Applied. Look it over, then save the theme to keep it, or use Undo to put it back.");
  };
  /** The result goes away: focus returns to the scan button, and the status says what happened. */
  const finish = (text: string) => {
    setStep({ kind: "idle", text });
    requestAnimationFrame(() => scanRef.current?.focus());
  };

  const statusText =
    step.kind === "thinking"
      ? "Making a suggestion from the scan. This can take up to a minute."
      : step.kind === "waiting" || step.kind === "connected" || step.kind === "error"
        ? step.text
        : step.kind === "idle"
          ? step.text
          : undefined;

  return (
    <section className="a-suggest" aria-labelledby="suggest-title" aria-busy={step.kind === "thinking"}>
      <h3 id="suggest-title" className="a-suggest-title">
        Suggest from my site
      </h3>
      <p className="a-hint">
        Scan a page of your site to get colours, fonts, site element styles and ornaments that fit it, for one of its coming holidays. You see the changes
        before anything is applied.
      </p>
      <details className="text-xs text-slate-500">
        <summary>What a scan sends</summary>
        <p>{WHAT_IS_SENT}</p>
      </details>
      <div className="flex flex-wrap items-center gap-2">
        <SiteSelect site={site} disabled={busy} label="Site to scan" />
        {step.kind === "waiting" || step.kind === "connected" ? (
          <button
            type="button"
            className={tabButtonClass}
            onClick={() => {
              stopRef.current();
              setStep({ kind: "idle" });
            }}
          >
            Stop waiting
          </button>
        ) : (
          <button ref={scanRef} type="button" className={tabButtonClass} onClick={scan} disabled={busy || left === 0}>
            Scan a page of {domain}
          </button>
        )}
        <span className="text-xs text-slate-500">
          {left === 0 ? `All ${info.limit} suggestions for this month are used.` : `${left} of ${info.limit} suggestions left this month.`}
        </span>
      </div>
      <p className={step.kind === "error" ? "text-xs text-red-700" : "text-xs text-slate-500"} role="status">
        {statusText}
      </p>

      {step.kind === "ready" && (
        <div className="a-suggest-result">
          <h4 ref={resultRef} tabIndex={-1} className="a-suggest-title">
            Suggestion for {domain}
          </h4>
          {step.suggestion.holiday && (
            <p>
              <strong>For {HOLIDAYS[step.suggestion.holiday.key].name}.</strong> {step.suggestion.holiday.why}
            </p>
          )}
          {step.suggestion.summary && <p>{step.suggestion.summary}</p>}
          {applied ? (
            <>
              <p className="a-suggest-label">Applying it will:</p>
              <ul className="a-suggest-list">
                {applied.changes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              {reasons(step.suggestion).length > 0 && (
                <>
                  <p className="a-suggest-label">Why:</p>
                  <ul className="a-suggest-list">
                    {reasons(step.suggestion).map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </>
              )}
            </>
          ) : (
            <p className="text-sm text-red-700">This suggestion no longer fits the theme as it is now. Scan again for a new one.</p>
          )}
          <div className="a-actions">
            <button type="button" className="a-btn a-btn-primary" onClick={apply} disabled={!applied}>
              Apply to this theme
            </button>
            <button type="button" className="a-btn a-btn-secondary" onClick={() => finish("Suggestion discarded. Nothing was changed.")}>
              Discard
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
