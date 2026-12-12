import { describe, expect, it } from "vitest";
import { checkTheme } from "../src/index";

/** Site element rules on an element the owner names or picks (click-to-pick, Dec 7). */

const style = { color: "#b91c1c" };
const check = (...elements: Record<string, unknown>[]) => checkTheme({ elements });
const errors = (r: ReturnType<typeof checkTheme>) => (r.ok ? [] : r.errors);

describe("custom site element rules", () => {
  it("accept an ID or classes, several of them, next to preset groups", () => {
    const r = check({ target: "buttons", style }, { target: "custom", selector: "#hero", style }, { target: "custom", selector: ".promo.box", style });
    expect(errors(r)).toEqual([]);
    expect(r.ok && r.value.elements).toEqual([
      { target: "buttons", style },
      { target: "custom", selector: "#hero", style },
      { target: "custom", selector: ".promo.box", style },
    ]);
  });

  it("refuse a missing or unsafe selector", () => {
    for (const selector of [undefined, "", "div", "#a .b", ".a,.b", "[onclick]", "#x{}", "."+"a".repeat(100)]) {
      expect(errors(check({ target: "custom", selector, style })).join(" "), String(selector)).toContain("elements[0].selector");
    }
  });

  it("refuse the same element twice", () => {
    expect(errors(check({ target: "custom", selector: ".promo", style }, { target: "custom", selector: ".promo", style }))).toEqual([
      "theme.elements[1].target: .promo is already styled by another rule",
    ]);
  });

  it("drop a selector given with a preset group", () => {
    const r = check({ target: "links", selector: ".x", style });
    expect(r.ok && r.value.elements).toEqual([{ target: "links", style }]);
  });
});
