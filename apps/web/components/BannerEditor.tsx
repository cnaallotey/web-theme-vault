"use client";

import { LIMITS, type Banner, type Countdown, type ThemeDocument } from "@theme/shared";
import type { ReactNode } from "react";
import { fromLocalInput, timeZoneName, toLocalInput } from "../lib/client/time";
import { Choice, ColorInput, TextButton, Toggle, UrlInput, useFocusAfterChange, withField } from "./controls";
import { EditorSection, ReadabilityNotes, SectionProblems } from "./EditorStatus";
import { BannerSketch } from "./ThemeSketch";
import { FontField, PromoFields } from "./PopupEditor";
import { IconField } from "./Uploads";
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

const PATTERN_OPTIONS = [
  ["none", "None"],
  ["stripes", "Stripes"],
  ["dots", "Dots"],
  ["snow", "Snow"],
  ["checks", "Checks"],
  ["zigzag", "Zigzag"],
] as const;

const LAYOUT_OPTIONS = [
  ["full", "Full width"],
  ["floating", "Floating card"],
] as const;

const SHADOW_OPTIONS = [
  ["none", "None"],
  ["soft", "Soft"],
  ["strong", "Strong"],
] as const;

const ENTRANCE_OPTIONS = [
  ["none", "Already there"],
  ["slide", "Slides in"],
  ["fade", "Fades in"],
] as const;

const DEVICE_OPTIONS = [
  ["all", "Every screen"],
  ["desktop", "Larger screens only"],
  ["mobile", "Phones only"],
] as const;

const LINK_STYLE_OPTIONS = [
  ["text", "Underlined text"],
  ["button", "A button"],
] as const;

const LABEL_OPTIONS = [
  ["short", "Short: 3d 04h"],
  ["long", "Words: 3 days 4 hours"],
] as const;

/** A whole-seconds field: empty means the default. */
function Seconds({ label, hint, value, min, max, placeholder, onChange, path }: { label: string; hint?: string; value?: number; min: number; max: number; placeholder: string; onChange: (v?: number) => void; path?: string }) {
  return (
    <Field label={label} hint={hint ?? `${min} to ${max}.`} path={path}>
      <input
        type="number"
        min={min}
        max={max}
        step={1}
        className={inputClass}
        placeholder={placeholder}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
      />
    </Field>
  );
}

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
  const { root, focusNext } = useFocusAfterChange();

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
    <EditorSection id="banner" title="Banner" aside={aside}>
      <Toggle label="Show a banner" checked={!!banner} onChange={toggle} />
      {banner && (
        <div className="space-y-3" ref={root}>
          <BannerSketch doc={doc} />
          <ReadabilityNotes section="banner" />
          <Field
            label="Text"
            hint="Plain text, shown exactly as typed."
            path="banner.text"
            error={banner.text.trim() ? null : "Write the banner text."}
            count={{ used: banner.text.length, max: LIMITS.bannerText }}
          >
            <input className={inputClass} maxLength={LIMITS.bannerText} value={banner.text} onChange={(e) => set("text", e.target.value)} />
          </Field>

          {messages.map((m, i) => (
            <Field
              key={i}
              label={`Message ${i + 2}`}
              error={m.trim() ? null : "Write this message or remove it."}
              count={{ used: m.length, max: LIMITS.bannerText }}
              after={
                <TextButton danger label={`Remove message ${i + 2}`} onClick={() => {
                  focusNext("add-message");
                  setMessages(messages.filter((_, j) => j !== i));
                }}>
                  Remove
                </TextButton>
              }
            >
              <input
                className={inputClass}
                maxLength={LIMITS.bannerText}
                value={m}
                data-focus={`message-${i}`}
                onChange={(e) => setMessages(messages.map((x, j) => (j === i ? e.target.value : x)))}
              />
            </Field>
          ))}
          <SectionProblems section="banner" paths={["banner.messages"]} />
          <div className="space-y-1">
            <TextButton
              focusKey="add-message"
              disabled={messages.length >= LIMITS.bannerMessages}
              onClick={() => {
                focusNext(`message-${messages.length}`);
                setMessages([...messages, ""]);
              }}
            >
              Add a message
            </TextButton>
            {messages.length >= LIMITS.bannerMessages && <p className="text-xs text-slate-500">Up to {LIMITS.bannerMessages} messages.</p>}
            <p className="text-xs text-slate-500">
              Messages take turns and wait while a visitor points at the banner. Visitors who prefer reduced motion see only the first.
            </p>
          </div>
          <Toggle
            label="Run the text across the banner like a ticker"
            checked={!!banner.ticker}
            onChange={(on) => update({ banner: withField(withField(banner, "ticker", on || undefined), "messageSeconds", on ? undefined : banner.messageSeconds) })}
          />
          {banner.ticker && <p className="text-xs text-slate-500">All messages run in a row and stop while pointed at. Still for reduced motion.</p>}
          {messages.length > 0 && !banner.ticker && (
            <Seconds
              label="Seconds per message"
              value={banner.messageSeconds}
              min={LIMITS.messageSeconds[0]}
              max={LIMITS.messageSeconds[1]}
              placeholder="6"
              path="banner.messageSeconds"
              onChange={(v) => set("messageSeconds", v)}
            />
          )}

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
            <Field label="Pattern">
              <Choice label="Pattern" value={banner.pattern ?? "none"} options={PATTERN_OPTIONS} onChange={(v) => set("pattern", v === "none" ? undefined : v)} />
            </Field>
            <Field label="Shape">
              <Choice label="Shape" value={banner.layout ?? "full"} options={LAYOUT_OPTIONS} onChange={(v) => set("layout", v === "full" ? undefined : v)} />
            </Field>
            <Field label="Shadow">
              <Choice label="Shadow" value={banner.shadow ?? "soft"} options={SHADOW_OPTIONS} onChange={(v) => set("shadow", v === "soft" ? undefined : v)} />
            </Field>
            <Field label="Arrival" hint="Still for reduced motion.">
              <Choice label="Arrival" value={banner.entrance ?? "none"} options={ENTRANCE_OPTIONS} onChange={(v) => set("entrance", v === "none" ? undefined : v)} />
            </Field>
            <Seconds label="Wait before showing (seconds)" value={banner.delay} min={0} max={LIMITS.bannerDelay} placeholder="0" path="banner.delay" onChange={(v) => set("delay", v || undefined)} />
            <Field label="Show on">
              <Choice label="Show on" value={banner.devices ?? "all"} options={DEVICE_OPTIONS} onChange={(v) => set("devices", v === "all" ? undefined : v)} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <FontField value={banner.font} onChange={(v) => set("font", v)} defaultLabel="System" sample={banner.text} />
          </div>
          <Toggle label="Bold text" checked={!!banner.bold} onChange={(on) => set("bold", on || undefined)} />
          <PromoFields value={banner.promo} onChange={(v) => set("promo", v)} path="banner.promo" />
          {banner.position === "top" && (
            <Toggle label="Scroll away with the page instead of staying pinned" checked={!!banner.scrolls} onChange={(on) => set("scrolls", on || undefined)} />
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Link address (optional)" hint="A full address. https:// is added if you leave it out." path="banner.link.url">
              <UrlInput
                placeholder="https://shop.example.com/sale"
                value={banner.link?.url ?? ""}
                onChange={(url) => {
                  const label = banner.link?.label ?? "";
                  set("link", url || label ? { url, label } : undefined);
                }}
              />
            </Field>
            <Field label="Link text" path="banner.link.label" count={banner.link ? { used: banner.link.label.length, max: LIMITS.linkLabel } : undefined}>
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
          {banner.link && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Field label="Link looks like">
                <Choice
                  label="Link looks like"
                  value={banner.linkStyle ?? "text"}
                  options={LINK_STYLE_OPTIONS}
                  onChange={(v) =>
                    update({
                      banner: v === "button" ? { ...banner, linkStyle: v } : withField(withField(withField(banner, "linkStyle", undefined), "linkBackground", undefined), "linkColor", undefined),
                    })
                  }
                />
              </Field>
              {banner.linkStyle === "button" && (
                <>
                  <ColorInput optional label="Button colour" value={banner.linkBackground} onChange={(v) => set("linkBackground", v)} />
                  <ColorInput optional label="Button text" value={banner.linkColor} onChange={(v) => set("linkColor", v)} />
                </>
              )}
            </div>
          )}
          {banner.link && <Toggle label="Open the link in a new tab" checked={!!banner.newTab} onChange={(on) => set("newTab", on || undefined)} />}
          <IconField value={banner.icon} themeIcon={initialIcon} onChange={(v) => set("icon", v)} />
        </div>
      )}
    </EditorSection>
  );
}

export function CountdownSection({ doc, update, mounted, aside }: { doc: ThemeDocument; update: Update; mounted: boolean; aside?: ReactNode }) {
  const cd = doc.countdown;
  const set = <K extends keyof Countdown>(key: K, value: Countdown[K] | undefined) => update({ countdown: withField(cd!, key, value) });
  return (
    <EditorSection id="countdown" title="Countdown" aside={aside}>
      <Toggle
        label="Show a countdown in the banner"
        hint={doc.banner ? undefined : "Turn on the banner first: the countdown shows inside it."}
        disabled={!doc.banner}
        checked={!!cd}
        onChange={(on) => update({ countdown: on ? { label: "Sale ends in", target: new Date(Date.now() + 7 * 86400000).toISOString() } : undefined })}
      />
      {cd && mounted && (
        <div className="space-y-3">
          <ReadabilityNotes section="countdown" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Label" hint="Shown before the time left." path="countdown.label" error={cd.label.trim() ? null : "Write the words before the time left."}>
              <input className={inputClass} maxLength={LIMITS.countdownLabel} value={cd.label} onChange={(e) => set("label", e.target.value)} />
            </Field>
            <Field
              label="Counts down to"
              hint={`In your time zone (${timeZoneName()}). Saved as UTC.`}
              path="countdown.target"
              warning={Date.parse(cd.target) <= Date.now() ? pastNote(cd.end) : null}
            >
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
              <Choice
                label="Style"
                value={cd.style ?? "plain"}
                options={STYLE_OPTIONS}
                onChange={(v) => update({ countdown: v === "boxes" ? { ...cd, style: v } : withField(withField(withField(cd, "style", undefined), "boxBackground", undefined), "boxColor", undefined) })}
              />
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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="Unit names">
              <Choice label="Unit names" value={cd.unitLabels ?? "short"} options={LABEL_OPTIONS} onChange={(v) => set("unitLabels", v === "short" ? undefined : v)} />
            </Field>
            {cd.style === "boxes" && (
              <>
                <ColorInput optional label="Box colour" value={cd.boxBackground} onChange={(v) => set("boxBackground", v)} />
                <ColorInput optional label="Box text" value={cd.boxColor} onChange={(v) => set("boxColor", v)} />
              </>
            )}
          </div>
          {cd.end === "text" && (
            <Field label="Message at zero" hint="Takes the countdown's place in the banner." path="countdown.endText" error={(cd.endText ?? "").trim() ? null : "Write the message to show at zero."}>
              <input className={inputClass} maxLength={LIMITS.countdownLabel} value={cd.endText ?? ""} onChange={(e) => set("endText", e.target.value)} />
            </Field>
          )}
        </div>
      )}
    </EditorSection>
  );
}

/** What a countdown whose date has passed does, said as a problem with the date. */
function pastNote(end: Countdown["end"]): string {
  if (end === "text") return "This date has passed, so the countdown already shows its message at zero.";
  if (end === "banner") return "This date has passed, so the banner would not show at all.";
  return "This date has passed, so the countdown would not show.";
}
