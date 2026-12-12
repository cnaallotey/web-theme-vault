"use client";

import { LIMITS, PARTICLE_KINDS, type ParticleKind, type Particles, type ThemeDocument } from "@theme/shared";
import type { ReactNode } from "react";
import { Choice, ColorInput, TextButton, Toggle, useFocusAfterChange, withField } from "./controls";
import { EditorSection } from "./EditorStatus";
import { Field, inputClass } from "./ui";

/** The effect section of the theme editor: what falls (or rises), and how it moves. */

const KIND_LABELS: Record<ParticleKind, string> = {
  snow: "Snow",
  flakes: "Snowflakes",
  confetti: "Confetti",
  streamers: "Streamers",
  sparkle: "Sparkles",
  stars: "Stars",
  hearts: "Hearts",
  balloons: "Balloons",
  petals: "Falling petals",
  leaves: "Autumn leaves",
  bats: "Flying bats",
  bubbles: "Bubbles",
  fireworks: "Fireworks",
};

/** Rising unless set: see the embed's particles. */
const RISES = new Set<ParticleKind>(["balloons", "bubbles", "bats"]);

const PHONE_OPTIONS = [
  ["same", "The same"],
  ["fewer", "Half as many"],
  ["off", "None"],
] as const;

const AMOUNT_OPTIONS = [
  ["low", "A little"],
  ["medium", "Some"],
  ["high", "A lot"],
] as const;

const SIZE_OPTIONS = [
  ["small", "Small"],
  ["medium", "Medium"],
  ["large", "Large"],
] as const;

const SPEED_OPTIONS = [
  ["slow", "Slow"],
  ["medium", "Medium"],
  ["fast", "Fast"],
] as const;

const WIND_OPTIONS = [
  ["none", "Straight down"],
  ["left", "Drift left"],
  ["right", "Drift right"],
] as const;

/** Starting colours for each new swatch, so added colours differ from each other. */
const NEW_COLORS = ["#ffffff", "#facc15", "#f43f5e"];

export function EffectSection({ doc, update, aside }: { doc: ThemeDocument; update: (patch: Partial<ThemeDocument>) => void; aside?: ReactNode }) {
  const p = doc.particles;
  const set = <K extends keyof Particles>(key: K, value: Particles[K] | undefined) => update({ particles: withField(p!, key, value) });
  const colors = p ? (p.colors ?? (p.color ? [p.color] : [])) : [];
  const setColors = (list: string[]) => {
    const { color: _old, colors: _list, ...rest } = p!;
    update({ particles: list.length ? { ...rest, colors: list } : rest });
  };
  // Sparkles stay put and fireworks burst in place: neither has a direction or wind.
  const moves = p && p.kind !== "sparkle" && p.kind !== "fireworks";
  const rises = p ? RISES.has(p.kind) : false;
  const [lo, hi] = LIMITS.particleOpacity;
  const { root, focusNext } = useFocusAfterChange();

  return (
    <EditorSection id="effect" title="Effect" aside={aside}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Particles" hint="Never shown to visitors who prefer reduced motion.">
          <select
            className={inputClass}
            value={p?.kind ?? ""}
            onChange={(e) => {
              const kind = e.target.value as ParticleKind | "";
              update({ particles: kind ? { ...(p ?? { density: "medium" }), kind } : undefined });
            }}
          >
            <option value="">None</option>
            {[...PARTICLE_KINDS].sort((a, b) => KIND_LABELS[a].localeCompare(KIND_LABELS[b])).map((k) => (
              <option key={k} value={k}>
                {KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </Field>
        {p && (
          <>
            <Field label="Amount">
              <Choice label="Amount" value={p.density} options={AMOUNT_OPTIONS} onChange={(v) => set("density", v)} />
            </Field>
            <Field label="Where">
              <Choice
                label="Where"
                value={p.area ?? "page"}
                options={[
                  ["page", "The whole window"],
                  ["top", "The top of the window"],
                  ...(doc.banner ? ([["banner", "Inside the banner"]] as const) : []),
                ]}
                onChange={(v) => set("area", v === "page" ? undefined : v)}
              />
            </Field>
            <Field label="Size">
              <Choice label="Size" value={p.size ?? "medium"} options={SIZE_OPTIONS} onChange={(v) => set("size", v === "medium" ? undefined : v)} />
            </Field>
            {moves && (
              <>
                <Field label="Speed">
                  <Choice label="Speed" value={p.speed ?? "medium"} options={SPEED_OPTIONS} onChange={(v) => set("speed", v === "medium" ? undefined : v)} />
                </Field>
                <Field label="Wind">
                  <Choice label="Wind" value={p.wind ?? "none"} options={WIND_OPTIONS} onChange={(v) => set("wind", v === "none" ? undefined : v)} />
                </Field>
                <Field label="Direction">
                  <Choice
                    label="Direction"
                    value={p.direction ?? (rises ? "up" : "down")}
                    options={[
                      ["down", "Falling"],
                      ["up", "Rising"],
                    ]}
                    onChange={(v) => set("direction", v === (rises ? "up" : "down") ? undefined : v)}
                  />
                </Field>
              </>
            )}
            <Field label="On phones" hint="Narrower than 640px.">
              <Choice label="On phones" value={p.phones ?? "same"} options={PHONE_OPTIONS} onChange={(v) => set("phones", v === "same" ? undefined : v)} />
            </Field>
            <Field label="Stop after (seconds)" hint={`Empty keeps it going. 1 to ${LIMITS.particleStop}.`} path="particles.stopAfter">
              <input
                type="number"
                min={1}
                max={LIMITS.particleStop}
                step={1}
                className={inputClass}
                placeholder="never"
                value={p.stopAfter ?? ""}
                onChange={(e) => set("stopAfter", e.target.value === "" ? undefined : Number(e.target.value))}
              />
            </Field>
            <Field label={`Opacity: ${p.opacity ?? hi}%`}>
              <input
                type="range"
                min={lo}
                max={hi}
                step={5}
                className="w-full"
                value={p.opacity ?? hi}
                aria-valuetext={`${p.opacity ?? hi}%`}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  set("opacity", v === hi ? undefined : v);
                }}
              />
            </Field>
          </>
        )}
      </div>
      {p && (
        <Toggle label="Drift away from the visitor's pointer" checked={!!p.pointer} onChange={(on) => set("pointer", on || undefined)} />
      )}
      {p && (
        <div className="space-y-2" ref={root} role="group" aria-labelledby="effect-colours-title">
          <p id="effect-colours-title" className="text-sm font-medium text-slate-700">Colours</p>
          {colors.length === 0 && <p className="text-xs text-slate-500">Using the effect&apos;s own colours.</p>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {colors.map((c, i) => (
              <div key={i} className="space-y-1" data-focus-scope={`colour-${i}`}>
                <ColorInput label={`Colour ${i + 1}`} value={c} onChange={(v) => setColors(colors.map((x, j) => (j === i ? (v ?? x) : x)))} />
                <TextButton
                  danger
                  label={`Remove colour ${i + 1}`}
                  focusKey={`remove-colour-${i}`}
                  onClick={() => {
                    focusNext("add-colour");
                    setColors(colors.filter((_, j) => j !== i));
                  }}
                >
                  Remove
                </TextButton>
              </div>
            ))}
          </div>
          <TextButton
            focusKey="add-colour"
            disabled={colors.length >= LIMITS.particleColors}
            onClick={() => {
              focusNext(`remove-colour-${colors.length}`);
              setColors([...colors, NEW_COLORS[colors.length] ?? "#ffffff"]);
            }}
          >
            Add a colour
          </TextButton>
          {colors.length >= LIMITS.particleColors && <p className="text-xs text-slate-500">Up to {LIMITS.particleColors} colours.</p>}
          {colors.length > 1 && <p className="text-xs text-slate-500">Each particle takes one of these colours at random.</p>}
        </div>
      )}
    </EditorSection>
  );
}
