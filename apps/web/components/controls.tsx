"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Field } from "./Field";
import { inputClass } from "./ui";

/** Small form controls shared by the theme and ornament editors. */

/** The account's brand colours, offered as one-click swatches under every colour input. */
export const PaletteContext = createContext<string[]>([]);

export { parseHex, toHex6 } from "../lib/client/colour-code";
import { parseHex, toHex6 } from "../lib/client/colour-code";

export function Toggle({ label, checked, onChange, disabled, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; hint?: string }) {
  const hintId = useId();
  return (
    <div className="a-toggle-wrap">
      <label className="a-toggle" data-disabled={disabled || undefined}>
        <input
          type="checkbox"
          role="switch"
          className="a-switch"
          checked={checked}
          disabled={disabled}
          aria-describedby={hint ? hintId : undefined}
          onChange={(e) => onChange(e.target.checked)}
        />
        {label}
      </label>
      {hint && (
        <span id={hintId} className="a-hint a-toggle-hint">
          {hint}
        </span>
      )}
    </div>
  );
}

/**
 * A colour: the browser's picker, a box to type or paste the code (the picker
 * is hard to use with a keyboard or screen reader in some browsers), and the
 * account's brand colours. `optional` adds a switch to leave it unset.
 */
export function ColorInput({ label, value, onChange, optional, path }: { label: string; value?: string; onChange: (v?: string) => void; optional?: boolean; path?: string }) {
  const on = value !== undefined;
  const palette = useContext(PaletteContext);
  const current = toHex6(value);
  const [draft, setDraft] = useState<string | null>(null);
  const bad = draft !== null && parseHex(draft) === null;
  return (
    <div className="a-colour" role="group" aria-label={label} data-path={path}>
      {optional ? (
        <label className="a-colour-label">
          <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked ? (palette[0] ?? "#000000") : undefined)} />
          {label}
        </label>
      ) : (
        <span className="a-colour-label">{label}</span>
      )}
      <div className="a-colour-row">
        <input type="color" aria-label={`${label}: pick`} disabled={!on} value={current} onChange={(e) => onChange(e.target.value)} className="a-colour-input" />
        <input
          type="text"
          className="a-colour-code"
          aria-label={`${label}: colour code`}
          aria-invalid={bad || undefined}
          disabled={!on}
          spellCheck={false}
          autoCapitalize="off"
          maxLength={7}
          value={on ? (draft ?? current) : ""}
          placeholder={on ? undefined : "not set"}
          onChange={(e) => {
            setDraft(e.target.value);
            const hex = parseHex(e.target.value);
            if (hex && e.target.value.replace(/^#/, "").length === 6) onChange(hex);
          }}
          onBlur={() => {
            if (draft === null) return;
            const hex = parseHex(draft);
            if (hex) onChange(hex);
            setDraft(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              (e.target as HTMLInputElement).blur();
            }
          }}
        />
      </div>
      {bad && <span className="a-field-error">Type a colour code like #c62828.</span>}
      {on && palette.length > 0 && (
        <div className="a-swatches" role="group" aria-label={`Brand colours for ${label}`}>
          {palette.map((c) => (
            <button
              key={c}
              type="button"
              title={c}
              aria-label={`Use ${c}`}
              aria-pressed={toHex6(c) === current}
              onClick={() => onChange(c)}
              className="a-swatch"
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
          {o.replaceAll("-", " ")}
        </option>
      ))}
    </select>
  );
}

/**
 * One part of the editor. `aside` sits on the top edge, opposite the title
 * (each section's reset button); `flags` says how many problems and
 * readability warnings it has, so they can be found from the section list.
 */
export function Section({ title, children, aside, id, flags }: { title: string; children: ReactNode; aside?: ReactNode; id?: string; flags?: { problems: number; warnings: number } }) {
  return (
    <fieldset className="a-section" id={id} tabIndex={-1}>
      <legend className="a-tape">
        {title}
        {flags && flags.problems > 0 && <span className="a-flag a-flag-bad">{flags.problems === 1 ? "1 to fix" : `${flags.problems} to fix`}</span>}
        {flags && flags.warnings > 0 && <span className="a-flag a-flag-warn">{flags.warnings === 1 ? "1 hard to read" : `${flags.warnings} hard to read`}</span>}
      </legend>
      {aside && <div className="a-section-aside">{aside}</div>}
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

/** `label` names the button for screen readers when its text alone is not enough, like "Remove message 2". */
export function TextButton({ children, onClick, disabled, danger, label, focusKey }: { children: ReactNode; onClick: () => void; disabled?: boolean; danger?: boolean; label?: string; focusKey?: string }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} aria-label={label} data-focus={focusKey} className={`a-textbtn ${danger ? "a-textbtn-danger" : ""}`}>
      {children}
    </button>
  );
}

/**
 * Moves keyboard focus after a list changes: to the new item after adding,
 * and to the list's add button after removing, so focus is never lost to the
 * top of the page. Elements to focus carry `data-focus="key"`.
 */
export function useFocusAfterChange() {
  const root = useRef<HTMLDivElement>(null);
  const next = useRef<string | null>(null);
  useEffect(() => {
    if (!next.current) return;
    const key = next.current;
    next.current = null;
    const el = root.current?.querySelector<HTMLElement>(`[data-focus="${key}"]`);
    if (el && !(el as HTMLButtonElement).disabled) el.focus();
    else root.current?.querySelector<HTMLElement>("[data-focus-fallback]")?.focus();
  });
  return { root, focusNext: (key: string) => (next.current = key) };
}

/**
 * A web address. Addresses typed without https:// get it added when the field
 * is left, since the theme only takes full addresses.
 */
export function UrlInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <input
      className={inputClass}
      inputMode="url"
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={(e) => {
        const v = e.target.value.trim();
        if (v && !/^[a-z][a-z0-9+.-]*:/i.test(v) && /^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(v)) onChange(`https://${v}`);
        else if (v !== e.target.value) onChange(v);
      }}
    />
  );
}

/** Sets `key` on a copy of `obj`, or removes it when `value` is undefined, so optional fields never linger as undefined. */
export function withField<T extends object, K extends keyof T>(obj: T, key: K, value: T[K] | undefined): T {
  const next = { ...obj };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return next;
}

/**
 * A whole number in a range. What is typed stays in the box until it is a
 * number, so clearing it to type another never saves 0 by accident. With
 * `optional`, an empty box means "not set"; otherwise it asks for a number.
 * Numbers out of range are kept and marked, so the owner sees what to change.
 */
export function NumberField({
  label,
  value,
  min,
  max,
  onChange,
  optional,
  hint,
  path,
  placeholder,
  unit,
}: {
  label: string;
  value: number | undefined;
  min: number;
  max: number;
  onChange: (v: number | undefined) => void;
  optional?: boolean;
  hint?: string;
  path?: string;
  placeholder?: string;
  /** A select beside the box, such as px or %. */
  unit?: ReactNode;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? (value === undefined ? "" : String(value));
  const n = Number(text);
  const local =
    text.trim() === ""
      ? optional
        ? null
        : `Enter a number from ${min} to ${max}.`
      : !Number.isInteger(n) || n < min || n > max
        ? `Use a whole number from ${min} to ${max}.`
        : null;
  const input = (
    <input
      type="number"
      inputMode="numeric"
      className={inputClass}
      min={min}
      max={max}
      step={1}
      value={text}
      placeholder={placeholder}
      onChange={(e) => {
        const v = e.target.value;
        setDraft(v);
        if (v.trim() === "") {
          if (optional) onChange(undefined);
          return;
        }
        const num = Number(v);
        if (Number.isFinite(num)) onChange(num);
      }}
      onBlur={() => {
        if (draft !== null && (draft.trim() !== "" || optional)) setDraft(null);
      }}
    />
  );
  return (
    <Field label={label} hint={hint ?? `${min} to ${max}.`} path={path} error={local}>
      {unit ? (
        <div className="flex gap-2">
          {input}
          {unit}
        </div>
      ) : (
        input
      )}
    </Field>
  );
}
