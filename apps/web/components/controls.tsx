"use client";

import { createContext, useContext, type ReactNode } from "react";
import { inputClass } from "./ui";

/** Small form controls shared by the theme and ornament editors. */

/** The account's brand colours, offered as one-click swatches under every colour input. */
export const PaletteContext = createContext<string[]>([]);

/** <input type=color> only takes #rrggbb. */
export function toHex6(c: string | undefined, fallback = "#000000"): string {
  if (!c) return fallback;
  if (/^#[0-9a-f]{3,4}$/i.test(c)) return `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}`.toLowerCase();
  return c.slice(0, 7).toLowerCase();
}

export function Toggle({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={`flex items-center gap-2 text-sm font-medium ${disabled ? "text-slate-400" : "text-slate-800"}`}>
      <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function ColorInput({ label, value, onChange, optional }: { label: string; value?: string; onChange: (v?: string) => void; optional?: boolean }) {
  const on = value !== undefined;
  const palette = useContext(PaletteContext);
  const current = toHex6(value);
  return (
    <div className="space-y-1">
      <span className="flex items-center gap-2 text-xs font-medium text-slate-600">
        {optional && <input type="checkbox" aria-label={`Set ${label}`} checked={on} onChange={(e) => onChange(e.target.checked ? (palette[0] ?? "#000000") : undefined)} />}
        {label}
      </span>
      <input
        type="color"
        aria-label={label}
        disabled={!on}
        value={current}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full cursor-pointer rounded border border-slate-300 bg-white disabled:cursor-not-allowed disabled:opacity-40"
      />
      {on && palette.length > 0 && (
        <div className="flex flex-wrap gap-1" role="group" aria-label={`Brand colours for ${label}`}>
          {palette.map((c) => (
            <button
              key={c}
              type="button"
              title={c}
              aria-label={`Use ${c}`}
              aria-pressed={toHex6(c) === current}
              onClick={() => onChange(c)}
              className="h-4 w-4 rounded-full border border-slate-300 aria-pressed:ring-2 aria-pressed:ring-slate-900 aria-pressed:ring-offset-1"
              style={{ background: c }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function Select<T extends string>({ value, options, onChange, label }: { value: T; options: readonly T[]; onChange: (v: T) => void; label: string }) {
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

/** `aside` sits on the top edge, opposite the title: used for each section's reset button. */
export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <fieldset className="relative space-y-3 rounded-lg border border-slate-200 p-4">
      <legend className="px-1 text-sm font-semibold text-slate-900">{title}</legend>
      {aside && <div className="absolute -top-3 right-3 bg-white px-1">{aside}</div>}
      {children}
    </fieldset>
  );
}

/** A select whose options carry their own labels: [value, label]. */
export function Choice<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) {
  return (
    <select aria-label={label} className={inputClass} value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map(([v, text]) => (
        <option key={v} value={v}>
          {text}
        </option>
      ))}
    </select>
  );
}

export function TextButton({ children, onClick, disabled, danger }: { children: ReactNode; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`text-sm font-medium underline disabled:opacity-40 ${danger ? "text-red-700" : "text-slate-800"}`}
    >
      {children}
    </button>
  );
}

/** Sets `key` on a copy of `obj`, or removes it when `value` is undefined, so optional fields never linger as undefined. */
export function withField<T extends object, K extends keyof T>(obj: T, key: K, value: T[K] | undefined): T {
  const next = { ...obj };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return next;
}
