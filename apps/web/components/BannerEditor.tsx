"use client";

import { LIMITS, type Banner, type Countdown, type ThemeDocument } from "@theme/shared";
import type { ReactNode } from "react";
import { fromLocalInput, timeZoneName, toLocalInput } from "../lib/client/time";
import { Choice, ColorInput, Section, TextButton, Toggle, withField } from "./controls";
import { Field, inputClass } from "./ui";

/** The banner and countdown sections of the theme editor. */

type Update = (patch: Partial<ThemeDocument>) => void;

const SIZE_OPTIONS = [
  ["small", "Small"],
  ["medium", "Medium"],
  ["large", "Large"],
] as const;

const ALIGN_OPTIONS = [
  ["center", "Centred"],
  ["left", "Left"],
] as const;

const STYLE_OPTIONS = [
  ["plain", "Plain text: 3d 04h 05m"],
  ["boxes", "Boxes, one for each unit"],
] as const;

const UNIT_OPTIONS = [
  ["seconds", "Seconds"],
  ["minutes", "Minutes"],
  ["hours", "Hours"],
  ["days", "Days"],
] as const;

const END_OPTIONS = [
  ["hide", "Hide the countdown"],
  ["text", "Show a message instead"],
  ["banner", "Remove the banner"],
] as const;

export function BannerSection({ doc, update, accent, initialIcon, aside }: { doc: ThemeDocument; update: Update; accent: string; initialIcon?: string; aside?: ReactNode }) {
  const banner = doc.banner;
  const set = <K extends keyof Banner>(key: K, value: Banner[K] | undefined) => update({ banner: withField(banner!, key, value) });
  const messages = banner?.messages ?? [];
  const setMessages = (list: string[]) => set("messages", list.length ? list : undefined);

  const toggle = (on: boolean) => {
    if (on) {
      update({ banner: { text: "Our seasonal sale is on.", position: "bottom", background: accent, color: "#ffffff", ...(initialIcon ? { icon: initialIcon } : {}) } });
      return;
    }
    // An effect that falls inside the banner has nowhere to go without one.
    const particles = doc.particles?.area === "banner" ? withField(doc.particles, "area", undefined) : doc.particles;
    update({ banner: undefined, countdown: undefined, particles });
  };

  return (
    <Section title="Banner" aside={aside}>
      <Toggle label="Show a banner" checked={!!banner} onChange={toggle} />
      {banner && (
        <div className="space-y-3">
          <Field label="Text" hint={`Plain text, up to ${LIMITS.bannerText} characters. Shown exactly as typed.`}>
            <input className={inputClass} maxLength={LIMITS.bannerText} value={banner.text} onChange={(e) => set("text", e.target.value)} />
          </Field>

          {messages.map((m, i) => (
            <Field key={i} label={`Message ${i + 2}`}>
              <div className="flex items-center gap-3">
                <input
                  className={inputClass}
                  maxLength={LIMITS.bannerText}
                  value={m}
                  onChange={(e) => setMessages(messages.map((x, j) => (j === i ? e.target.value : x)))}
                />
                <TextButton danger onClick={() => setMessages(messages.filter((_, j) => j !== i))}>
                  Remove
                </TextButton>
              </div>
            </Field>
          ))}
          <div className="space-y-1">
            <TextButton disabled={messages.length >= LIMITS.bannerMessages} onClick={() => setMessages([...messages, ""])}>
              Add a message
            </TextButton>
            <p className="text-xs text-slate-500">
              Messages take turns every 6 seconds and wait while a visitor points at the banner. Visitors who prefer reduced motion see only the first.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="Position">
              <Choice
                label="Position"
                value={banner.position}
                options={[
                  ["top", "Top"],
                  ["bottom", "Bottom"],
                ]}
                onChange={(v) => update({ banner: withField({ ...banner, position: v }, "scrolls", v === "top" ? banner.scrolls : undefined) })}
              />
            </Field>
            <Field label="Size">
              <Choice label="Size" value={banner.size ?? "medium"} options={SIZE_OPTIONS} onChange={(v) => set("size", v === "medium" ? undefined : v)} />
            </Field>
            <Field label="Alignment">
              <Choice label="Alignment" value={banner.align ?? "center"} options={ALIGN_OPTIONS} onChange={(v) => set("align", v === "center" ? undefined : v)} />
            </Field>
            <ColorInput label="Background" value={banner.background} onChange={(v) => set("background", v ?? "#000000")} />
            <ColorInput optional label="Fade to (gradient)" value={banner.background2} onChange={(v) => set("background2", v)} />
            <ColorInput label="Text colour" value={banner.color} onChange={(v) => set("color", v ?? "#ffffff")} />
            <ColorInput optional label="Edge line" value={banner.borderColor} onChange={(v) => set("borderColor", v)} />
          </div>
          {banner.position === "top" && (
            <Toggle label="Scroll away with the page instead of staying pinned" checked={!!banner.scrolls} onChange={(on) => set("scrolls", on || undefined)} />
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Link address (optional)" hint="Must start with https:// or http://">
              <input
                className={inputClass}
                inputMode="url"
                placeholder="https://shop.example.com/sale"
                value={banner.link?.url ?? ""}
                onChange={(e) => {
                  const url = e.target.value;
                  const label = banner.link?.label ?? "";
                  set("link", url || label ? { url, label } : undefined);
                }}
              />
            </Field>
            <Field label="Link text">
              <input
                className={inputClass}
                maxLength={LIMITS.linkLabel}
                placeholder="Shop the sale"
                value={banner.link?.label ?? ""}
                onChange={(e) => {
                  const label = e.target.value;
                  const url = banner.link?.url ?? "";
                  set("link", url || label ? { url, label } : undefined);
                }}
              />
            </Field>
          </div>
          {initialIcon && <Toggle label="Show the theme's icon" checked={!!banner.icon} onChange={(on) => set("icon", on ? initialIcon : undefined)} />}
        </div>
      )}
    </Section>
  );
}

export function CountdownSection({ doc, update, mounted, aside }: { doc: ThemeDocument; update: Update; mounted: boolean; aside?: ReactNode }) {
  const cd = doc.countdown;
  const set = <K extends keyof Countdown>(key: K, value: Countdown[K] | undefined) => update({ countdown: withField(cd!, key, value) });
  return (
    <Section title="Countdown" aside={aside}>
      <Toggle
        label="Show a countdown in the banner"
        disabled={!doc.banner}
        checked={!!cd}
        onChange={(on) => update({ countdown: on ? { label: "Sale ends in", target: new Date(Date.now() + 7 * 86400000).toISOString() } : undefined })}
      />
      {cd && mounted && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Label" hint="Shown before the time left.">
              <input className={inputClass} maxLength={LIMITS.countdownLabel} value={cd.label} onChange={(e) => set("label", e.target.value)} />
            </Field>
            <Field label="Counts down to" hint={`In your time zone (${timeZoneName()}). Saved as UTC.`}>
              <input
                type="datetime-local"
                className={inputClass}
                value={toLocalInput(cd.target)}
                onChange={(e) => {
                  const target = fromLocalInput(e.target.value);
                  if (target) set("target", target);
                }}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Style">
              <Choice label="Style" value={cd.style ?? "plain"} options={STYLE_OPTIONS} onChange={(v) => set("style", v === "plain" ? undefined : v)} />
            </Field>
            <Field label="Show down to" hint="Larger units round up.">
              <Choice label="Show down to" value={cd.units ?? "seconds"} options={UNIT_OPTIONS} onChange={(v) => set("units", v === "seconds" ? undefined : v)} />
            </Field>
            <Field label="At zero">
              <Choice
                label="At zero"
                value={cd.end ?? "hide"}
                options={END_OPTIONS}
                onChange={(v) => update({ countdown: withField(withField(cd, "end", v === "hide" ? undefined : v), "endText", v === "text" ? (cd.endText ?? "The sale has ended") : undefined) })}
              />
            </Field>
          </div>
          {cd.end === "text" && (
            <Field label="Message at zero" hint="Takes the countdown's place in the banner.">
              <input className={inputClass} maxLength={LIMITS.countdownLabel} value={cd.endText ?? ""} onChange={(e) => set("endText", e.target.value)} />
            </Field>
          )}
        </div>
      )}
    </Section>
  );
}
