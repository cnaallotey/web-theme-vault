"use client";

import {
  MATCHES,
  ORNAMENT_ART,
  ORNAMENT_ART_IDS,
  ORNAMENT_LIMITS,
  ORNAMENT_TARGETS,
  anchorsFor,
  artLayerPath,
  defaultOrnament,
  isCustomSelector,
  type Motion,
  type Ornament,
  type OrnamentArt,
  type OrnamentArtId,
  type OrnamentTarget,
} from "@theme/shared";
import { useState } from "react";
import { Choice, ColorInput, Select, Toggle } from "./controls";
import { Field, inputClass } from "./ui";

/**
 * Ornaments: pictures from the built-in library attached to parts of the site.
 * Owners pick the art and where it goes, then recolour each layer. The site
 * preview shows where each one lands.
 */

const TARGET_LABELS: Record<OrnamentTarget, string> = {
  buttons: "All buttons",
  "primary-button": "Main button",
  logo: "Logo",
  headings: "Headings",
  "main-heading": "Main heading",
  "product-cards": "Product cards",
  "product-images": "Product images",
  header: "Header",
  nav: "Menu",
  footer: "Footer",
  cart: "Cart icon",
  prices: "Prices",
  custom: "An ID or class you name",
};

/** Says what is wrong with a typed selector in plain words, or nothing when it is fine. */
export function selectorProblem(sel: string): string | null {
  if (isCustomSelector(sel as unknown)) return null;
  if (!sel.trim()) return "Type the ID or class of the element, like #hero-logo or .add-to-cart.";
  if (!/^[#.]/.test(sel)) return "Start with # for an ID or . for a class.";
  if (/\s/.test(sel)) return "Use one ID or class with no spaces. To need two classes on the same element, join them: .btn.primary";
  if (sel.length > ORNAMENT_LIMITS.selector) return `Keep it to ${ORNAMENT_LIMITS.selector} characters.`;
  return "Use only letters, digits, - and _, and do not start a name with a digit.";
}

const MOTION_OPTIONS: readonly (readonly [Motion, string])[] = [
  ["none", "Still"],
  ["sway", "Sway"],
  ["twinkle", "Twinkle (layers blink)"],
  ["bounce", "Bounce"],
  ["float", "Float"],
  ["pulse", "Pulse"],
  ["wiggle", "Wiggle now and then"],
  ["spin", "Spin"],
];

const SPEED_OPTIONS = [
  ["slow", "Slow"],
  ["medium", "Medium"],
  ["fast", "Fast"],
] as const;

const art = (id: OrnamentArtId): OrnamentArt => ORNAMENT_ART[id];

/** The art drawn the way the site draws it: each layer a coloured mask. */
function Thumb({ o, artBase }: { o: Ornament; artBase?: string }) {
  if (!artBase) return null;
  const a = art(o.art);
  const w = a.aspect >= 1 ? 56 : 56 * a.aspect;
  return (
    <span aria-hidden className="relative block shrink-0 rounded bg-slate-100" style={{ width: 64, height: 64 }}>
      <span className="absolute" style={{ width: w, height: w / a.aspect, left: (64 - w) / 2, top: (64 - w / a.aspect) / 2 }}>
        {a.layers.map((l, i) => {
          const url = `url("${artBase}${artLayerPath(o.art, i)}")`;
          const repeat = a.edge ? "repeat-x" : "no-repeat";
          const size = a.edge ? "auto 100%" : "contain";
          return (
            <span
              key={i}
              className="absolute inset-0"
              style={{
                background: o.colors?.[i] ?? l.color,
                maskImage: url,
                WebkitMaskImage: url,
                maskRepeat: repeat,
                WebkitMaskRepeat: repeat,
                maskSize: size,
                WebkitMaskSize: size,
                maskPosition: "center",
                WebkitMaskPosition: "center",
              }}
            />
          );
        })}
      </span>
    </span>
  );
}

/** A copy of `o` without the given keys. */
function withoutKeys<T extends object>(o: T, ...keys: (keyof T)[]): T {
  const next = { ...o };
  for (const k of keys) delete next[k];
  return next;
}

function NumberField({ label, value, min, max, onChange }: { label: string; value: number | undefined; min: number; max: number; onChange: (v: number | undefined) => void }) {
  return (
    <Field label={label}>
      <input
        type="number"
        className={inputClass}
        min={min}
        max={max}
        step={1}
        value={value ?? ""}
        placeholder="0"
        onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
      />
    </Field>
  );
}

function OrnamentCard({ o, onChange, onRemove, artBase }: { o: Ornament; onChange: (o: Ornament) => void; onRemove: () => void; artBase?: string }) {
  const a = art(o.art);
  const set = <K extends keyof Ornament>(key: K, v: Ornament[K] | undefined) => {
    const next = { ...o, [key]: v };
    if (v === undefined) delete next[key];
    onChange(next);
  };
  const changeArt = (id: OrnamentArtId) => {
    const fresh = defaultOrnament(id, o.target);
    // Keep where it goes if the new art can go there; layers differ, so colours reset.
    const anchor = anchorsFor(id).includes(o.anchor) ? o.anchor : fresh.anchor;
    onChange({
      ...fresh,
      anchor,
      ...(o.selector !== undefined ? { selector: o.selector } : {}),
      ...(o.match ? { match: o.match } : {}),
      ...(o.hideOnMobile ? { hideOnMobile: true } : {}),
      ...(o.hideOnDesktop ? { hideOnDesktop: true } : {}),
      ...(o.flip ? { flip: true } : {}),
      ...(o.shadow ? { shadow: true } : {}),
      ...(o.opacity ? { opacity: o.opacity } : {}),
    });
  };
  const changeTarget = (target: OrnamentTarget) => {
    const { selector, ...rest } = o;
    onChange(target === "custom" ? { ...rest, target, selector: selector ?? "" } : { ...rest, target });
  };
  const [min, max] = (o.unit ?? "px") === "px" ? ORNAMENT_LIMITS.sizePx : ORNAMENT_LIMITS.sizePercent;
  const L = ORNAMENT_LIMITS;

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 p-3">
      <div className="flex items-center gap-3">
        <Thumb o={o} artBase={artBase} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-900">{a.name}</p>
          <p className="text-xs text-slate-500">
            {o.target === "custom" ? o.selector || "ID or class not set" : TARGET_LABELS[o.target]}, {o.anchor.replace("-", " ")}
          </p>
        </div>
        <button type="button" onClick={onRemove} className="text-sm font-medium text-red-700 underline">
          Remove
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Picture">
          <select className={inputClass} value={o.art} onChange={(e) => changeArt(e.target.value as OrnamentArtId)}>
            {ORNAMENT_ART_IDS.map((id) => (
              <option key={id} value={id}>
                {art(id).name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Attach to">
          <select className={inputClass} value={o.target} onChange={(e) => changeTarget(e.target.value as OrnamentTarget)}>
            {ORNAMENT_TARGETS.map((t) => (
              <option key={t} value={t}>
                {TARGET_LABELS[t]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Position">
          <Select label="Position" value={o.anchor} options={anchorsFor(o.art)} onChange={(v) => set("anchor", v)} />
        </Field>
        <Field label={a.edge ? "Height" : "Width"} hint={`${min} to ${max}`}>
          <div className="flex gap-2">
            <input type="number" className={inputClass} min={min} max={max} step={1} value={o.size} onChange={(e) => set("size", Number(e.target.value))} />
            <select
              aria-label="Unit"
              className={`${inputClass} w-20`}
              value={o.unit ?? "px"}
              onChange={(e) => {
                const unit = e.target.value === "%" ? ("%" as const) : undefined;
                // Switch to a sensible size for the new unit.
                onChange({ ...o, size: unit ? (a.edge ? 30 : 40) : a.defaults.size, ...(unit ? { unit } : { unit: undefined }) });
              }}
            >
              <option value="px">px</option>
              <option value="%">%</option>
            </select>
          </div>
        </Field>
        <NumberField label="Rotate (degrees)" value={o.rotate} min={-L.rotate} max={L.rotate} onChange={(v) => set("rotate", v || undefined)} />
        <Field label="Motion" hint="Still for visitors who prefer reduced motion.">
          <Choice
            label="Motion"
            value={o.motion ?? "none"}
            options={MOTION_OPTIONS}
            onChange={(v) => onChange(v === "none" ? withoutKeys(o, "motion", "speed") : { ...o, motion: v })}
          />
        </Field>
        {o.motion && (
          <Field label="Motion speed">
            <Choice label="Motion speed" value={o.speed ?? "medium"} options={SPEED_OPTIONS} onChange={(v) => set("speed", v === "medium" ? undefined : v)} />
          </Field>
        )}
        <Field label={`Opacity: ${o.opacity ?? L.opacity[1]}%`}>
          <input
            type="range"
            className="w-full"
            min={L.opacity[0]}
            max={L.opacity[1]}
            step={5}
            value={o.opacity ?? L.opacity[1]}
            onChange={(e) => {
              const v = Number(e.target.value);
              set("opacity", v === L.opacity[1] ? undefined : v);
            }}
          />
        </Field>
        <NumberField label="Move right (px)" value={o.offsetX} min={-L.offset} max={L.offset} onChange={(v) => set("offsetX", v || undefined)} />
        <NumberField label="Move down (px)" value={o.offsetY} min={-L.offset} max={L.offset} onChange={(v) => set("offsetY", v || undefined)} />
        <Field label="On which">
          <select className={inputClass} value={o.match ?? "all"} onChange={(e) => set("match", e.target.value === "first" ? "first" : undefined)}>
            {MATCHES.map((m) => (
              <option key={m} value={m}>
                {m === "all" ? `Every one (up to ${L.instancesPerOrnament})` : "The first one only"}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {o.target === "custom" && <SelectorField value={o.selector ?? ""} onChange={(v) => set("selector", v)} />}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {a.layers.map((l, i) => (
          <ColorInput
            key={`${o.art}-${i}`}
            label={l.name}
            value={o.colors?.[i] ?? l.color}
            onChange={(v) => {
              const colors = a.layers.map((layer, j) => (j === i ? (v ?? layer.color) : (o.colors?.[j] ?? layer.color)));
              // Store only what differs from the art, trimmed from the end.
              while (colors.length && colors[colors.length - 1]!.toLowerCase() === a.layers[colors.length - 1]!.color) colors.pop();
              set("colors", colors.length ? colors : undefined);
            }}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <Toggle label="Mirror it" checked={!!o.flip} onChange={(on) => set("flip", on || undefined)} />
        <Toggle label="Drop shadow" checked={!!o.shadow} onChange={(on) => set("shadow", on || undefined)} />
        <Toggle label="Hide on phones (narrower than 640px)" checked={!!o.hideOnMobile} onChange={(on) => onChange({ ...withoutKeys(o, "hideOnMobile", "hideOnDesktop"), ...(on ? { hideOnMobile: true } : {}) })} />
        <Toggle label="Hide on larger screens" checked={!!o.hideOnDesktop} onChange={(on) => onChange({ ...withoutKeys(o, "hideOnMobile", "hideOnDesktop"), ...(on ? { hideOnDesktop: true } : {}) })} />
      </div>
    </div>
  );
}

export function OrnamentsEditor({ value, onChange, artBase }: { value: Ornament[]; onChange: (v: Ornament[]) => void; artBase?: string }) {
  const [adding, setAdding] = useState<OrnamentArtId>("snow-pile");
  const full = value.length >= ORNAMENT_LIMITS.perTheme;
  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">
        Pictures attached to parts of the site, like snow on buttons or a hat on the logo. They never block clicks, hide when something covers
        their target and never show on checkout pages. Sites vary, so check the preview.
      </p>
      {value.map((o, i) => (
        <OrnamentCard
          key={i}
          o={o}
          artBase={artBase}
          onChange={(next) => onChange(value.map((x, j) => (j === i ? next : x)))}
          onRemove={() => onChange(value.filter((_, j) => j !== i))}
        />
      ))}
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Add a picture">
          <select className={inputClass} value={adding} onChange={(e) => setAdding(e.target.value as OrnamentArtId)} disabled={full}>
            {ORNAMENT_ART_IDS.map((id) => (
              <option key={id} value={id}>
                {art(id).name} (on {TARGET_LABELS[art(id).defaults.target].toLowerCase()})
              </option>
            ))}
          </select>
        </Field>
        <button
          type="button"
          disabled={full}
          onClick={() => onChange([...value, defaultOrnament(adding)])}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40"
        >
          Add ornament
        </button>
        {full && <span className="text-xs text-slate-500">A theme can have up to {ORNAMENT_LIMITS.perTheme} ornaments.</span>}
      </div>
    </div>
  );
}

/** The owner's own target: an ID or class from their site, checked as they type. */
function SelectorField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const problem = selectorProblem(value);
  return (
    <Field
      label="ID or class"
      hint="Find it with your browser's Inspect tool. Use #name for an ID or .name for a class; every element with that class gets the ornament, up to the limit. Check the preview to see where it lands."
    >
      <input
        className={`${inputClass} font-mono`}
        value={value}
        maxLength={ORNAMENT_LIMITS.selector}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        placeholder="#hero-logo or .add-to-cart"
        aria-invalid={problem !== null}
        onChange={(e) => onChange(e.target.value.trim())}
      />
      {problem && value && <span className="block text-xs text-red-700">{problem}</span>}
    </Field>
  );
}
