/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";

/**
 * Static guard: the account check is easy to forget on a new page or action,
 * so every dashboard page and every exported dashboard action is checked here.
 * The data layer also scopes every query by account (see access-control.test.ts);
 * this makes sure nothing reaches it without a signed-in account.
 */
const pages = import.meta.glob("../app/\\(app\\)/**/page.tsx", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const layouts = import.meta.glob("../app/\\(app\\)/layout.tsx", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const actions = import.meta.glob("../app/\\(app\\)/actions.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

describe("dashboard route guards", () => {
  it("finds the dashboard files", () => {
    expect(Object.keys(pages).length).toBeGreaterThanOrEqual(5);
    expect(Object.keys(layouts)).toHaveLength(1);
    expect(Object.keys(actions)).toHaveLength(1);
  });

  it.each(Object.entries({ ...pages, ...layouts }))("%s calls requireAccount()", (_path, source) => {
    expect(source).toMatch(/await requireAccount\(\)/);
  });

  it("every exported action goes through run(), which checks origin and account", () => {
    const source = Object.values(actions)[0]!;
    expect(source.startsWith('"use server"')).toBe(true);
    expect(source).toMatch(/await assertSameOrigin\(\);\s*return await fn\(await requireAccount\(\)\)/);
    const bodies = source.split(/\nexport async function /).slice(1);
    expect(bodies.length).toBeGreaterThanOrEqual(10);
    for (const body of bodies) {
      const name = body.slice(0, body.indexOf("("));
      expect(body, name).toMatch(/(await |return )run(<[^>]+>)?\(async \(s\)/);
    }
  });
});
