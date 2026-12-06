"use client";

import {
  BORDER_STYLES,
  DECORATIONS,
  ELEMENT_TARGETS,
  FILTERS,
  FONT_IDS,
  FONTS,
  FONT_WEIGHTS,
  HOVER_EFFECTS,
  LIMITS,
  SHADOWS,
  TEXT_TRANSFORMS,
  UNDERLINES,
  type Decoration,
  type ElementRule,
  type ElementStyle,
  type ElementTarget,
} from "@theme/shared";
import { ColorInput, Toggle } from "./controls";
import { Field, inputClass } from "./ui";

/**
 * The site elements section of the theme editor: one switch per preset group
 * of the site's own elements, and the styles each group can take.
 */

const TARGET_LABELS: Record<ElementTarget, string> = {
  buttons: "Buttons",
  links: "Links",
  headings: "Headings",
  header: "Header",
  nav: "Menu links",
  footer: "Footer",
  background: "Page background",
  inputs: "Form fields",
  images: "Images",
  prices: "Prices",
  cards: "Product cards",
  selection: "Selected text",
};

const TARGET_HINTS: Partial<Record<ElementTarget, string>> = {
  images: "Every image on the page, logos too.",
  prices: "Found by common class names (price, money, amount). Check the preview.",
  cards: "Found by common shop markup. Check the preview.",
  selection: "The highlight when a visitor selects text.",
};

type StyleKey = keyof ElementStyle;
type Group = { style: StyleKey[]; decoration?: boolean };

const BORDER: StyleKey[] = ["borderColor", "borderWidth", "borderStyle", "borderRadius"];
const TEXT: StyleKey[] = ["font", "fontWeight", "textTransform", "letterSpacing"];
const BOX_HOVER: StyleKey[] = ["hoverBackground", "hoverColor", "hoverBorderColor", "hover", "focusColor"];
const SHADOW: StyleKey[] = ["shadow", "shadowColor"];
const DECORATE: StyleKey[] = ["decorationColor"];

const FIELDS: Record<ElementTarget, Group> = {
  buttons: { style: ["background", "color", ...BORDER, ...SHADOW, ...TEXT, ...BOX_HOVER, ...DECORATE], decoration: true },
  links: { style: ["color", "hoverColor", "underline", "underlineColor", "font", "fontWeight", "focusColor"] },
  headings: { style: ["color", ...TEXT, "underline", "underlineColor"] },
  header: { style: ["background", "color", "font", "borderColor", "borderWidth", "borderStyle", ...SHADOW, ...DECORATE], decoration: true },
  nav: { style: ["color", "hoverColor", "hoverBackground", "borderRadius", ...TEXT, "underline", "underlineColor", "focusColor"] },
  footer: { style: ["background", "color", "font", "borderColor", "borderWidth", "borderStyle", ...SHADOW, ...DECORATE], decoration: true },
  background: { style: ["background", "color", "font", ...DECORATE], decoration: true },
  inputs: { style: ["background", "color", "font", ...BORDER, "shadow", "shadowColor", "focusColor"] },
  images: { style: ["borderColor", "borderWidth", "borderStyle", "borderRadius", ...SHADOW, "filter", "hover"] },
  prices: { style: ["color", "background", "borderRadius", ...TEXT] },
  cards: { style: ["background", "color", ...BORDER, ...SHADOW, "hover", "hoverBorderColor", ...DECORATE], decoration: true },
  selection: { style: ["background", "color"] },
};

const STYLE_LABELS: Record<StyleKey, string> = {
  background: "Background",
  color: "Text",
  borderColor: "Border colour",
  hoverBackground: "Hover background",
  hoverColor: "Hover text",
  hoverBorderColor: "Hover border",
  focusColor: "Keyboard focus ring",
  shadowColor: "Shadow colour",
  decorationColor: "Decoration colour",
  underlineColor: "Underline colour",
  borderRadius: "Corner radius (px)",
  borderWidth: "Border width (px)",
  letterSpacing: "Letter spacing (px)",
  borderStyle: "Border style",
  shadow: "Shadow",
  fontWeight: "Weight",
  textTransform: "Capitals",
  underline: "Underline",
  hover: "On hover",
  filter: "Colour filter",
  font: "Font",
};

const NUMBER_MAX: Partial<Record<StyleKey, number>> = { borderRadius: LIMITS.borderRadius, borderWidth: LIMITS.borderWidth, letterSpacing: LIMITS.letterSpacing };

/** The choices for each word-valued style, with the words owners see. */
const WORDS: Partial<Record<StyleKey, readonly (readonly [string, string])[]>> = {
  borderStyle: BORDER_STYLES.map((v) => [v, v]),
  shadow: SHADOWS.map((v) => [v, { none: "none", soft: "soft", glow: "glow (accent colour)", hard: "hard edge", lifted: "lifted", inset: "pressed in" }[v]]),
  fontWeight: FONT_WEIGHTS.map((v) => [v, v]),
  textTransform: TEXT_TRANSFORMS.map((v) => [v, { none: "as written", uppercase: "ALL CAPITALS", lowercase: "all lower case", capitalize: "Each Word Capitalised" }[v]]),
  underline: UNDERLINES.map((v) => [v, v === "none" ? "no underline" : v]),
  hover: HOVER_EFFECTS.map((v) => [v, { none: "nothing", lift: "lifts up", grow: "grows a little", glow: "glows (accent colour)", tilt: "tilts" }[v]]),
  filter: FILTERS.map((v) => [v, v]),
  font: FONT_IDS.map((v) => [v, FONTS[v].name]),
};

const DECORATION_LABELS: Record<Decoration, string> = {
  snowcap: "Snow cap",
  "candy-stripe": "Candy stripes",
  sparkle: "Sparkle dots",
  confetti: "Confetti",
  polka: "Polka dots",
  gingham: "Gingham",
  zigzag: "Zigzag edge",
  glitter: "Glitter",
  ribbon: "Gift ribbon",
  frost: "Frosted top",
};

const COLOR_KEYS = new Set<StyleKey>([
  "background",
  "color",
  "borderColor",
  "hoverBackground",
  "hoverColor",
  "hoverBorderColor",
  "focusColor",
  "shadowColor",
  "decorationColor",
  "underlineColor",
]);

function defaultRule(target: ElementTarget, accent: string): ElementRule {
  switch (target) {
    case "buttons":
    case "header":
    case "footer":
      return { target, style: { background: accent, color: "#ffffff" } };
    case "links":
    case "headings":
    case "nav":
    case "prices":
      return { target, style: { color: accent } };
    case "background":
      return { target, style: { background: "#f8fafc" } };
    case "inputs":
      return { target, style: { borderColor: accent, focusColor: accent } };
    case "images":
      return { target, style: { borderRadius: 12 } };
    case "cards":
      return { target, style: { borderColor: accent, borderWidth: 2, borderStyle: "solid" } };
    case "selection":
      return { target, style: { background: accent, color: "#ffffff" } };
  }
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
        const max = NUMBER_MAX[key];
        if (max !== undefined) {
          return (
            <Field key={key} label={STYLE_LABELS[key]}>
              <input
                type="number"
                min={0}
                max={max}
                step={1}
                className={inputClass}
                value={(rule.style[key] as number | undefined) ?? ""}
                placeholder="site default"
                onChange={(e) => set(key, e.target.value === "" ? undefined : Number(e.target.value))}
              />
            </Field>
          );
        }
        return (
          <Field key={key} label={STYLE_LABELS[key]}>
            <select className={inputClass} value={(rule.style[key] as string | undefined) ?? ""} onChange={(e) => set(key, e.target.value || undefined)}>
              <option value="">site default</option>
              {(WORDS[key] ?? []).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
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
                {DECORATION_LABELS[d]}
              </option>
            ))}
          </select>
        </Field>
      )}
    </div>
  );
}

export function ElementsEditor({ rules, accent, onChange }: { rules: ElementRule[]; accent: string; onChange: (rules: ElementRule[]) => void }) {
  const ruleFor = (t: ElementTarget) => rules.find((r) => r.target === t);
  const setRule = (t: ElementTarget, r: ElementRule | undefined) => {
    const others = rules.filter((x) => x.target !== t);
    onChange(r ? [...others, r].sort((a, b) => ELEMENT_TARGETS.indexOf(a.target) - ELEMENT_TARGETS.indexOf(b.target)) : others);
  };
  return (
    <>
      <p className="text-xs text-slate-500">
        Restyles the site&apos;s own elements while the campaign runs. Sites vary, so check the preview before publishing. Up to {LIMITS.elementRules} groups.
      </p>
      {ELEMENT_TARGETS.map((target) => {
        const rule = ruleFor(target);
        const full = !rule && rules.length >= LIMITS.elementRules;
        return (
          <div key={target} className="a-target">
            <Toggle label={TARGET_LABELS[target]} checked={!!rule} disabled={full} onChange={(on) => setRule(target, on ? defaultRule(target, accent) : undefined)} />
            {rule && TARGET_HINTS[target] && <p className="text-xs text-slate-500">{TARGET_HINTS[target]}</p>}
            {rule && <RuleEditor rule={rule} onChange={(r) => setRule(target, r)} />}
          </div>
        );
      })}
    </>
  );
}
