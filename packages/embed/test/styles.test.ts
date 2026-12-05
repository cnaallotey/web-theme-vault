import { describe, expect, it } from "vitest";
import { validateSiteConfig } from "@theme/shared";
import { buildCss } from "../src/styles";
import { demoConfig } from "./helpers";

describe("buildCss", () => {
  it("returns nothing for a theme without element rules or accent", () => {
    expect(buildCss(undefined, [])).toBe("");
  });

  it("exposes the accent colour as --theme-accent", () => {
    expect(buildCss("#c62828")).toBe(":root{--theme-accent:#c62828}");
  });

  it("styles every kind of button and wins over site classes", () => {
    const css = buildCss(undefined, [{ target: "buttons", style: { background: "#c62828", color: "#fff", borderRadius: 10 } }]);
    for (const sel of ["button", "input[type=submit]", "[role=button]", ".btn"]) expect(css).toContain(sel);
    expect(css).toContain("background-color:#c62828!important");
    expect(css).toContain("border-radius:10px!important");
    // A site gradient would hide the colour, so it is cleared.
    expect(css).toContain("background-image:none!important");
  });

  it("adds hover and keyboard focus states", () => {
    const css = buildCss(undefined, [{ target: "buttons", style: { hoverBackground: "#991b1b" } }]);
    expect(css).toContain("button:hover");
    expect(css).toContain("button:focus-visible");
  });

  it("draws decorations as background patterns, never with url()", () => {
    const css = buildCss(undefined, [{ target: "buttons", style: { background: "#c62828" }, decoration: "snowcap" }]);
    expect(css).toContain("radial-gradient");
    expect(css).not.toContain("background-image:none");
    expect(css).not.toContain("::before");
    expect(css).not.toMatch(/url\(|expression|@import/i);
  });

  it("keeps header links readable and lets them win over the global link colour", () => {
    const css = buildCss(undefined, [
      { target: "header", style: { background: "#14532d", color: "#ffffff" } },
      { target: "links", style: { color: "#b91c1c" } },
    ]);
    expect(css.indexOf("a:not(.btn)")).toBeLessThan(css.indexOf("header a:not(.btn)"));
    expect(css).toMatch(/header a:not\(\.btn\)[^{]*\{color:#ffffff!important\}/);
  });

  it("produces CSS for the full demo theme without any free text", () => {
    const r = validateSiteConfig(demoConfig());
    if (!r.ok) throw new Error(r.errors.join());
    const theme = r.value.campaigns[0]!.theme;
    const css = buildCss(theme.accent, theme.elements);
    expect(css).not.toContain(theme.banner!.text);
    expect(css.split("\n").length).toBeGreaterThan(5);
  });
});
