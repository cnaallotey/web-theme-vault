"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";

/**
 * A labelled form field (Dec 12, from ui.tsx). The hint, an error and a
 * character count sit outside the label and are tied to the control with
 * aria-describedby, so screen readers read the label as the name and the rest
 * as its description, and aria-invalid marks a field with a problem.
 *
 * Inside the theme editor, `path` (like `banner.link.url`) picks up the
 * problem the theme check found there, from ProblemsContext. Errors wait until
 * the field has been left once, or its form was sent, so a field just added
 * is not marked wrong before anything was typed. Warnings show at once.
 */

/** Problems by path, from the theme editor. Empty everywhere else. */
export const ProblemsContext = createContext<ReadonlyMap<string, string>>(new Map());

export function Field({
  label,
  hint,
  children,
  path,
  error,
  warning,
  count,
  after,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  /** Where the theme check reports problems for this field. */
  path?: string;
  /** A problem found by the field itself, shown before any from `path`. */
  error?: string | null;
  /** Something worth knowing that does not stop saving, shown at once. */
  warning?: string | null;
  /** Characters used and allowed, shown as "12 of 140". */
  count?: { used: number; max: number };
  /** Shown under the field, outside its label: for buttons that belong to it. */
  after?: ReactNode;
}) {
  const id = useId();
  const problems = useContext(ProblemsContext);
  const ref = useRef<HTMLDivElement>(null);
  const [touched, setTouched] = useState(false);
  const found = error || (path ? problems.get(path) : undefined);
  const message = touched ? found : undefined;
  const errId = `${id}e`;
  const warnId = `${id}w`;
  const hintId = `${id}h`;
  const countId = `${id}c`;
  const near = count ? count.max - count.used <= Math.max(10, Math.round(count.max * 0.1)) : false;

  // Sending the form counts as having left every field.
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const sent = () => setTouched(true);
    form.addEventListener("submit", sent);
    return () => form.removeEventListener("submit", sent);
  }, []);

  useEffect(() => {
    const control = ref.current?.querySelector<HTMLElement>("label input:not([type=hidden]), label select, label textarea");
    if (!control) return;
    const ids = [message && errId, warning && warnId, hint && hintId, count && countId].filter(Boolean).join(" ");
    if (ids) control.setAttribute("aria-describedby", ids);
    else control.removeAttribute("aria-describedby");
    if (message) control.setAttribute("aria-invalid", "true");
    else control.removeAttribute("aria-invalid");
  });

  return (
    <div className="a-field" ref={ref} data-path={path} data-invalid={message ? "" : undefined} onBlur={() => setTouched(true)}>
      <label className="a-field-label">
        <span className="a-label">{label}</span>
        {children}
      </label>
      {message && (
        <span id={errId} className="a-field-error">
          {message}
        </span>
      )}
      {warning && (
        <span id={warnId} className="a-field-warning">
          {warning}
        </span>
      )}
      {hint && (
        <span id={hintId} className="a-hint">
          {hint}
        </span>
      )}
      {count && (
        <span id={countId} className="a-count" data-near={near || undefined}>
          {count.used} of {count.max} characters
        </span>
      )}
      {after}
    </div>
  );
}
