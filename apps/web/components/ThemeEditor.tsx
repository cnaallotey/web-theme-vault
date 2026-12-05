"use client";

import {
  BORDER_STYLES,
  DECORATIONS,
  DENSITIES,
  ELEMENT_TARGETS,
  LIMITS,
  PARTICLE_KINDS,
  SHADOWS,
  checkTheme,
  type ElementRule,
  type ElementStyle,
  type ElementTarget,
  type ThemeDocument,
} from "@theme/shared";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { fromLocalInput, timeZoneName, toLocalInput } from "../lib/client/time";
import { Field, inputClass } from "./ui";

/**
 * Edits a theme document: banner, countdown, effect, accent colour and the
 * site element groups. Writes the result as JSON into a hidden "document"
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

/** <input type=color> only takes #rrggbb. */
function toHex6(c: string | undefined, fallback = "#000000"): string {
  if (!c) return fallback;
  if (/^#[0-9a-f]{3,4}$/i.test(c)) return `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}`.toLowerCase();
  return c.slice(0, 7).toLowerCase();
}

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

function Toggle({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={`flex items-center gap-2 text-sm font-medium ${disabled ? "text-slate-400" : "text-slate-800"}`}>
      <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

function ColorInput({ label, value, onChange, optional }: { label: string; value?: string; onChange: (v?: string) => void; optional?: boolean }) {
  const on = value !== undefined;
  return (
    <div className="space-y-1">
      <span className="flex items-center gap-2 text-xs font-medium text-slate-600">
        {optional && <input type="checkbox" aria-label={`Set ${label}`} checked={on} onChange={(e) => onChange(e.target.checked ? "#000000" : undefined)} />}
        {label}
      </span>
      <input
        type="color"
        aria-label={label}
        disabled={!on}
        value={toHex6(value)}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full cursor-pointer rounded border border-slate-300 bg-white disabled:cursor-not-allowed disabled:opacity-40"
      />
    </div>
  );
}

function Select<T extends string>({ value, options, onChange, label }: { value: T; options: readonly T[]; onChange: (v: T) => void; label: string }) {
  return (
    <select aria-label={label} className={inputClass} value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => (
        <option key={o} value={o}>
          {o.replace("-", " ")}
        </option>
      ))}
    </select>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-3 rounded-lg border border-slate-200 p-4">
      <legend className="px-1 text-sm font-semibold text-slate-900">{title}</legend>
      {children}
    </fieldset>
  );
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

export function ThemeEditor({ initial, name = "document" }: { initial: ThemeDocument; name?: string }) {
  const [doc, setDoc] = useState<ThemeDocument>(initial);
  const mounted = useMounted();
  const initialIcon = initial.banner?.icon;
  const check = useMemo(() => checkTheme(doc), [doc]);
  const accent = doc.accent ?? "#c62828";
  const update = (patch: Partial<ThemeDocument>) =>
    setDoc((d) => {
      const next = { ...d, ...patch } as Record<string, unknown>;
      for (const k of Object.keys(patch)) if (next[k] === undefined) delete next[k];
      return next as ThemeDocument;
    });

  const rules = doc.elements ?? [];
  const ruleFor = (t: ElementTarget) => rules.find((r) => r.target === t);
  const setRule = (t: ElementTarget, r: ElementRule | undefined) => {
    const others = rules.filter((x) => x.target !== t);
    const next = r ? [...others, r].sort((a, b) => ELEMENT_TARGETS.indexOf(a.target) - ELEMENT_TARGETS.indexOf(b.target)) : others;
    update({ elements: next.length ? next : undefined });
  };

  return (
    <div className="space-y-4">
      <input type="hidden" name={name} value={JSON.stringify(doc)} />

      <Section title="Accent colour">
        <Toggle label="Give the site an accent colour (CSS variable --theme-accent)" checked={doc.accent !== undefined} onChange={(on) => update({ accent: on ? accent : undefined })} />
        {doc.accent !== undefined && <ColorInput label="Accent" value={doc.accent} onChange={(v) => update({ accent: v })} />}
      </Section>

      <Section title="Banner">
        <Toggle
          label="Show a banner"
          checked={!!doc.banner}
          onChange={(on) =>
            update(
              on
                ? { banner: { text: "Our seasonal sale is on.", position: "bottom", background: accent, color: "#ffffff", ...(initialIcon ? { icon: initialIcon } : {}) } }
                : { banner: undefined, countdown: undefined },
            )
          }
        />
        {doc.banner && (
          <div className="space-y-3">
            <Field label="Text" hint={`Plain text, up to ${LIMITS.bannerText} characters. Shown exactly as typed.`}>
              <input className={inputClass} maxLength={LIMITS.bannerText} value={doc.banner.text} onChange={(e) => update({ banner: { ...doc.banner!, text: e.target.value } })} />
            </Field>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Field label="Position">
                <Select label="Position" value={doc.banner.position} options={["top", "bottom"] as const} onChange={(v) => update({ banner: { ...doc.banner!, position: v } })} />
              </Field>
              <ColorInput label="Background" value={doc.banner.background} onChange={(v) => update({ banner: { ...doc.banner!, background: v ?? "#000000" } })} />
              <ColorInput label="Text colour" value={doc.banner.color} onChange={(v) => update({ banner: { ...doc.banner!, color: v ?? "#ffffff" } })} />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Link address (optional)" hint="Must start with https:// or http://">
                <input
                  className={inputClass}
                  inputMode="url"
                  placeholder="https://shop.example.com/sale"
                  value={doc.banner.link?.url ?? ""}
                  onChange={(e) => {
                    const url = e.target.value;
                    const label = doc.banner!.link?.label ?? "";
                    update({ banner: { ...doc.banner!, link: url || label ? { url, label } : undefined } });
                  }}
                />
              </Field>
              <Field label="Link text">
                <input
                  className={inputClass}
                  maxLength={LIMITS.linkLabel}
                  placeholder="Shop the sale"
                  value={doc.banner.link?.label ?? ""}
                  onChange={(e) => {
                    const label = e.target.value;
                    const url = doc.banner!.link?.url ?? "";
                    update({ banner: { ...doc.banner!, link: url || label ? { url, label } : undefined } });
                  }}
                />
              </Field>
            </div>
            {initialIcon && (
              <Toggle label="Show the theme's icon" checked={!!doc.banner.icon} onChange={(on) => update({ banner: { ...doc.banner!, icon: on ? initialIcon : undefined } })} />
            )}
          </div>
        )}
      </Section>

      <Section title="Countdown">
        <Toggle
          label="Show a countdown in the banner"
          disabled={!doc.banner}
          checked={!!doc.countdown}
          onChange={(on) => update({ countdown: on ? { label: "Sale ends in", target: new Date(Date.now() + 7 * 86400000).toISOString() } : undefined })}
        />
        {doc.countdown && mounted && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Label" hint="Shown before the time left.">
              <input className={inputClass} maxLength={LIMITS.countdownLabel} value={doc.countdown.label} onChange={(e) => update({ countdown: { ...doc.countdown!, label: e.target.value } })} />
            </Field>
            <Field label="Counts down to" hint={`In your time zone (${timeZoneName()}). Saved as UTC.`}>
              <input
                type="datetime-local"
                className={inputClass}
                value={toLocalInput(doc.countdown.target)}
                onChange={(e) => {
                  const target = fromLocalInput(e.target.value);
                  if (target) update({ countdown: { ...doc.countdown!, target } });
                }}
              />
            </Field>
          </div>
        )}
      </Section>

      <Section title="Effect">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="Particles" hint="Never shown to visitors who prefer reduced motion.">
            <select
              className={inputClass}
              value={doc.particles?.kind ?? ""}
              onChange={(e) => {
                const kind = e.target.value as (typeof PARTICLE_KINDS)[number] | "";
                update({ particles: kind ? { kind, density: doc.particles?.density ?? "medium" } : undefined });
              }}
            >
              <option value="">none</option>
              {PARTICLE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </Field>
          {doc.particles && (
            <>
              <Field label="Amount">
                <Select label="Amount" value={doc.particles.density} options={DENSITIES} onChange={(v) => update({ particles: { ...doc.particles!, density: v } })} />
              </Field>
              <ColorInput
                optional
                label="Colour"
                value={doc.particles.color}
                onChange={(v) => {
                  const { color: _old, ...rest } = doc.particles!;
                  update({ particles: v ? { ...rest, color: v } : rest });
                }}
              />
            </>
          )}
        </div>
      </Section>

      <Section title="Site elements">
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
