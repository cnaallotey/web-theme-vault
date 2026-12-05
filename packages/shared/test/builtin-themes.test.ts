import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkTheme } from "../src/index";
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
  }
});
