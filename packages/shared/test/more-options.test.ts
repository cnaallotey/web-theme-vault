import { describe, expect, it } from "vitest";
import { checkTheme, defaultOrnament, ELEMENT_TARGETS, PARTICLE_KINDS } from "../src/index";

/** The options added on Dec 6: more banner, countdown, effect, ornament and site element settings. */

const base = () => ({
  banner: { text: "Sale on", position: "top", background: "#14532d", color: "#ffffff", link: { url: "https://shop.example.com/sale", label: "Shop" } },
  countdown: { target: "2026-12-25T00:00:00Z", label: "Ends in", style: "boxes" },
  particles: { kind: "snow", density: "medium" },
});
const check = (patch: (t: any) => void) => {
  const t: any = base();
  patch(t);
  return checkTheme(t);
};
const errors = (r: ReturnType<typeof checkTheme>) => (r.ok ? [] : r.errors);

describe("more banner options", () => {
  const all = {
    pattern: "snow",
    layout: "floating",
    shadow: "strong",
    entrance: "slide",
    ticker: true,
    messageSeconds: 10,
    delay: 5,
    devices: "mobile",
    bold: true,
    linkStyle: "button",
    linkBackground: "#facc15",
    linkColor: "#111827",
    newTab: true,
  };

  it("accepts every option at once and keeps them", () => {
    const r = check((t) => Object.assign(t.banner, all));
    expect(errors(r)).toEqual([]);
    expect(r.ok && r.value.banner).toMatchObject(all);
  });

  it("rejects words, numbers and colours outside their lists and ranges", () => {
    const bad: [string, unknown][] = [
      ["pattern", "plaid"],
      ["layout", "sideways"],
      ["shadow", "huge"],
      ["entrance", "explode"],
      ["ticker", "yes"],
      ["messageSeconds", 2],
      ["messageSeconds", 21],
      ["messageSeconds", 5.5],
      ["delay", -1],
      ["delay", 61],
      ["devices", "tv"],
      ["bold", 1],
      ["linkStyle", "pill"],
      ["linkBackground", "red"],
      ["linkColor", "#fff;background:url(x)"],
      ["newTab", "true"],
    ];
    for (const [key, value] of bad) {
      expect(errors(check((t) => (t.banner[key] = value))), `${key}: ${String(value)}`).toEqual([expect.stringContaining(`banner.${key}`)]);
    }
  });
});

describe("more countdown options", () => {
  it("takes long unit names and box colours", () => {
    const r = check((t) => Object.assign(t.countdown, { unitLabels: "long", boxBackground: "#ffffff", boxColor: "#14532d" }));
    expect(errors(r)).toEqual([]);
    expect(r.ok && r.value.countdown).toMatchObject({ unitLabels: "long", boxBackground: "#ffffff", boxColor: "#14532d" });
  });

  it("rejects unknown labels and non-hex box colours", () => {
    expect(errors(check((t) => (t.countdown.unitLabels = "tiny")))).toEqual([expect.stringContaining("countdown.unitLabels")]);
    expect(errors(check((t) => (t.countdown.boxColor = "white")))).toEqual([expect.stringContaining("countdown.boxColor")]);
  });
});

describe("more effect options", () => {
  it("accepts every kind of particle", () => {
    for (const kind of PARTICLE_KINDS) expect(errors(check((t) => (t.particles.kind = kind))), kind).toEqual([]);
  });

  it("takes a direction, a stop time, the pointer and a phone setting", () => {
    const opts = { direction: "up", stopAfter: 30, pointer: true, phones: "fewer" };
    const r = check((t) => Object.assign(t.particles, opts));
    expect(errors(r)).toEqual([]);
    expect(r.ok && r.value.particles).toMatchObject(opts);
  });

  it("rejects values outside the lists and ranges", () => {
    const bad: [string, unknown][] = [
      ["direction", "sideways"],
      ["stopAfter", 0],
      ["stopAfter", 301],
      ["pointer", "on"],
      ["phones", "some"],
    ];
    for (const [key, value] of bad) {
      expect(errors(check((t) => (t.particles[key] = value))), key).toEqual([expect.stringContaining(`particles.${key}`)]);
    }
  });
});

describe("more ornament options", () => {
  const orn = (extra: object) => checkTheme({ ornaments: [{ ...defaultOrnament("star"), ...extra }] });

  it("keeps the new motions, speed, mirroring, shadow, opacity and screen choices", () => {
    for (const motion of ["spin", "pulse", "wiggle", "float"]) expect(errors(orn({ motion })), motion).toEqual([]);
    const r = orn({ motion: "spin", speed: "fast", flip: true, shadow: true, opacity: 60, hideOnDesktop: true });
    expect(errors(r)).toEqual([]);
    expect(r.ok && r.value.ornaments![0]).toMatchObject({ motion: "spin", speed: "fast", flip: true, shadow: true, opacity: 60, hideOnDesktop: true });
  });

  it("drops settings that are the same as leaving them out", () => {
    const r = orn({ speed: "medium", opacity: 100, flip: false, shadow: false, hideOnDesktop: false });
    expect(r.ok && r.value.ornaments![0]).not.toHaveProperty("speed");
    expect(r.ok && r.value.ornaments![0]).not.toHaveProperty("opacity");
    expect(r.ok && r.value.ornaments![0]).not.toHaveProperty("flip");
  });

  it("attaches to the menu, the cart icon and prices", () => {
    for (const target of ["nav", "cart", "prices"]) expect(errors(orn({ target })), target).toEqual([]);
  });

  it("rejects bad values, and hiding on every screen", () => {
    expect(errors(orn({ speed: "warp" })).join()).toContain(".speed");
    expect(errors(orn({ opacity: 10 })).join()).toContain(".opacity");
    expect(errors(orn({ opacity: 50.5 })).join()).toContain(".opacity");
    expect(errors(orn({ flip: "yes" })).join()).toContain(".flip");
    expect(errors(orn({ shadow: 1 })).join()).toContain(".shadow");
    expect(errors(orn({ hideOnMobile: true, hideOnDesktop: true })).join()).toContain("everywhere");
  });
});

describe("more site element options", () => {
  // The custom group also needs the element's name (click-to-pick, Dec 7).
  const rule = (target: string, style: object, decoration?: string) =>
    checkTheme({ elements: [{ target, style, ...(target === "custom" ? { selector: ".promo" } : {}), ...(decoration ? { decoration } : {}) }] });

  it("styles every new group", () => {
    for (const target of ELEMENT_TARGETS) expect(errors(rule(target, { color: "#111111" })), target).toEqual([]);
  });

  it("keeps every new style and decoration", () => {
    const style = {
      hoverBorderColor: "#111111",
      focusColor: "#2563eb",
      shadowColor: "#14532d",
      decorationColor: "#facc15",
      underlineColor: "#dc2626",
      shadow: "hard",
      fontWeight: "bold",
      textTransform: "uppercase",
      letterSpacing: 2,
      underline: "wavy",
      hover: "lift",
      filter: "warm",
    };
    for (const decoration of ["polka", "gingham", "zigzag", "glitter", "ribbon", "frost"]) {
      const r = rule("buttons", style, decoration);
      expect(errors(r), decoration).toEqual([]);
      expect(r.ok && r.value.elements![0]).toEqual({ target: "buttons", style, decoration });
    }
  });

  it("rejects anything that is not one of the listed words, a bounded number or a hex colour", () => {
    const bad: [string, unknown][] = [
      ["focusColor", "blue"],
      ["shadowColor", "#000;x:y"],
      ["decorationColor", "url(x)"],
      ["shadow", "drop"],
      ["fontWeight", 900],
      ["textTransform", "small-caps"],
      ["letterSpacing", 9],
      ["letterSpacing", -1],
      ["underline", "blink"],
      ["hover", "spin"],
      ["filter", "blur(4px)"],
    ];
    for (const [key, value] of bad) expect(errors(rule("buttons", { [key]: value })).join(), key).toContain(`.style.${key}`);
  });
});
