import { describe, expect, it } from "vitest";
import { normalizeDomain } from "../lib/server/domain";

describe("normalizeDomain", () => {
  it("accepts what owners usually paste", () => {
    expect(normalizeDomain("shop.example.com")).toBe("shop.example.com");
    expect(normalizeDomain("  https://Shop.Example.com/path?x=1 ")).toBe("shop.example.com");
    expect(normalizeDomain("http://www.example.co.uk:8080")).toBe("www.example.co.uk");
    expect(normalizeDomain("example.com.")).toBe("example.com");
    expect(normalizeDomain("localhost")).toBe("localhost");
  });

  it("rejects anything that is not a host name", () => {
    for (const bad of ["", "shop", "javascript:alert(1)", "ftp://example.com", "user:pw@example.com", "10.0.0.1", "[::1]", "a_b.example.com", "-x.example.com"]) {
      expect(normalizeDomain(bad), bad).toBeNull();
    }
  });
});
