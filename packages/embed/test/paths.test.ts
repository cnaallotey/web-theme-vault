import { describe, expect, it } from "vitest";
import { isExcludedPath } from "../src/paths";

describe("checkout pages", () => {
  it("skips common checkout and cart paths by default", () => {
    for (const p of ["/checkout", "/checkout/", "/checkouts/c/abc", "/cart", "/cart.php", "/en/basket", "/payment/step-2", "/order/123", "/orders", "/CHECKOUT"]) {
      expect(isExcludedPath(p), p).toBe(true);
    }
  });

  it("leaves other pages alone", () => {
    for (const p of ["/", "/shop", "/checkout-guide", "/blog/carts-and-horses", "/cartoon", "/reorder"]) {
      expect(isExcludedPath(p), p).toBe(false);
    }
  });

  it("adds the site's own exclude list as path prefixes", () => {
    expect(isExcludedPath("/account", ["/account"])).toBe(true);
    expect(isExcludedPath("/account/orders-history", ["/account/"])).toBe(true);
    expect(isExcludedPath("/accounts", ["/account"])).toBe(false);
    expect(isExcludedPath("/anything", ["/"])).toBe(true);
  });
});
