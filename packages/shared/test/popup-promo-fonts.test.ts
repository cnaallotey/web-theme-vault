import { describe, expect, it } from "vitest";
import { checkTheme, FONT_IDS, FONTS, fontFaceCss, fontFamily } from "../src/index";

/** Popups, promo codes and fonts (added Dec 6). */

const popup = (extra: object = {}) => ({
  title: "Holiday sale",
  trigger: "time",
  position: "center",
  background: "#ffffff",
  color: "#0f172a",
  ...extra,
});
const errors = (theme: object) => {
  const r = checkTheme(theme);
  return r.ok ? [] : r.errors;
};

describe("popup", () => {
  it("accepts every option at once and keeps only known fields", () => {
    const full = popup({
      text: "20% off everything.",
      link: { url: "https://shop.example.com/sale", label: "Shop now" },
      newTab: true,
      promo: { code: "XMAS-20", label: "Use code" },
      icon: "placeholder/christmas/star.svg",
      delay: 10,
      frequency: "session",
      buttonBackground: "#c62828",
      buttonColor: "#ffffff",
      overlay: true,
      size: "large",
      pattern: "snow",
      font: "mountains-of-christmas",
      devices: "desktop",
    });
    const r = checkTheme({ popup: { ...full, onclick: "alert(1)" } });
    expect(r.ok && r.value.popup).toEqual(full);
  });

  it("needs a title, a trigger, a position and two colours", () => {
    for (const key of ["title", "trigger", "position", "background", "color"]) {
      const p: Record<string, unknown> = popup();
      delete p[key];
      expect(errors({ popup: p }).join(), key).toContain(`popup.${key}`);
    }
  });

  it("keeps text plain and links to http(s) only", () => {
    expect(errors({ popup: popup({ title: "a\nb" }) }).join()).toContain("popup.title");
    expect(errors({ popup: popup({ text: "x".repeat(301) }) }).join()).toContain("popup.text");
    expect(errors({ popup: popup({ link: { url: "javascript:alert(1)", label: "Go" } }) }).join()).toContain("popup.link.url");
    expect(errors({ popup: popup({ link: { url: "data:text/html,hi", label: "Go" } }) }).join()).toContain("popup.link.url");
  });

  it("rejects values outside the lists and ranges", () => {
    const bad: [string, unknown][] = [
      ["trigger", "hover"],
      ["position", "top"],
      ["delay", 121],
      ["delay", -1],
      ["scroll", 5],
      ["scroll", 95],
      ["frequency", "daily"],
      ["overlay", "yes"],
      ["font", "comic-sans"],
      ["buttonColor", "red"],
      ["icon", "../secret.png"],
    ];
    for (const [key, value] of bad) expect(errors({ popup: popup({ [key]: value }) }).join(), key).toContain(`popup.${key}`);
  });
});

describe("promo codes", () => {
  const banner = (promo: unknown) => ({ banner: { text: "Sale", position: "top", background: "#000000", color: "#ffffff", promo } });

  it("takes a code of letters, digits, - and _ with an optional label", () => {
    const r = checkTheme(banner({ code: "XMAS_20-off", label: "Use code" }));
    expect(r.ok && r.value.banner?.promo).toEqual({ code: "XMAS_20-off", label: "Use code" });
  });

  it("rejects codes that could carry anything else", () => {
    for (const code of ["", "-START", "WITH SPACE", "<b>X</b>", "A".repeat(33), 20]) {
      expect(errors(banner({ code })).join(), String(code)).toContain("banner.promo.code");
    }
    expect(errors(banner({ code: "X", label: "two\nlines" })).join()).toContain("banner.promo.label");
  });
});

describe("fonts", () => {
  it("are accepted on the banner and on site elements", () => {
    expect(errors({ banner: { text: "Sale", position: "top", background: "#000000", color: "#ffffff", font: "bebas-neue" } })).toEqual([]);
    expect(errors({ elements: [{ target: "headings", style: { font: "fraunces" } }] })).toEqual([]);
    expect(errors({ elements: [{ target: "headings", style: { font: "Arial" } }] }).join()).toContain(".style.font");
  });

  it("put the web font first, then a fallback", () => {
    expect(fontFamily("bebas-neue")).toBe('"tp-bebas-neue",Impact,sans-serif');
    expect(fontFamily("serif")).toBe(FONTS.serif.stack);
  });

  it("declare only the web fonts used, from the given origin, once each", () => {
    const css = fontFaceCss("https://cdn.example.com", ["system", "mountains-of-christmas", "figtree", "figtree"]);
    expect(css.match(/@font-face/g)).toHaveLength(3);
    expect(css).toContain('url("https://cdn.example.com/fonts/mountains-of-christmas-700.woff2")');
    expect(css).toContain('url("https://cdn.example.com/fonts/figtree-var.woff2")');
    expect(css).toContain("font-display:swap");
    expect(fontFaceCss("https://cdn.example.com", ["system", "serif"])).toBe("");
  });

  it("have names made only of lower-case letters, digits and -", () => {
    for (const id of FONT_IDS) expect(id).toMatch(/^[a-z0-9-]+$/);
  });
});
