import { describe, expect, it } from "vitest";
import { boot, readSiteId } from "../src/boot";

describe("readSiteId", () => {
  it("reads a valid data-site attribute", () => {
    const s = document.createElement("script");
    s.setAttribute("data-site", "abcDEF12");
    expect(readSiteId(s)).toBe("abcDEF12");
  });

  it("ignores a missing or malformed attribute", () => {
    const s = document.createElement("script");
    expect(readSiteId(s)).toBeNull();
    s.setAttribute("data-site", "<img onerror=x>");
    expect(readSiteId(s)).toBeNull();
    expect(readSiteId(null)).toBeNull();
  });
});

describe("boot", () => {
  it("never throws, even when the document is broken", () => {
    const broken = {
      get currentScript(): never {
        throw new Error("boom");
      },
    } as unknown as Document;
    expect(() => boot(broken)).not.toThrow();
  });
});
