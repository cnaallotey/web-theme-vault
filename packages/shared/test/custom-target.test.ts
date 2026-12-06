import { describe, expect, it } from "vitest";
import { checkTheme, defaultOrnament, isCustomSelector } from "../src/index";

/** Ornaments on an element the owner names by ID or class. */

const check = (o: Record<string, unknown>) => checkTheme({ ornaments: [{ ...defaultOrnament("star"), target: "custom", ...o }] });
const errors = (r: ReturnType<typeof checkTheme>) => (r.ok ? [] : r.errors);

describe("custom ornament targets", () => {
  it("accepts one ID or one or more classes on the same element", () => {
    for (const sel of ["#hero-logo", "#_main", "#-x", ".add-to-cart", ".btn.primary", ".a1.b_2.c-3", ".-negative"]) {
      expect(isCustomSelector(sel), sel).toBe(true);
    }
    const r = check({ selector: ".btn.primary" });
    expect(errors(r)).toEqual([]);
    expect(r.ok && r.value.ornaments![0]).toMatchObject({ target: "custom", selector: ".btn.primary" });
  });

  it("rejects anything but a plain ID or class lookup", () => {
    const bad = [
      "",
      "hero",
      "button",
      "*",
      "#hero .btn",
      ".a,.b",
      ".a > .b",
      "#a#b",
      "#hero.btn",
      "[onclick]",
      ".btn:hover",
      ":has(.x)",
      ".btn::before",
      "#1abc",
      ".2col",
      "#--x",
      ".a\\:b",
      "#a\n",
      ".é",
      `#${"a".repeat(100)}`,
      42,
      null,
    ];
    for (const sel of bad) expect(isCustomSelector(sel), JSON.stringify(sel)).toBe(false);
    expect(errors(check({ selector: "[onclick]" }))).toEqual([expect.stringContaining("ornaments[0].selector")]);
  });

  it("needs a selector for a custom target", () => {
    expect(errors(check({}))).toEqual([expect.stringContaining("ornaments[0].selector")]);
  });

  it("drops a selector given with any other target", () => {
    const r = checkTheme({ ornaments: [{ ...defaultOrnament("star", "logo"), selector: "#hero" }] });
    expect(errors(r)).toEqual([]);
    expect(r.ok && r.value.ornaments![0]!.selector).toBeUndefined();
  });
});
