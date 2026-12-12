import { describe, expect, it } from "vitest";
import { applyContrastFix, checkTheme, contrastRatio, describeThemeProblem, readableOn, themeContrastIssues, type ThemeDocument } from "../src";

/** Plain-words theme errors and readability warnings for the editor (added Dec 12). */

describe("theme problems in plain words", () => {
  it("names the section and field, and rewords the validator", () => {
    expect(describeThemeProblem("theme.banner.link.url: must be an absolute http or https URL")).toEqual({
      path: "banner.link.url",
      section: "banner",
      field: "Banner link address",
      text: "Banner link address must start with https:// or http://.",
    });
    expect(describeThemeProblem("theme.accent: must be a hex colour").text).toBe("Accent colour must be a colour like #c62828.");
    expect(describeThemeProblem("theme.countdown: needs a banner to show in")).toMatchObject({ section: "countdown", text: "Countdown needs the banner switched on." });
    expect(describeThemeProblem("theme.particles.area: banner needs a banner to fall in").section).toBe("effect");
  });

  it("numbers items in lists from 1", () => {
    expect(describeThemeProblem("theme.ornaments[1].size: must be a whole number from 8 to 400")).toMatchObject({
      path: "ornaments[1].size",
      section: "ornaments",
      text: "Ornament 2: size must be a whole number from 8 to 400.",
    });
    expect(describeThemeProblem("theme.elements[0].style.borderRadius: must be a whole number from 0 to 64").text).toBe(
      "Site element 1: corner radius must be a whole number from 0 to 64.",
    );
  });

  it("copes with paths it does not know and with no path at all", () => {
    expect(describeThemeProblem("theme.popup.somethingNew: must be odd")).toMatchObject({ section: "popup", text: "Popup something new must be odd." });
    expect(describeThemeProblem("theme: must be an object")).toMatchObject({ path: "", section: "general" });
    expect(describeThemeProblem("plain message")).toMatchObject({ section: "general" });
  });

  it("covers every error a broken theme can produce with a section", () => {
    const bad = checkTheme({
      accent: "red",
      banner: { text: "", position: "top", background: "#000", color: "#fff", link: { url: "javascript:alert(1)", label: "x" }, delay: -1 },
      countdown: { label: "", target: "nope" },
      popup: { title: "", trigger: "time", position: "center", background: "#fff", color: "#000" },
      ornaments: [{ art: "snow-pile", target: "custom", anchor: "top", size: 0, selector: "bad selector" }],
    });
    expect(bad.ok).toBe(false);
    if (bad.ok) return;
    for (const raw of bad.errors) {
      const p = describeThemeProblem(raw);
      expect(p.section, raw).not.toBe("general");
      expect(p.text, raw).not.toMatch(/theme\.|\[\d+\]/);
    }
  });
});

describe("readability of a theme's colours", () => {
  const base: ThemeDocument = { banner: { text: "Sale", position: "top", background: "#c62828", color: "#ffffff" } };

  it("passes readable pairs and flags hard ones with a fix", () => {
    expect(themeContrastIssues(base)).toEqual([]);
    const issues = themeContrastIssues({ banner: { ...base.banner!, color: "#ff6666" } });
    expect(issues).toEqual([expect.objectContaining({ section: "banner", path: "banner.color", fix: "#ffffff" })]);
    expect(issues[0]!.ratio).toBeLessThan(4.5);
  });

  it("checks text against both ends of a gradient", () => {
    const issues = themeContrastIssues({ banner: { ...base.banner!, color: "#ffffff", background2: "#fde68a" } });
    expect(issues.map((i) => i.what)).toEqual(["Banner text on its gradient"]);
  });

  it("follows the script's defaults for buttons with no colours of their own", () => {
    // A banner button swaps the banner's colours, so it reads as well as the banner does.
    expect(themeContrastIssues({ banner: { ...base.banner!, link: { url: "https://x.example", label: "Go" }, linkStyle: "button" } })).toEqual([]);
    const popup: ThemeDocument = { popup: { title: "Hi", trigger: "time", position: "center", background: "#ffffff", color: "#0f172a", link: { url: "https://x.example", label: "Go" }, buttonBackground: "#fde047" } };
    expect(themeContrastIssues(popup).map((i) => i.path)).toEqual(["popup.buttonColor"]);
  });

  it("checks site elements, and the fix lands on the right field", () => {
    const doc: ThemeDocument = { elements: [{ target: "buttons", style: { background: "#facc15", color: "#ffffff" } }] };
    const [issue] = themeContrastIssues(doc);
    expect(issue).toMatchObject({ section: "elements", path: "elements[0].style.color" });
    const fixed = applyContrastFix(doc, issue!);
    expect(fixed.elements![0]!.style.color).toBe("#111827");
    expect(themeContrastIssues(fixed)).toEqual([]);
    const bannerFixed = applyContrastFix({ banner: { ...base.banner!, color: "#ff6666" } }, themeContrastIssues({ banner: { ...base.banner!, color: "#ff6666" } })[0]!);
    expect(bannerFixed.banner!.color).toBe("#ffffff");
  });

  it("works out ratios and the better text colour", () => {
    expect(contrastRatio("#000", "#fff")).toBeCloseTo(21, 0);
    expect(contrastRatio("#777777", "#777777")).toBe(1);
    expect(readableOn("#facc15")).toBe("#111827");
    expect(readableOn("#14532d")).toBe("#ffffff");
  });
});
