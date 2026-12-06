"use client";

import {
  BORDER_STYLES,
  DECORATIONS,
  ELEMENT_TARGETS,
  LIMITS,
  SHADOWS,
  checkTheme,
  type ElementRule,
  type ElementStyle,
  type ElementTarget,
  type ThemeDocument,
} from "@theme/shared";
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { record, redo, startHistory, undo } from "../lib/client/history";
import { fromLocalInput, timeZoneName, toLocalInput } from "../lib/client/time";
import { resetSection, sectionChanged, type SectionId } from "../lib/client/theme-sections";
import { BannerSection, CountdownSection } from "./BannerEditor";
import { BrandPalette, EditorToolbar, ResetButton } from "./BuilderTools";
import { ColorInput, PaletteContext, Section, Toggle } from "./controls";
import { EffectSection } from "./EffectEditor";
import { OrnamentsEditor } from "./OrnamentsEditor";
import { Field, inputClass } from "./ui";

/**
 * Edits a theme document: banner, countdown, effect, accent colour, ornaments
 * and the site element groups. Writes the result as JSON into a hidden "document"
 * field of the surrounding form. The same validator as the server runs here,
 * so problems show while editing; the server checks again on save.
 */

const TARGET_LABELS: Record<ElementTarget, string> = {
  buttons: "Buttons",
  links: "Links",
  headings: "Headings",
  header: "Header and navigation",
  footer: "Footer",
  background: "Page background",
};

type StyleKey = keyof ElementStyle;
const FIELDS: Record<ElementTarget, { style: StyleKey[]; decoration: boolean }> = {
  buttons: {
    style: ["background", "color", "borderColor", "hoverBackground", "hoverColor", "borderRadius", "borderWidth", "borderStyle", "shadow"],
    decoration: true,
  },
  links: { style: ["color", "hoverColor"], decoration: false },
  headings: { style: ["color"], decoration: false },
  header: { style: ["background", "color", "borderColor", "borderWidth", "borderStyle", "shadow"], decoration: true },
  footer: { style: ["background", "color", "borderColor", "borderWidth", "borderStyle", "shadow"], decoration: true },
  background: { style: ["background"], decoration: true },
};

const STYLE_LABELS: Record<StyleKey, string> = {
  background: "Background",
  color: "Text",
  borderColor: "Border colour",
  hoverBackground: "Hover background",
  hoverColor: "Hover text",
  borderRadius: "Corner radius (px)",
  borderWidth: "Border width (px)",
  borderStyle: "Border style",
  shadow: "Shadow",
};

const COLOR_KEYS = new Set<StyleKey>(["background", "color", "borderColor", "hoverBackground", "hoverColor"]);


function defaultRule(target: ElementTarget, accent: string): ElementRule {
  switch (target) {
    case "buttons":
      return { target, style: { background: accent, color: "#ffffff" } };
    case "links":
    case "headings":
      return { target, style: { color: accent } };
    case "header":
    case "footer":
      return { target, style: { background: accent, color: "#ffffff" } };
    case "background":
      return { target, style: { background: "#f8fafc" } };
  }
}

function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}


function RuleEditor({ rule, onChange }: { rule: ElementRule; onChange: (r: ElementRule) => void }) {
  const { style: keys, decoration } = FIELDS[rule.target];
  const set = (key: StyleKey, value: unknown) => {
    const style = { ...rule.style } as Record<string, unknown>;
    if (value === undefined || value === "") delete style[key];
    else style[key] = value;
    onChange({ ...rule, style: style as ElementStyle });
  };
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {keys.map((key) => {
        if (COLOR_KEYS.has(key)) {
          return <ColorInput key={key} optional label={STYLE_LABELS[key]} value={rule.style[key] as string | undefined} onChange={(v) => set(key, v)} />;
        }
        if (key === "borderRadius" || key === "borderWidth") {
          const max = key === "borderRadius" ? LIMITS.borderRadius : LIMITS.borderWidth;
          return (
            <Field key={key} label={STYLE_LABELS[key]}>
              <input
                type="number"
                min={0}
                max={max}
                step={1}
                className={inputClass}
                value={rule.style[key] ?? ""}
                placeholder="site default"
                onChange={(e) => set(key, e.target.value === "" ? undefined : Number(e.target.value))}
              />
            </Field>
          );
        }
        const options = key === "borderStyle" ? BORDER_STYLES : SHADOWS;
        return (
          <Field key={key} label={STYLE_LABELS[key]}>
            <select className={inputClass} value={(rule.style[key] as string | undefined) ?? ""} onChange={(e) => set(key, e.target.value || undefined)}>
              <option value="">site default</option>
              {options.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </Field>
        );
      })}
      {decoration && (
        <Field label="Decoration">
          <select
            className={inputClass}
            value={rule.decoration ?? ""}
            onChange={(e) => onChange({ ...rule, decoration: (e.target.value || undefined) as ElementRule["decoration"] })}
          >
            <option value="">none</option>
            {DECORATIONS.map((d) => (
              <option key={d} value={d}>
                {d.replace("-", " ")}
              </option>
            ))}
          </select>
        </Field>
      )}
    </div>
  );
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

  const rules = doc.elements ?? [];
  const ruleFor = (t: ElementTarget) => rules.find((r) => r.target === t);
  const setRule = (t: ElementTarget, r: ElementRule | undefined) => {
    const others = rules.filter((x) => x.target !== t);
    const next = r ? [...others, r].sort((a, b) => ELEMENT_TARGETS.indexOf(a.target) - ELEMENT_TARGETS.indexOf(b.target)) : others;
    update({ elements: next.length ? next : undefined });
  };

  return (
    <PaletteContext.Provider value={palette}>
    <div className="space-y-4" onKeyDown={onKeyDown}>
      <input type="hidden" name={name} value={JSON.stringify(doc)} />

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
      <EffectSection doc={doc} update={update} aside={resetAside("effect", "effect")} />

      <Section title="Ornaments" aside={resetAside("ornaments", "ornaments")}>
        <OrnamentsEditor value={doc.ornaments ?? []} artBase={artBase} onChange={(o) => update({ ornaments: o.length ? o : undefined })} />
      </Section>

      <Section title="Site elements" aside={resetAside("elements", "site elements")}>
        <p className="text-xs text-slate-500">
          Restyles the site&apos;s own elements while the campaign runs. Sites vary, so check the preview before publishing.
        </p>
        {ELEMENT_TARGETS.map((target) => {
          const rule = ruleFor(target);
          return (
            <div key={target} className="space-y-3 border-t border-slate-100 pt-3 first:border-0 first:pt-0">
              <Toggle label={TARGET_LABELS[target]} checked={!!rule} onChange={(on) => setRule(target, on ? defaultRule(target, accent) : undefined)} />
              {rule && <RuleEditor rule={rule} onChange={(r) => setRule(target, r)} />}
            </div>
          );
        })}
      </Section>

      {!check.ok && (
        <div role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <p className="font-medium">Fix these before saving:</p>
          <ul className="mt-1 list-disc pl-5 text-xs">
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
