import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkTheme } from "../src/index";
import { contrastRatio } from "../src/contrast";
import { readJson } from "./fixtures";

const root = join(import.meta.dirname, "../../..");
const migrations = readdirSync(join(root, "migrations"))
  .filter((f) => f.endsWith(".sql"))
  .map((f) => readFileSync(join(root, "migrations", f), "utf8"))
  .join("\n");

describe("built-in themes", () => {
  for (const file of readdirSync(join(root, "themes")).filter((f) => f.endsWith(".json"))) {
    it(`${file} is valid and matches its migration (run npm run themes:migration if not)`, () => {
      const theme = readJson(`themes/${file}`);
      const checked = checkTheme(theme.document);
      expect(checked.ok ? [] : checked.errors).toEqual([]);
      const sql = JSON.stringify(checked.ok && checked.value).replaceAll("'", "''");
      expect(migrations).toContain(`'builtin-${theme.id}'`);
      expect(migrations).toContain(sql);
    });

    it(`${file} text meets WCAG AA contrast (4.5:1)`, () => {
      const doc = readJson(`themes/${file}`).document;
      const pairs: [string, string, string][] = [];
      if (doc.banner) pairs.push(["banner", doc.banner.color, doc.banner.background]);
      for (const { target, style: s } of doc.elements ?? []) {
        if (s.color && s.background) pairs.push([target, s.color, s.background]);
        const hoverFg = s.hoverColor ?? s.color;
        const hoverBg = s.hoverBackground ?? s.background;
        if ((s.hoverColor || s.hoverBackground) && hoverFg && hoverBg) pairs.push([`${target}:hover`, hoverFg, hoverBg]);
        // Text without its own background sits on the site's page: assume a white page.
        if (!s.background) {
          if (s.color) pairs.push([`${target} on a white page`, s.color, "#ffffff"]);
          if (s.hoverColor) pairs.push([`${target}:hover on a white page`, s.hoverColor, "#ffffff"]);
        }
      }
      const failing = pairs
        .map(([what, fg, bg]) => [what, fg, bg, contrastRatio(fg, bg)] as const)
        .filter(([, , , ratio]) => ratio < 4.5)
        .map(([what, fg, bg, ratio]) => `${what}: ${fg} on ${bg} is ${ratio.toFixed(2)}:1`);
      expect(failing).toEqual([]);
    });
  }

  it("contrast helper matches known values", () => {
    expect(contrastRatio("#000", "#fff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
    expect(contrastRatio("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
  });
});
