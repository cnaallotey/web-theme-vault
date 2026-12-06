"use client";

import { FONT_IDS, FONTS, LIMITS, fontFaceCss, fontFamily, type FontId, type Popup, type Promo, type ThemeDocument } from "@theme/shared";
import type { ReactNode } from "react";
import { Choice, ColorInput, Section, Toggle, withField } from "./controls";
import { Field, inputClass } from "./ui";

/**
 * The popup section of the theme editor, plus two pieces the banner shares:
 * the promo code fields and the font picker.
 */

type Update = (patch: Partial<ThemeDocument>) => void;

/** Declares every web font from the delivery origin, so the editor can show samples. Browsers fetch only the ones shown. */
export function FontFaces({ base }: { base?: string }) {
  return base ? <style>{fontFaceCss(base, FONT_IDS)}</style> : null;
}

/** A font choice with a sample line in that font. Empty means the default. */
export function FontField({ label = "Font", value, onChange, sample, defaultLabel = "site default" }: { label?: string; value?: FontId; onChange: (v?: FontId) => void; sample?: string; defaultLabel?: string }) {
  return (
    <Field label={label}>
      <select className={inputClass} value={value ?? ""} onChange={(e) => onChange((e.target.value || undefined) as FontId | undefined)}>
        <option value="">{defaultLabel}</option>
        {FONT_IDS.map((id) => (
          <option key={id} value={id} style={{ fontFamily: fontFamily(id) }}>
            {FONTS[id].name}
          </option>
        ))}
      </select>
      {value && (
        <span className="block truncate text-base text-slate-700" style={{ fontFamily: fontFamily(value) }} aria-hidden>
          {sample ?? "Holiday sale: 20% off everything"}
        </span>
      )}
    </Field>
  );
}

/** A discount code visitors can copy. The platform only shows it: the shop creates and checks codes. */
export function PromoFields({ value, onChange }: { value?: Promo; onChange: (v?: Promo) => void }) {
  const code = value?.code ?? "";
  const bad = code !== "" && !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(code);
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Field label="Promo code (optional)" hint="Visitors copy it with one click. Create the code in your shop first: this only shows it.">
        <input
          className={`${inputClass} font-mono uppercase`}
          maxLength={LIMITS.promoCode}
          placeholder="XMAS20"
          spellCheck={false}
          autoCapitalize="characters"
          value={code}
          aria-invalid={bad}
          onChange={(e) => {
            const next = e.target.value.trim().toUpperCase();
            onChange(next ? { ...value, code: next } : undefined);
          }}
        />
        {bad && <span className="block text-xs text-red-700">Use only letters, digits, - and _, starting with a letter or digit.</span>}
      </Field>
      {value && (
        <Field label="Words before the code">
          <input
            className={inputClass}
            maxLength={LIMITS.promoLabel}
            placeholder="Use code"
            value={value.label ?? ""}
            onChange={(e) => onChange(withField(value, "label", e.target.value || undefined))}
          />
        </Field>
      )}
    </div>
  );
}

const TRIGGER_OPTIONS = [
  ["time", "After some time on the page"],
  ["scroll", "After scrolling down the page"],
  ["exit", "When the pointer heads out of the window"],
] as const;

const FREQUENCY_OPTIONS = [
  ["once", "Once per visitor"],
  ["session", "Once per visit"],
  ["always", "On every page"],
] as const;

const POSITION_OPTIONS = [
  ["center", "Middle of the screen"],
  ["bottom-right", "Bottom right corner"],
  ["bottom-left", "Bottom left corner"],
  ["bottom", "Bottom edge"],
] as const;

const SIZE_OPTIONS = [
  ["small", "Small"],
  ["medium", "Medium"],
  ["large", "Large"],
] as const;

const PATTERN_OPTIONS = [
  ["none", "None"],
  ["stripes", "Stripes"],
  ["dots", "Dots"],
  ["snow", "Snow"],
  ["checks", "Checks"],
  ["zigzag", "Zigzag"],
] as const;

const DEVICE_OPTIONS = [
  ["all", "Every screen"],
  ["desktop", "Larger screens only"],
  ["mobile", "Phones only"],
] as const;

export function PopupSection({ doc, update, accent, initialIcon, aside }: { doc: ThemeDocument; update: Update; accent: string; initialIcon?: string; aside?: ReactNode }) {
  const p = doc.popup;
  const set = <K extends keyof Popup>(key: K, value: Popup[K] | undefined) => update({ popup: withField(p!, key, value) });
  const toggle = (on: boolean) =>
    update({
      popup: on
        ? { title: "Our holiday sale is on", text: "Take 20% off everything until Sunday.", trigger: "time", delay: 5, position: "center", overlay: true, background: "#ffffff", color: "#0f172a", buttonBackground: accent, buttonColor: "#ffffff" }
        : undefined,
    });
  const number = (key: "delay" | "scroll", min: number, max: number, placeholder: string, label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      <input
        type="number"
        min={min}
        max={max}
        step={1}
        className={inputClass}
        placeholder={placeholder}
        value={p?.[key] ?? ""}
        onChange={(e) => set(key, e.target.value === "" ? undefined : Number(e.target.value))}
      />
    </Field>
  );

  return (
    <Section title="Popup" aside={aside}>
      <Toggle label="Show a popup" checked={!!p} onChange={toggle} />
      {p && (
        <div className="space-y-3">
          <Field label="Title" hint="Plain text, shown exactly as typed.">
            <input className={inputClass} maxLength={LIMITS.popupTitle} value={p.title} onChange={(e) => set("title", e.target.value)} />
          </Field>
          <Field label="Text (optional)">
            <textarea className={inputClass} rows={2} maxLength={LIMITS.popupText} value={p.text ?? ""} onChange={(e) => set("text", e.target.value || undefined)} />
          </Field>
          <PromoFields value={p.promo} onChange={(v) => set("promo", v)} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Button address (optional)" hint="Must start with https:// or http://">
              <input
                className={inputClass}
                inputMode="url"
                placeholder="https://shop.example.com/sale"
                value={p.link?.url ?? ""}
                onChange={(e) => {
                  const url = e.target.value;
                  const label = p.link?.label ?? "";
                  set("link", url || label ? { url, label } : undefined);
                }}
              />
            </Field>
            <Field label="Button text">
              <input
                className={inputClass}
                maxLength={LIMITS.linkLabel}
                placeholder="Shop the sale"
                value={p.link?.label ?? ""}
                onChange={(e) => {
                  const label = e.target.value;
                  const url = p.link?.url ?? "";
                  set("link", url || label ? { url, label } : undefined);
                }}
              />
            </Field>
          </div>
          {p.link && <Toggle label="Open the button's link in a new tab" checked={!!p.newTab} onChange={(on) => set("newTab", on || undefined)} />}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="Opens">
              <Choice
                label="Opens"
                value={p.trigger}
                options={TRIGGER_OPTIONS}
                onChange={(v) => update({ popup: withField(withField({ ...p, trigger: v }, "scroll", v === "scroll" ? p.scroll : undefined), "delay", v === "scroll" ? undefined : p.delay) })}
              />
            </Field>
            {p.trigger === "time" && number("delay", 0, LIMITS.popupDelay, "5", "After (seconds)")}
            {p.trigger === "scroll" && number("scroll", LIMITS.popupScroll[0], LIMITS.popupScroll[1], "50", "After (% of the page)")}
            {p.trigger === "exit" && number("delay", 0, LIMITS.popupDelay, "20", "On phones, after (seconds)", "Phones have no pointer to leave with.")}
            <Field label="How often" hint="Remembered in the visitor's browser only.">
              <Choice label="How often" value={p.frequency ?? "once"} options={FREQUENCY_OPTIONS} onChange={(v) => set("frequency", v === "once" ? undefined : v)} />
            </Field>
            <Field label="Where">
              <Choice
                label="Where"
                value={p.position}
                options={POSITION_OPTIONS}
                onChange={(v) => update({ popup: withField({ ...p, position: v }, "overlay", v === "center" ? p.overlay : undefined) })}
              />
            </Field>
            <Field label="Size">
              <Choice label="Size" value={p.size ?? "medium"} options={SIZE_OPTIONS} onChange={(v) => set("size", v === "medium" ? undefined : v)} />
            </Field>
            <Field label="Pattern">
              <Choice label="Pattern" value={p.pattern ?? "none"} options={PATTERN_OPTIONS} onChange={(v) => set("pattern", v === "none" ? undefined : v)} />
            </Field>
            <Field label="Show on">
              <Choice label="Show on" value={p.devices ?? "all"} options={DEVICE_OPTIONS} onChange={(v) => set("devices", v === "all" ? undefined : v)} />
            </Field>
            <FontField value={p.font} onChange={(v) => set("font", v)} defaultLabel="System" sample={p.title} />
            <ColorInput label="Background" value={p.background} onChange={(v) => set("background", v ?? "#ffffff")} />
            <ColorInput label="Text colour" value={p.color} onChange={(v) => set("color", v ?? "#0f172a")} />
            <ColorInput optional label="Button colour" value={p.buttonBackground} onChange={(v) => set("buttonBackground", v)} />
            <ColorInput optional label="Button text" value={p.buttonColor} onChange={(v) => set("buttonColor", v)} />
          </div>
          {p.position === "center" && (
            <Toggle label="Dim the page behind it (visitors must close it to carry on)" checked={!!p.overlay} onChange={(on) => set("overlay", on || undefined)} />
          )}
          {initialIcon && <Toggle label="Show the theme's icon" checked={!!p.icon} onChange={(on) => set("icon", on ? initialIcon : undefined)} />}
          <p className="text-xs text-slate-500">
            Visitors can always close it, with its button or the Escape key. In the preview it shows every time, however often you choose here.
          </p>
        </div>
      )}
    </Section>
  );
}
