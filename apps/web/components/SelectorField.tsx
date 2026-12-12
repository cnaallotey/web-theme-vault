"use client";

import { ORNAMENT_LIMITS, isCustomSelector } from "@theme/shared";
import { PickButton } from "./Pick";
import { Field, inputClass } from "./ui";

/** Says what is wrong with a typed selector in plain words, or nothing when it is fine. */
export function selectorProblem(sel: string): string | null {
  if (isCustomSelector(sel as unknown)) return null;
  if (!sel.trim()) return "Type the ID or class of the element, like #hero-logo or .add-to-cart, or pick it on your site.";
  if (!/^[#.]/.test(sel)) return "Start with # for an ID or . for a class.";
  if (/\s/.test(sel)) return "Use one ID or class with no spaces. To need two classes on the same element, join them: .btn.primary";
  if (sel.length > ORNAMENT_LIMITS.selector) return `Keep it to ${ORNAMENT_LIMITS.selector} characters.`;
  return "Use only letters, digits, - and _, and do not start a name with a digit.";
}

/** The owner's own element: an ID or class, typed and checked as they type, or picked on their site. */
export function SelectorField({ value, onChange, hint, path }: { value: string; onChange: (v: string) => void; hint: string; path?: string }) {
  const problem = selectorProblem(value);
  return (
    <div className="space-y-2 sm:col-span-2">
      <Field label="ID or class" hint={hint} path={path} error={problem}>
        <input
          className={`${inputClass} font-mono`}
          value={value}
          maxLength={ORNAMENT_LIMITS.selector}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          placeholder="#hero-logo or .add-to-cart"
          onChange={(e) => onChange(e.target.value.trim())}
        />
      </Field>
      <PickButton onPick={onChange} />
    </div>
  );
}
