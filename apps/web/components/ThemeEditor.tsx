"use client";

import { applyContrastFix, checkTheme, describeThemeProblems, themeContrastIssues, type ContrastIssue, type ThemeDocument } from "@theme/shared";
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { record, redo, startHistory, undo } from "../lib/client/history";
import { resetSection, sameTheme, sectionChanged, type SectionId } from "../lib/client/theme-sections";
import { Announcer, EditorSection, ProblemSummary, ReadabilityNotes, SectionNav, StatusContext, goTo } from "./EditorStatus";
import { ProblemsContext } from "./Field";
import { BannerSection, CountdownSection } from "./BannerEditor";
import { BrandPalette, EditorToolbar, ResetButton } from "./BuilderTools";
import { ColorInput, PaletteContext, Toggle } from "./controls";
import type { ThemeSectionId } from "@theme/shared";
import { EffectSection } from "./EffectEditor";
import { ElementsEditor } from "./ElementsEditor";
import { PickProvider, type PickTarget } from "./Pick";
import { SuggestPanel } from "./SuggestPanel";
import type { SuggestInfo } from "../lib/server/suggest";
import { OrnamentsEditor } from "./OrnamentsEditor";
import { LogoSection } from "./LogoEditor";
import { FontFaces, PopupSection } from "./PopupEditor";
import { UploadsProvider } from "./Uploads";
import type { Upload } from "../lib/server/uploads";

/**
 * Edits a theme document: banner, countdown, effect, accent colour, ornaments
 * and the site element groups. Writes the result as JSON into a hidden "document"
 * field of the surrounding form. The same validator as the server runs here,
 * so problems show while editing; the server checks again on save.
 */

function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}


/** Fields where Ctrl/Cmd+Z should undo typing, not the last theme change. */
const TYPING = /^(?:text|search|url|email|number|tel|datetime-local)$/;
const isTyping = (t: EventTarget) => t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && TYPING.test(t.type));

/**
 * `initial` is the saved version: sections can be reset to it. `artBase` is the
 * delivery origin, so ornament pictures can be shown while editing. `palette`
 * turns on the account's brand colours; `fileName` names downloaded theme files;
 * `pick` turns on click-to-pick for ornaments and site elements; `uploads` are
 * the account's own pictures and fonts. `suggest` turns on suggestions from a
 * scan of the site (Dec 12), when they are switched on.
 */
export function ThemeEditor({
  initial,
  name = "document",
  artBase,
  palette: savedPalette,
  fileName = "theme",
  pick,
  uploads = [],
  suggest,
}: {
  initial: ThemeDocument;
  name?: string;
  artBase?: string;
  palette?: string[];
  fileName?: string;
  /** Where click-to-pick can open: the campaign's site, or the account's sites. */
  pick?: PickTarget;
  uploads?: Upload[];
  suggest?: SuggestInfo;
}) {
  const [history, setHistory] = useState(() => startHistory(initial));
  const [palette, setPalette] = useState(savedPalette ?? []);
  const doc = history.present;
  const mounted = useMounted();
  const initialIcon = initial.banner?.icon;
  const check = useMemo(() => checkTheme(doc), [doc]);
  const problems = useMemo(() => (check.ok ? [] : describeThemeProblems(check.errors)), [check]);
  const issues = useMemo(() => themeContrastIssues(doc), [doc]);
  const problemMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of problems) if (!m.has(p.path)) m.set(p.path, p.text);
    return m;
  }, [problems]);
  const [said, setSaid] = useState("");
  const dirty = !sameTheme(doc, initial);
  // Leaving with changes that are not saved asks first (Dec 12). Saving refreshes `initial`, which clears it.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const accent = doc.accent ?? "#c62828";
  const update = (patch: Partial<ThemeDocument>) =>
    setHistory((h) => {
      const next = { ...h.present, ...patch } as Record<string, unknown>;
      for (const k of Object.keys(patch)) if (next[k] === undefined) delete next[k];
      return record(h, next as ThemeDocument, Date.now());
    });
  /** A whole new document as its own undo step: imports and resets. */
  const replace = (next: ThemeDocument) => setHistory((h) => record(h, next, Date.now(), 0));
  const fix = (issue: ContrastIssue) => {
    replace(applyContrastFix(doc, issue));
    setSaid(`${issue.what} now uses ${issue.fix === "#ffffff" ? "white" : "dark"} text.`);
    // The button goes away with the warning, so focus moves to the colour it changed.
    requestAnimationFrame(() => goTo(issue.path, issue.section));
  };
  const doUndo = () => {
    setSaid(history.past.length ? "Undone." : "Nothing to undo.");
    setHistory(undo);
  };
  const doRedo = () => {
    setSaid(history.future.length ? "Redone." : "Nothing to redo.");
    setHistory(redo);
  };
  // Clears the announcement so the same words can be said again.
  useEffect(() => {
    if (!said) return;
    const t = setTimeout(() => setSaid(""), 2500);
    return () => clearTimeout(t);
  }, [said]);
  const resetAside = (id: SectionId, label: string) => (
    <ResetButton show={sectionChanged(doc, initial, id)} onReset={() => replace(resetSection(doc, initial, id))} section={label} />
  );

  const onKeyDown = (e: KeyboardEvent) => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || isTyping(e.target)) return;
    const key = e.key.toLowerCase();
    if (key !== "z" && key !== "y") return;
    e.preventDefault();
    if (key === "y" || e.shiftKey) doRedo();
    else doUndo();
  };

  const on: Partial<Record<ThemeSectionId, boolean>> = {
    accent: doc.accent !== undefined,
    banner: !!doc.banner,
    countdown: !!doc.countdown,
    popup: !!doc.popup,
    effect: !!doc.particles,
    ornaments: !!doc.ornaments?.length,
    elements: !!doc.elements?.length,
    logo: !!doc.logo,
  };

  return (
    <StatusContext.Provider value={{ problems, issues, fix }}>
    <ProblemsContext.Provider value={problemMap}>
    <PaletteContext.Provider value={palette}>
    <UploadsProvider initial={uploads} base={artBase}>
    <PickProvider target={pick}>
    <div className="a-editor" onKeyDown={onKeyDown}>
      <input type="hidden" name={name} value={JSON.stringify(doc)} />
      <FontFaces base={artBase} />

      <EditorToolbar
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        onUndo={doUndo}
        onRedo={doRedo}
        doc={doc}
        name={fileName}
        onImport={replace}
      />
      {savedPalette && <BrandPalette palette={palette} onChange={setPalette} suggestion={accent} />}
      {suggest && <SuggestPanel info={suggest} doc={doc} onApply={replace} />}
      <Announcer message={said} />
      <SectionNav on={on} />
      {dirty && <p className="a-hint a-unsaved">You have changes that are not saved yet.</p>}

      <EditorSection id="accent" title="Accent colour" aside={resetAside("accent", "accent colour")}>
        <Toggle label="Give the site an accent colour (CSS variable --theme-accent)" checked={doc.accent !== undefined} onChange={(on) => update({ accent: on ? accent : undefined })} />
        {doc.accent !== undefined && <ColorInput label="Accent" value={doc.accent} onChange={(v) => update({ accent: v })} />}
      </EditorSection>

      <BannerSection doc={doc} update={update} accent={accent} initialIcon={initialIcon} aside={resetAside("banner", "banner")} />
      <CountdownSection doc={doc} update={update} mounted={mounted} aside={resetAside("countdown", "countdown")} />
      <PopupSection doc={doc} update={update} accent={accent} initialIcon={initialIcon ?? initial.popup?.icon} aside={resetAside("popup", "popup")} />
      <EffectSection doc={doc} update={update} aside={resetAside("effect", "effect")} />

      <EditorSection id="ornaments" title="Ornaments" aside={resetAside("ornaments", "ornaments")}>
        <OrnamentsEditor value={doc.ornaments ?? []} artBase={artBase} onChange={(o) => update({ ornaments: o.length ? o : undefined })} />
      </EditorSection>

      <EditorSection id="elements" title="Site elements" aside={resetAside("elements", "site elements")}>
        <ReadabilityNotes section="elements" />
        <ElementsEditor rules={doc.elements ?? []} accent={accent} onChange={(r) => update({ elements: r.length ? r : undefined })} />
      </EditorSection>

      <LogoSection doc={doc} update={update} aside={resetAside("logo", "holiday logo")} />

      <ProblemSummary />
    </div>
    </PickProvider>
    </UploadsProvider>
    </PaletteContext.Provider>
    </ProblemsContext.Provider>
    </StatusContext.Provider>
  );
}
