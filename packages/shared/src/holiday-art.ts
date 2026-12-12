import type { OrnamentArt } from "./ornaments";

/**
 * Pictures for the holidays added on Dec 7: Valentine's Day, Halloween,
 * Easter, Eid, Ghana's national days, Mother's Day and Father's Day. Part of
 * ORNAMENT_ART; kept here so ornaments.ts stays a readable size. Layer counts
 * are in ART_SHAPES, which a test checks against these lists and the files.
 */
export const HOLIDAY_ART = {
  heart: {
    name: "Heart",
    layers: [
      { name: "Heart", color: "#e11d48" },
      { name: "Shade", color: "#be123c" },
      { name: "Shine", color: "#ffffff" },
    ],
    aspect: 40 / 36,
    sink: 0.15,
    defaults: { target: "logo", anchor: "top-right", size: 28, unit: "px", motion: "pulse" },
  },
  rose: {
    name: "Rose",
    layers: [
      { name: "Stem and leaves", color: "#15803d" },
      { name: "Petals", color: "#e11d48" },
      { name: "Petal shade", color: "#9f1239" },
    ],
    aspect: 0.8,
    sink: 0.1,
    defaults: { target: "main-heading", anchor: "top-right", size: 36, unit: "px", rotate: 15 },
  },
  pumpkin: {
    name: "Pumpkin",
    layers: [
      { name: "Pumpkin", color: "#f97316" },
      { name: "Ribs", color: "#c2410c" },
      { name: "Stem and leaf", color: "#4d7c0f" },
      { name: "Carved face", color: "#fde047" },
    ],
    aspect: 40 / 36,
    sink: 0.2,
    defaults: { target: "product-cards", anchor: "bottom-right", size: 40, unit: "px" },
  },
  bat: {
    name: "Bat",
    layers: [
      { name: "Bat", color: "#1f2937" },
      { name: "Wing bones", color: "#4b5563" },
      { name: "Eyes", color: "#facc15" },
    ],
    aspect: 2,
    sink: 0,
    defaults: { target: "logo", anchor: "top-right", size: 40, unit: "px", motion: "float" },
  },
  ghost: {
    name: "Ghost",
    layers: [
      // An outline, so the white ghost shows on white pages.
      { name: "Outline", color: "#cbd5e1" },
      { name: "Ghost", color: "#ffffff" },
      { name: "Face", color: "#1e293b" },
      { name: "Cheeks", color: "#fda4af" },
    ],
    aspect: 0.8,
    sink: 0.1,
    defaults: { target: "main-heading", anchor: "top-left", size: 36, unit: "px", motion: "float" },
  },
  "spider-web": {
    name: "Spider web",
    layers: [
      { name: "Web", color: "#94a3b8" },
      { name: "Spider", color: "#111827" },
      { name: "Dew", color: "#e0f2fe" },
    ],
    aspect: 1,
    // Fully inside the corner, its threads starting at the corner itself.
    sink: 1,
    defaults: { target: "header", anchor: "top-left", size: 56, unit: "px" },
  },
  "witch-hat": {
    name: "Witch hat",
    layers: [
      { name: "Hat", color: "#4c1d95" },
      { name: "Band", color: "#f97316" },
      { name: "Buckle", color: "#facc15" },
      { name: "Stars", color: "#fde68a" },
    ],
    aspect: 40 / 36,
    sink: 0.3,
    defaults: { target: "logo", anchor: "top-left", size: 34, unit: "px", rotate: -18 },
  },
  egg: {
    name: "Easter egg",
    layers: [
      { name: "Egg", color: "#a78bfa" },
      { name: "Zigzag band", color: "#fde047" },
      { name: "Dots", color: "#f472b6" },
      { name: "Shine", color: "#ffffff" },
    ],
    aspect: 30 / 38,
    sink: 0.2,
    defaults: { target: "product-cards", anchor: "bottom-left", size: 32, unit: "px", rotate: -12 },
  },
  "bunny-ears": {
    name: "Bunny ears",
    layers: [
      { name: "Outline", color: "#cbd5e1" },
      { name: "Ears", color: "#ffffff" },
      { name: "Inner ears", color: "#f9a8d4" },
      { name: "Headband", color: "#a78bfa" },
    ],
    aspect: 40 / 36,
    sink: 0.3,
    defaults: { target: "logo", anchor: "top", size: 40, unit: "px" },
  },
  tulip: {
    name: "Tulip",
    layers: [
      { name: "Stem and leaves", color: "#16a34a" },
      { name: "Petals", color: "#f472b6" },
      { name: "Front petal", color: "#db2777" },
    ],
    aspect: 0.6,
    sink: 0.1,
    defaults: { target: "main-heading", anchor: "top-right", size: 26, unit: "px", rotate: 12, motion: "sway" },
  },
  crescent: {
    name: "Crescent moon",
    layers: [
      { name: "Moon", color: "#facc15" },
      { name: "Craters", color: "#eab308" },
      { name: "Stars", color: "#fef3c7" },
    ],
    aspect: 1,
    sink: 0.1,
    defaults: { target: "logo", anchor: "top-right", size: 32, unit: "px", rotate: -10, motion: "float" },
  },
  lantern: {
    name: "Lantern",
    layers: [
      { name: "Glass", color: "#fde68a" },
      { name: "Glow", color: "#f59e0b" },
      { name: "Frame", color: "#a16207" },
      { name: "Pattern", color: "#78350f" },
    ],
    aspect: 28 / 44,
    sink: 0.05,
    defaults: { target: "header", anchor: "bottom", size: 28, unit: "px", motion: "sway" },
  },
  "ghana-flag": {
    name: "Ghana flag",
    layers: [
      { name: "Pole", color: "#57534e" },
      { name: "Red", color: "#ce1126" },
      { name: "Gold", color: "#fcd116" },
      { name: "Green", color: "#006b3f" },
      { name: "Black star", color: "#000000" },
    ],
    aspect: 48 / 36,
    sink: 0.1,
    defaults: { target: "logo", anchor: "top-right", size: 36, unit: "px", motion: "sway" },
  },
  kente: {
    name: "Kente band",
    layers: [
      { name: "Ground", color: "#fcd116" },
      { name: "Green", color: "#006b3f" },
      { name: "Red", color: "#ce1126" },
      { name: "Black", color: "#111827" },
    ],
    aspect: 5,
    edge: true,
    sink: 0,
    defaults: { target: "header", anchor: "bottom", size: 12, unit: "px" },
  },
  "cocoa-pod": {
    name: "Cocoa pod",
    layers: [
      { name: "Stem and leaf", color: "#15803d" },
      { name: "Pod", color: "#d97706" },
      { name: "Ridges", color: "#92400e" },
      { name: "Highlight", color: "#fcd34d" },
    ],
    aspect: 0.7,
    sink: 0.2,
    defaults: { target: "product-cards", anchor: "top-right", size: 32, unit: "px", rotate: 15 },
  },
  necktie: {
    name: "Necktie",
    layers: [
      { name: "Tie", color: "#1d4ed8" },
      { name: "Knot shade", color: "#1e3a8a" },
      { name: "Dots", color: "#bfdbfe" },
    ],
    aspect: 0.6,
    sink: 0.1,
    defaults: { target: "main-heading", anchor: "top-left", size: 24, unit: "px", rotate: -12, motion: "sway" },
  },
} satisfies Record<string, OrnamentArt>;
