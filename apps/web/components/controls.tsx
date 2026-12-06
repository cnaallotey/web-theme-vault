"use client";

import type { ReactNode } from "react";
import { inputClass } from "./ui";

/** Small form controls shared by the theme and ornament editors. */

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

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-3 rounded-lg border border-slate-200 p-4">
      <legend className="px-1 text-sm font-semibold text-slate-900">{title}</legend>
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
