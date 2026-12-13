import { describe, expect, it } from "vitest";
import { REPORT_EVENTS } from "@theme/shared";
import { anchor, ARTICLES, blockText, findArticle, parseInline, safeHref, searchHelp, SECTIONS, type Article, type Block } from "../lib/help";
import { TIPS } from "../lib/help/tips";
import { installSnippet } from "../lib/install-snippet";

/** The help centre and in-app tips (added Dec 12). */

const CTX = { delivery: "https://cdn.example.test", app: "https://app.example.test" };
// Signed-in or public pages that help may link to, besides /help itself.
const APP_PATHS = ["/sites", "/planner", "/reports", "/clients", "/team", "/themes", "/activity", "/billing", "/client/signin", "/privacy", "/terms"];

const texts = (b: Block): string[] => {
  if ("p" in b) return [b.p];
  if ("note" in b) return [b.note];
  if ("ul" in b) return b.ul;
  if ("ol" in b) return b.ol;
  if ("table" in b) return b.table.rows.flat();
  return [];
};
const anchorsOf = (a: Article) => new Set(a.body(CTX).flatMap((b) => ("h2" in b ? [anchor(b.h2)] : [])));

/** Whether a link inside help goes somewhere real: an article (and heading), a section of the front page, or a dashboard page. */
function resolves(href: string): boolean {
  const [path, hash] = href.split("#") as [string, string | undefined];
  if (path === "/help") return !hash || hash in SECTIONS;
  if (path.startsWith("/help/")) {
    const a = findArticle(path.slice(6));
    return !!a && (!hash || anchorsOf(a).has(hash));
  }
  if (path === "/team" && hash === "emails") return true;
  return APP_PATHS.includes(path) && !hash;
}

describe("help articles", () => {
  it("have unique slugs, a known section, and a short summary", () => {
    expect(new Set(ARTICLES.map((a) => a.slug)).size).toBe(ARTICLES.length);
    for (const a of ARTICLES) {
      expect(a.slug, a.slug).toMatch(/^[a-z0-9-]+$/);
      expect(Object.keys(SECTIONS)).toContain(a.section);
      expect(a.summary.length, a.slug).toBeLessThanOrEqual(160);
      expect(a.body(CTX).length, a.slug).toBeGreaterThan(0);
    }
    for (const s of Object.keys(SECTIONS)) expect(ARTICLES.some((a) => a.section === s), s).toBe(true);
  });

  it("link only to pages and headings that exist", () => {
    const broken: string[] = [];
    let checked = 0;
    for (const a of ARTICLES) {
      for (const t of a.body(CTX).flatMap(texts)) {
        for (const p of parseInline(t)) {
          if (!("link" in p)) continue;
          checked++;
          if (!resolves(p.href)) broken.push(`${a.slug}: ${p.href}`);
        }
        // A link mark that did not become a link (an unsafe address) is a mistake in the text.
        expect(t, a.slug).not.toMatch(/\]\((?!\/|#|https:)/);
      }
    }
    expect(broken).toEqual([]);
    expect(checked).toBeGreaterThan(30);
    // And the checker itself catches a wrong slug or heading.
    expect(resolves("/help/no-such-page")).toBe(false);
    expect(resolves("/help/install#no-such-heading")).toBe(false);
    expect(resolves("/help/install#shopify")).toBe(true);
  });

  it("use the same install line as the site page, with the right host", () => {
    for (const slug of ["install", "script-tag"]) {
      const code = findArticle(slug)!.body(CTX).find((b): b is Extract<Block, { code: string }> => "code" in b)!;
      expect(code.code).toBe(installSnippet(CTX.delivery, "YOUR_SITE_ID"));
    }
    expect(findArticle("csp")!.body(CTX).map(blockText).join(" ")).toContain(CTX.delivery);
  });

  it("list every report event the script sends", () => {
    const privacy = findArticle("privacy")!.body(CTX).map(blockText).join(" ");
    for (const [code, name] of Object.entries(REPORT_EVENTS)) {
      expect(privacy).toContain(code);
      expect(privacy).toContain(name);
    }
  });
});

describe("help text marks", () => {
  it("turn only safe addresses into links", () => {
    expect(parseInline("See [this](/help/install) and `code` and **bold**.")).toEqual([
      { text: "See " },
      { link: "this", href: "/help/install" },
      { text: " and " },
      { code: "code" },
      { text: " and " },
      { bold: "bold" },
      { text: "." },
    ]);
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "//evil.example", "http://plain.example", "/\\evil", "#Bad Anchor"]) expect(safeHref(bad), bad).toBe(false);
    expect(parseInline("[x](javascript:alert(1))").some((p) => "link" in p)).toBe(false);
    for (const good of ["/help/install", "#a-b", "https://example.com/x"]) expect(safeHref(good), good).toBe(true);
  });

  it("keep HTML-looking text as text", () => {
    expect(parseInline('<img src=x onerror="alert(1)">')).toEqual([{ text: '<img src=x onerror="alert(1)">' }]);
  });
});

describe("help search", () => {
  it("finds articles by title first, needing every word", () => {
    expect(searchHelp("easter")[0]?.slug).toBe("holiday-planner");
    expect(searchHelp("content security policy")[0]?.slug).toBe("csp");
    expect(searchHelp("approval link").map((a) => a.slug)).toContain("clients-approvals");
    expect(searchHelp("shopify")[0]?.slug).toBe("install");
    expect(searchHelp("zebra quantum")).toEqual([]);
    expect(searchHelp("  ")).toEqual([]);
  });
});

describe("in-app tips", () => {
  it("have unique ids and link to real help", () => {
    const tips = Object.values(TIPS);
    expect(new Set(tips.map((t) => t.id)).size).toBe(tips.length);
    for (const t of tips) expect(resolves(t.href), `${t.id}: ${t.href}`).toBe(true);
  });
});
