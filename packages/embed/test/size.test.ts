import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs build helper without type declarations
import { checkSize, LIMIT_BYTES } from "../scripts/size.mjs";

describe("size budget check", () => {
  const dir = mkdtempSync(join(tmpdir(), "embed-size-"));

  it("passes a small file", () => {
    const f = join(dir, "small.js");
    writeFileSync(f, "console.log(1)");
    expect(checkSize(f)).toBe(true);
  });

  it("fails a file whose gzip size is over 15 KB", () => {
    const f = join(dir, "big.js");
    // Random-ish text compresses poorly, so it stays over the limit.
    let s = "";
    for (let i = 0; s.length < LIMIT_BYTES * 4; i++) s += Math.random().toString(36);
    writeFileSync(f, s);
    expect(checkSize(f)).toBe(false);
  });
});
