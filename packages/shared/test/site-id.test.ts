import { describe, expect, it } from "vitest";
import { isValidSiteId, siteConfigKey } from "../src/index";

describe("site IDs", () => {
  it("accepts URL-safe IDs of 8 to 64 characters", () => {
    expect(isValidSiteId("abcDEF12")).toBe(true);
    expect(isValidSiteId("a".repeat(64))).toBe(true);
    expect(isValidSiteId("site_id-0001")).toBe(true);
  });

  it("rejects anything else", () => {
    for (const bad of ["", "short", "a".repeat(65), "../etc/passwd", "site id 01", "site:abcdefgh", 42, null, undefined]) {
      expect(isValidSiteId(bad)).toBe(false);
    }
  });

  it("builds the KV key from the spec", () => {
    expect(siteConfigKey("abcDEF12")).toBe("site:abcDEF12");
  });
});
