import { describe, expect, it } from "vitest";
import { applySuggestion, checkTheme, contrastRatio, parseOutline, plainLine, sanitizeSuggestion, themeContrastIssues, type PageOutline, type Suggestion, type ThemeDocument } from "../src";

/** Theme suggestions from a page scan (Dec 12): the outline check, the suggestion check, and applying one. */

const outline: PageOutline = {
  v: 1,
  width: 1280,
  height: 3000,
  background: "#ffffff",
  color: "#1f2937",
  font: "Inter",
  palette: ["#ffffff", "#0f3d2e", "#c8a24a"],
  parts: [
    { part: "logo", count: 1, box: { x: 24, y: 12, w: 120, h: 40 }, names: [".site-logo"] },
    { part: "header", count: 1, fixed: true, background: "#0f3d2e", color: "#ffffff", names: ["#masthead"] },
    { part: "primary-button", count: 1, background: "#c8a24a", color: "#111111", radius: 6, names: [".btn-primary", ".btn"] },
    { part: "buttons", count: 7, names: [".btn"], variants: [{ count: 5, background: "#c8a24a", color: "#111111", radius: 6 }, { count: 2, color: "#0f3d2e", border: "#0f3d2e", radius: 6 }] },
    { part: "links", count: 12, color: "#0f3d2e", underline: true, names: [] },
    { part: "product-cards", count: 8, background: "#ffffff", border: "#e5e7eb", borderWidth: 1, radius: 12, shadow: true, names: [".product-card"] },
    { part: "inputs", count: 0, names: [] },
    { part: "cart", count: 0, names: [] },
    { part: "prices", count: 0, names: [] },
  ],
};

const raw = (over: Record<string, unknown> = {}) => ({
  summary: "Deep green and gold, like the shop.",
  accent: "#C8A24A",
  banner: { position: "bottom", layout: "full", background: "#0f3d2e", color: "#ffffff", buttonBackground: "#c8a24a", buttonColor: "#111111", font: "fraunces", why: "The header stays at the top." },
  elements: [
    { target: "buttons", name: null, background: "#c8a24a", color: "#111111", borderColor: null, radius: 6, decoration: "snowcap", hover: "lift", why: "Matches the shop's buttons." },
    { target: "custom", name: ".btn-primary", background: "#b91c1c", color: "#ffffff", borderColor: null, radius: null, decoration: null, hover: null, why: "The main button stands out." },
  ],
  ornaments: [
    { art: "santa-hat", target: "logo", name: null, anchor: "top-left", why: "A hat on the logo." },
    { art: "holly", target: "custom", name: "#masthead", anchor: "bottom-right", why: "Holly on the header." },
  ],
  effectColors: ["#ffffff", "#c8a24a", "nope"],
  ...over,
});

describe("reading an outline", () => {
  it("keeps a good outline as it is", () => {
    expect(parseOutline(JSON.parse(JSON.stringify(outline)))).toEqual(outline);
  });

  it("refuses what is not an outline", () => {
    for (const bad of [null, "x", [], { v: 2, parts: [] }, { ...outline, background: "red" }, { ...outline, width: -1 }, { ...outline, parts: "x" }]) {
      expect(parseOutline(bad)).toBeNull();
    }
  });

  it("drops bad fields, unsafe names, odd fonts and repeated parts", () => {
    const o = parseOutline({
      ...outline,
      font: "Inter</style>",
      palette: ["#ffffff", "#FFF", "url(x)", "#ffffff"],
      parts: [
        { part: "logo", count: 1, names: [".ok", "div > a", "#a:hover", ".x[y]", ".two.classes", ".c", ".d"], font: "'Gotham Rounded'", color: "rgb(1,2,3)", radius: 1.5, extra: "?" },
        { part: "logo", count: 2, names: [] },
        { part: "unknown", count: 1, names: [] },
        { part: "cart", count: -1, names: [] },
      ],
    })!;
    expect(o.font).toBeUndefined();
    expect(o.palette).toEqual(["#ffffff"]);
    expect(o.parts).toEqual([{ part: "logo", count: 1, names: [".ok", ".two.classes", ".c"], font: "Gotham Rounded" }]);
  });

  it("keeps the fuller look of each part, and different looks only for buttons, links and product cards (Dec 14)", () => {
    const o = parseOutline({
      ...outline,
      parts: [
        { part: "buttons", count: 7, names: [], borderWidth: 2, shadow: true, fontSize: 15, uppercase: true, variants: [{ count: 5, background: "#C8A24A" }, { count: 2, color: "#0f3d2e", border: "#0f3d2e", radius: 6 }, { count: 0 }, "x", { count: 1 }, { count: 1, color: "#111111" }] },
        { part: "links", count: 3, names: [], underline: true, borderWidth: 99, fontSize: 0 },
        { part: "header", count: 1, names: [], variants: [{ count: 1, color: "#111111" }] },
        { part: "inputs", count: 2, names: [], radius: 4 },
      ],
    })!;
    expect(o.parts[0]).toEqual({ part: "buttons", count: 7, names: [], borderWidth: 2, shadow: true, fontSize: 15, uppercase: true, variants: [{ count: 5 }, { count: 2, color: "#0f3d2e", border: "#0f3d2e", radius: 6 }, { count: 1 }] });
    expect(o.parts[1]).toEqual({ part: "links", count: 3, names: [], underline: true });
    expect(o.parts[2]!.variants).toBeUndefined();
    expect(o.parts[3]).toEqual({ part: "inputs", count: 2, names: [], radius: 4 });
  });

  it("keeps a few short words for headings, buttons and the menu only, without prices (Dec 13)", () => {
    const o = parseOutline({
      ...outline,
      parts: [
        { part: "buttons", count: 3, names: [], words: ["Buy now", "Add to cart $24.00", "GH₵ 120 Gift", "Buy now", "  ", 5, "x".repeat(80), "a", "b", "c"] },
        { part: "logo", count: 1, names: [], words: ["Logo words"] },
        { part: "main-heading", count: 1, names: [], words: ["Line\none<script>"] },
      ],
    })!;
    expect(o.parts[0]!.words).toEqual(["Buy now", "Add to cart", "Gift", "x".repeat(60), "a"]);
    expect(o.parts[1]!.words).toBeUndefined();
    expect(o.parts[2]!.words).toEqual(["Line one script"]);
  });
});

describe("checking a suggestion", () => {
  it("keeps what is valid, lower-cases colours and fills the button colours", () => {
    const s = sanitizeSuggestion(raw({ banner: { ...raw().banner, buttonBackground: undefined, buttonColor: "bad" } }), outline)!;
    expect(s.accent).toBe("#c8a24a");
    expect(s.banner).toMatchObject({ position: "bottom", buttonBackground: "#ffffff", buttonColor: "#0f3d2e", font: "fraunces" });
    expect(s.elements).toHaveLength(2);
    expect(s.ornaments.map((o) => o.art)).toEqual(["santa-hat", "holly"]);
    expect(s.effectColors).toEqual(["#ffffff", "#c8a24a"]);
  });

  it("is refused without its core colours", () => {
    expect(sanitizeSuggestion(raw({ accent: "red" }), outline)).toBeNull();
    expect(sanitizeSuggestion(raw({ banner: { ...raw().banner, color: "#fff" } }), outline)).toBeNull();
    expect(sanitizeSuggestion("{}", outline)).toBeNull();
  });

  it("drops names the scan did not find, and parts it found none of", () => {
    const s = sanitizeSuggestion(
      raw({
        elements: [
          { target: "custom", name: ".made-up", background: "#000000" },
          { target: "custom", name: "body", background: "#000000" },
          { target: "prices", background: "#000000" },
          { target: "links", color: "#0f3d2e" },
        ],
        ornaments: [
          { art: "star", target: "cart", anchor: "top" },
          { art: "star", target: "custom", name: "#nowhere", anchor: "top" },
          { art: "picture", target: "logo", anchor: "top" },
          { art: "star", target: "primary-button", anchor: "top-right" },
        ],
      }),
      outline,
    )!;
    expect(s.elements.map((e) => e.target)).toEqual(["links"]);
    expect(s.ornaments).toEqual([{ art: "star", target: "primary-button", name: null, anchor: "top-right", why: "" }]);
  });

  it("drops unknown words and empty styles, clamps the rounding, and gives edge art its own anchor when the suggested one cannot be used", () => {
    const s = sanitizeSuggestion(
      raw({
        elements: [
          { target: "buttons", radius: 400, decoration: "laser", hover: "explode" },
          { target: "headings" },
          { target: "header", radius: -3 },
        ],
        ornaments: [{ art: "icicles", target: "header", anchor: "left" }],
      }),
      outline,
    )!;
    const unset = { name: null, background: null, color: null, borderColor: null, decoration: null, hover: null, borderWidth: null, shadow: null, fontWeight: null, textTransform: null, underline: null, hoverBackground: null, hoverColor: null, why: "" };
    expect(s.elements).toEqual([
      { ...unset, target: "buttons", radius: 48 },
      { ...unset, target: "header", radius: 0 },
    ]);
    expect(s.ornaments[0]!.anchor).toBe("bottom"); // The art's own placement: icicles hang below.
  });

  it("keeps at most eight element styles and four ornaments, without repeats", () => {
    const many = Array.from({ length: 9 }, () => ({ target: "links", color: "#123456" }));
    const s = sanitizeSuggestion(raw({ elements: many, ornaments: Array.from({ length: 9 }, () => raw().ornaments[0]) }), outline)!;
    expect(s.elements).toHaveLength(1);
    expect(s.ornaments).toHaveLength(4);
    const names = Array.from({ length: 12 }, (_, i) => ({ target: "custom", name: ".btn", color: `#00000${i % 10}` }));
    expect(sanitizeSuggestion(raw({ elements: names }), outline)!.elements.length).toBeLessThanOrEqual(8);
  });

  it("keeps the fuller styles (Dec 14): border width, shadow, weight, capitals, underline and hover colours, within their limits", () => {
    const s = sanitizeSuggestion(
      raw({
        elements: [
          { target: "cards", borderColor: "#C8A24A", borderWidth: 30, radius: 12, shadow: "lifted", hoverBackground: "#FFF8E1", hover: "lift" },
          { target: "links", underline: "wavy", hoverColor: "#b91c1c", fontWeight: "bold", textTransform: "shout", shadow: "huge" },
          { target: "inputs", borderColor: "#0f3d2e" }, // No form fields on this page.
        ],
      }),
      outline,
    )!;
    expect(s.elements).toMatchObject([
      { target: "cards", borderColor: "#c8a24a", borderWidth: 8, radius: 12, shadow: "lifted", hoverBackground: "#fff8e1", hover: "lift" },
      { target: "links", underline: "wavy", hoverColor: "#b91c1c", fontWeight: "bold", textTransform: null, shadow: null },
    ]);
    expect(s.elements).toHaveLength(2);
  });

  it('reads "keep" and an empty name as not set, as the Claude schema sends them (Dec 14)', () => {
    const keep = { background: "keep", color: "keep", borderColor: "keep", hoverBackground: "keep", hoverColor: "keep", shadow: "keep", fontWeight: "keep", textTransform: "keep", underline: "keep", decoration: "keep", hover: "keep", borderWidth: null };
    const s = sanitizeSuggestion(
      raw({
        elements: [
          { ...keep, target: "links", name: "", radius: null, color: "#0f3d2e" },
          { ...keep, target: "buttons", name: "", radius: null }, // Nothing set: dropped.
          { ...keep, target: "custom", name: "", radius: 4 }, // No name: dropped.
        ],
        ornaments: [{ art: "star", target: "primary-button", name: "", anchor: "top-right", why: "" }],
      }),
      outline,
    )!;
    expect(s.elements).toEqual([expect.objectContaining({ target: "links", name: null, color: "#0f3d2e", background: null, shadow: null, hover: null, decoration: null })]);
    expect(s.ornaments).toEqual([{ art: "star", target: "primary-button", name: null, anchor: "top-right", why: "" }]);
  });

  it("keeps the holiday only when it is one sent with the request (Dec 13)", () => {
    const base = { accent: "#c62828", banner: { background: "#0f3d2e", color: "#ffffff" } };
    expect(sanitizeSuggestion({ ...base, holiday: { key: "christmas", why: "Soon." } }, outline, ["christmas"])!.holiday).toEqual({ key: "christmas", why: "Soon." });
    expect(sanitizeSuggestion({ ...base, holiday: { key: "easter", why: "x" } }, outline, ["christmas"])!.holiday).toBeNull();
    expect(sanitizeSuggestion({ ...base, holiday: { key: "christmas", why: "x" } }, outline)!.holiday).toBeNull();
    expect(sanitizeSuggestion({ ...base, holiday: "christmas" }, outline, ["christmas"])!.holiday).toBeNull();
  });

  it("keeps reasons as plain text on one line", () => {
    expect(plainLine("  <b>Bold</b>\n\tline\u0000two three ", 100)).toBe("<b>Bold</b> line two three");
    expect(plainLine("x".repeat(200), 20)).toHaveLength(20);
    expect(plainLine(42, 10)).toBe("");
  });
});

describe("applying a suggestion", () => {
  const theme: ThemeDocument = {
    accent: "#c62828",
    banner: { text: "Merry Christmas! 20% off.", position: "top", background: "#c62828", color: "#ffffff", background2: "#7f1d1d", link: { url: "https://shop.example.com/sale", label: "Shop" }, linkStyle: "button" },
    popup: { title: "Holiday gift", trigger: "time", position: "center", background: "#ffffff", color: "#111111", link: { url: "https://shop.example.com/gift", label: "Get it" } },
    particles: { kind: "snow", density: "medium", color: "#ffffff" },
    elements: [{ target: "links", style: { color: "#c62828" } }],
  };
  const s = (over: Record<string, unknown> = {}) => sanitizeSuggestion(raw(over), outline) as Suggestion;

  it("changes colours, position, fonts, elements and ornaments, and keeps the owner's words and links", () => {
    const r = applySuggestion(theme, s())!;
    expect(r.doc.banner).toMatchObject({ text: "Merry Christmas! 20% off.", link: theme.banner!.link, position: "bottom", background: "#0f3d2e", font: "fraunces", linkBackground: "#c8a24a" });
    expect(r.doc.banner!.background2).toBeUndefined();
    expect(r.doc.popup).toMatchObject({ title: "Holiday gift", trigger: "time", background: "#0f3d2e", color: "#ffffff" });
    expect(r.doc.particles).toEqual({ kind: "snow", density: "medium", colors: ["#ffffff", "#c8a24a"] });
    expect(r.doc.elements).toEqual([
      { target: "buttons", style: { background: "#c8a24a", color: "#111111", borderRadius: 6, hover: "lift" }, decoration: "snowcap" },
      { target: "custom", selector: ".btn-primary", style: { background: "#b91c1c", color: "#ffffff" } },
    ]);
    expect(r.doc.ornaments!.map((o) => [o.art, o.target, o.selector, o.anchor])).toEqual([
      ["santa-hat", "logo", undefined, "top-left"],
      ["holly", "custom", "#masthead", "bottom-right"],
    ]);
    expect(r.changes.join(" ")).toMatch(/replace the theme's own/);
    expect(r.changes).toContain("Styles for buttons and .btn-primary replace the theme's own site element styles.");
    expect(checkTheme(r.doc).ok).toBe(true);
  });

  it("turns the fuller styles into theme rules that pass the theme check, and keeps hover text readable (Dec 14)", () => {
    const r = applySuggestion(
      theme,
      s({
        elements: [
          { target: "cards", borderColor: "#c8a24a", borderWidth: 1, radius: 12, shadow: "soft", hoverBackground: "#fff8e1" },
          { target: "links", underline: "wavy", fontWeight: "bold", hoverColor: "#fff8e1", hoverBackground: "#ffffff" },
          { target: "buttons", borderWidth: 0, textTransform: "uppercase" },
        ],
      }),
    )!;
    expect(r.doc.elements![0]).toEqual({ target: "cards", style: { borderColor: "#c8a24a", borderWidth: 1, borderStyle: "solid", borderRadius: 12, shadow: "soft", hoverBackground: "#fff8e1" } });
    expect(r.doc.elements![1]!.style).toMatchObject({ underline: "wavy", fontWeight: "bold", hoverBackground: "#ffffff" });
    expect(r.doc.elements![1]!.style.hoverColor).not.toBe("#fff8e1"); // Too pale on white: fixed.
    expect(r.doc.elements![2]).toEqual({ target: "buttons", style: { borderWidth: 0, borderStyle: "none", textTransform: "uppercase" } });
    expect(r.changes).toContain("Styles for product cards, links and buttons replace the theme's own site element styles.");
    expect(checkTheme(r.doc).ok).toBe(true);
  });

  it("does not add a banner, popup or effect the theme does not have", () => {
    const r = applySuggestion({ accent: "#c62828" }, s())!;
    expect(r.doc.banner).toBeUndefined();
    expect(r.doc.popup).toBeUndefined();
    expect(r.doc.particles).toBeUndefined();
    expect(r.doc.elements).toHaveLength(2);
  });

  it("keeps the theme's own elements and ornaments when the suggestion has none", () => {
    const r = applySuggestion(theme, s({ elements: [], ornaments: [] }))!;
    expect(r.doc.elements).toEqual(theme.elements);
    expect(r.doc.ornaments).toBeUndefined();
  });

  it("leaves every colour pair easy to read, and says so when it had to fix one", () => {
    const r = applySuggestion(
      theme,
      s({
        banner: { ...raw().banner, background: "#f5f5f5", color: "#eeeeee", buttonBackground: "#ffff00", buttonColor: "#ffffaa" },
        elements: [{ target: "buttons", background: "#000000", color: "#111111" }],
      }),
    )!;
    expect(themeContrastIssues(r.doc)).toEqual([]);
    expect(contrastRatio(r.doc.banner!.color, r.doc.banner!.background)).toBeGreaterThanOrEqual(4.5);
    expect(r.changes.at(-1)).toMatch(/easy to read/);
  });
});
