/**
 * Pages where nothing runs. Spec: no effects on checkout pages by default.
 * Matches a path segment (optionally plural, optionally with an extension):
 * /checkout, /checkouts/abc, /cart, /cart.php, /basket, /payment, /order/123.
 * Does not match /checkout-guide or /blog/carts-and-horses.
 */
const CHECKOUT = /(?:^|\/)(?:checkout|cart|basket|payment|order)s?(?:[/.]|$)/i;

export function isExcludedPath(pathname: string, extra: readonly string[] = []): boolean {
  if (CHECKOUT.test(pathname)) return true;
  return extra.some((prefix) => {
    const base = prefix.endsWith("/") ? prefix.slice(0, -1) : prefix;
    return pathname === base || pathname.startsWith(base + "/") || (base === "" && pathname.startsWith("/"));
  });
}
