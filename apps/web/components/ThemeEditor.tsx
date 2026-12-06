"use client";

import { checkTheme, type ThemeDocument } from "@theme/shared";
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { record, redo, startHistory, undo } from "../lib/client/history";
import { fromLocalInput, timeZoneName, toLocalInput } from "../lib/client/time";
import { resetSection, sectionChanged, type SectionId } from "../lib/client/theme-sections";
import { BannerSection, CountdownSection } from "./BannerEditor";
import { BrandPalette, EditorToolbar, ResetButton } from "./BuilderTools";
import { ColorInput, PaletteContext, Section, Toggle } from "./controls";
import { EffectSection } from "./EffectEditor";
import { ElementsEditor } from "./ElementsEditor";
import { OrnamentsEditor } from "./OrnamentsEditor";
import { FontFaces, PopupSection } from "./PopupEditor";
import { Field, inputClass } from "./ui";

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
 * turns on the account's brand colours; `fileName` names downloaded theme files.
 */
export function ThemeEditor({
  initial,
  name = "document",
  artBase,
  palette: savedPalette,
  fileName = "theme",
}: {
  initial: ThemeDocument;
  name?: string;
  artBase?: string;
  palette?: string[];
  fileName?: string;
}) {
  const [history, setHistory] = useState(() => startHistory(initial));
  const [palette, setPalette] = useState(savedPalette ?? []);
  const doc = history.present;
  const mounted = useMounted();
  const initialIcon = initial.banner?.icon;
  const check = useMemo(() => checkTheme(doc), [doc]);
  const accent = doc.accent ?? "#c62828";
  const update = (patch: Partial<ThemeDocument>) =>
    setHistory((h) => {
      const next = { ...h.present, ...patch } as Record<string, unknown>;
      for (const k of Object.keys(patch)) if (next[k] === undefined) delete next[k];
      return record(h, next as ThemeDocument, Date.now());
    });
  /** A whole new document as its own undo step: imports and resets. */
  const replace = (next: ThemeDocument) => setHistory((h) => record(h, next, Date.now(), 0));
  const resetAside = (id: SectionId, label: string) => (
    <ResetButton show={sectionChanged(doc, initial, id)} onReset={() => replace(resetSection(doc, initial, id))} section={label} />
  );

  const onKeyDown = (e: KeyboardEvent) => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || isTyping(e.target)) return;
    const key = e.key.toLowerCase();
    if (key !== "z" && key !== "y") return;
    e.preventDefault();
    setHistory((h) => (key === "y" || e.shiftKey ? redo(h) : undo(h)));
  };

  return (
    <PaletteContext.Provider value={palette}>
    <div className="a-editor" onKeyDown={onKeyDown}>
      <input type="hidden" name={name} value={JSON.stringify(doc)} />
      <FontFaces base={artBase} />

      <EditorToolbar
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        onUndo={() => setHistory(undo)}
        onRedo={() => setHistory(redo)}
        doc={doc}
        name={fileName}
        onImport={replace}
      />
      {savedPalette && <BrandPalette palette={palette} onChange={setPalette} suggestion={accent} />}

      <Section title="Accent colour" aside={resetAside("accent", "accent colour")}>
        <Toggle label="Give the site an accent colour (CSS variable --theme-accent)" checked={doc.accent !== undefined} onChange={(on) => update({ accent: on ? accent : undefined })} />
        {doc.accent !== undefined && <ColorInput label="Accent" value={doc.accent} onChange={(v) => update({ accent: v })} />}
      </Section>

      <BannerSection doc={doc} update={update} accent={accent} initialIcon={initialIcon} aside={resetAside("banner", "banner")} />
      <CountdownSection doc={doc} update={update} mounted={mounted} aside={resetAside("countdown", "countdown")} />
      <PopupSection doc={doc} update={update} accent={accent} initialIcon={initialIcon ?? initial.popup?.icon} aside={resetAside("popup", "popup")} />
      <EffectSection doc={doc} update={update} aside={resetAside("effect", "effect")} />

      <Section title="Ornaments" aside={resetAside("ornaments", "ornaments")}>
        <OrnamentsEditor value={doc.ornaments ?? []} artBase={artBase} onChange={(o) => update({ ornaments: o.length ? o : undefined })} />
      </Section>

      <Section title="Site elements" aside={resetAside("elements", "site elements")}>
        <ElementsEditor rules={doc.elements ?? []} accent={accent} onChange={(r) => update({ elements: r.length ? r : undefined })} />
      </Section>

      {!check.ok && (
        <div role="alert" className="a-note a-note-warn">
          <p>Fix these before saving:</p>
          <ul>
            {check.errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
    </PaletteContext.Provider>
  );
}

/** Start and end dates, typed in the owner's time zone and sent as UTC. */
export function DateRange({ startsAt, endsAt }: { startsAt: string | null; endsAt: string | null }) {
  const mounted = useMounted();
  const [start, setStart] = useState(startsAt);
  const [end, setEnd] = useState(endsAt);
  return (
    <div className="space-y-3">
      <input type="hidden" name="startsAt" value={start ?? ""} />
      <input type="hidden" name="endsAt" value={end ?? ""} />
      {mounted ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Starts">
              <input type="datetime-local" className={inputClass} value={toLocalInput(start)} onChange={(e) => setStart(fromLocalInput(e.target.value))} />
            </Field>
            <Field label="Ends" hint="The theme removes itself at this moment.">
              <input type="datetime-local" className={inputClass} value={toLocalInput(end)} onChange={(e) => setEnd(fromLocalInput(e.target.value))} />
            </Field>
          </div>
          <p className="text-xs text-slate-500">Times are in your time zone ({timeZoneName()}) and saved as UTC.</p>
        </>
      ) : (
        <p className="text-sm text-slate-500">Loading dates…</p>
      )}
    </div>
  );
}
