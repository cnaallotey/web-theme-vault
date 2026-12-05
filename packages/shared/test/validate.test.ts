import { describe, expect, it } from "vitest";
import { isAssetKey, isColor, parseUtc, safeHttpUrl, validateSiteConfig, validateTheme } from "../src/index";
import { christmas, demoConfig } from "./fixtures";

const withTheme = (patch: (t: any) => void) => {
  const c = demoConfig();
  patch(c.campaigns[0].theme);
  return validateSiteConfig(c);
};
const errorsOf = (r: ReturnType<typeof validateSiteConfig>) => (r.ok ? [] : r.errors);

describe("validateSiteConfig", () => {
  it("accepts the hand-written demo config", () => {
    const r = validateSiteConfig(demoConfig());
    expect(errorsOf(r)).toEqual([]);
  });

  it("accepts the built-in Christmas theme", () => {
    const e: any = { list: [] };
    validateTheme(christmas().document, "theme", Object.assign(e, { add: (p: string, m: string) => e.list.push(`${p}: ${m}`) }));
    expect(e.list).toEqual([]);
  });

  it("uses the same theme in the demo config as the built-in one, plus a countdown", () => {
    const { countdown, ...rest } = demoConfig().campaigns[0].theme;
    expect(countdown).toBeDefined();
    expect(rest).toEqual(christmas().document);
  });

  it("drops unknown fields instead of passing them through", () => {
    const c = demoConfig();
    c.campaigns[0].theme.banner.onclick = "alert(1)";
    c.campaigns[0].theme.script = "alert(1)";
    c.extra = true;
    const r = validateSiteConfig(c);
    expect(r.ok).toBe(true);
    const json = JSON.stringify(r.ok && r.value);
    expect(json).not.toContain("alert");
    expect(json).not.toContain("extra");
  });

  it("rejects the wrong version or site ID", () => {
    expect(errorsOf(validateSiteConfig({ ...demoConfig(), v: 2 }))).toContain("v: must be 1");
    expect(validateSiteConfig({ ...demoConfig(), siteId: "../x" }).ok).toBe(false);
    expect(validateSiteConfig(null).ok).toBe(false);
    expect(validateSiteConfig("{}").ok).toBe(false);
  });

  it("rejects overlapping campaigns and duplicate IDs", () => {
    const c = demoConfig();
    c.campaigns.push({ ...c.campaigns[0], id: "second", startsAt: "2026-12-26T00:00:00Z", endsAt: "2027-01-02T00:00:00Z" });
    expect(errorsOf(validateSiteConfig(c)).join()).toContain("overlaps");
    c.campaigns[1].startsAt = "2026-12-27T00:00:00Z"; // touching, not overlapping
    expect(validateSiteConfig(c).ok).toBe(true);
    c.campaigns[1].id = c.campaigns[0].id;
    expect(errorsOf(validateSiteConfig(c)).join()).toContain("unique");
  });

  it("rejects end dates on or before start dates", () => {
    const c = demoConfig();
    c.campaigns[0].endsAt = c.campaigns[0].startsAt;
    expect(errorsOf(validateSiteConfig(c)).join()).toContain("must be after startsAt");
  });

  it("rejects bad exclude paths", () => {
    for (const bad of ["account", "/a b", "/<x>", ["/x"].concat(Array(25).fill("/y"))]) {
      const c = demoConfig();
      c.excludePaths = Array.isArray(bad) ? bad : [bad];
      expect(validateSiteConfig(c).ok).toBe(false);
    }
  });
});

describe("theme safety", () => {
  it("only allows http and https links", () => {
    for (const url of ["javascript:alert(1)", "JAVASCRIPT:alert(1)", " javascript:alert(1)", "data:text/html,<b>x</b>", "vbscript:x", "/relative", "//evil.example", "https://user:pw@example.com", "ftp://example.com"]) {
      const r = withTheme((t) => (t.banner.link.url = url));
      expect(r.ok, url).toBe(false);
    }
    expect(withTheme((t) => (t.banner.link.url = "http://example.com/a?b=1")).ok).toBe(true);
  });

  it("only allows hex colours, so no CSS can be injected", () => {
    for (const bad of ["red", "#fff;}body{display:none", "#ffff ff", "rgb(0,0,0)", "var(--x)", "#12345", "url(x)", 0]) {
      expect(withTheme((t) => (t.elements[0].style.background = bad)).ok, String(bad)).toBe(false);
      expect(withTheme((t) => (t.banner.background = bad)).ok, String(bad)).toBe(false);
    }
    for (const ok of ["#fff", "#ffff", "#a1b2c3", "#a1b2c3d4"]) expect(isColor(ok)).toBe(true);
  });

  it("only allows known targets, decorations and bounded numbers", () => {
    expect(withTheme((t) => (t.elements[0].target = "body > *")).ok).toBe(false);
    expect(withTheme((t) => (t.elements[0].decoration = "url(x)")).ok).toBe(false);
    expect(withTheme((t) => (t.elements[0].style.borderRadius = 49)).ok).toBe(false);
    expect(withTheme((t) => (t.elements[0].style.borderRadius = 2.5)).ok).toBe(false);
    expect(withTheme((t) => (t.elements[0].style.borderWidth = -1)).ok).toBe(false);
    expect(withTheme((t) => (t.elements[0].style.borderStyle = "solid;color:red")).ok).toBe(false);
    expect(withTheme((t) => t.elements.push({ target: "buttons", style: { color: "#000" } })).ok).toBe(false);
    expect(withTheme((t) => (t.elements[1] = { target: "links", style: {} })).ok).toBe(false);
  });

  it("keeps banner text as plain text with limits", () => {
    expect(withTheme((t) => (t.banner.text = "<img src=x onerror=alert(1)>")).ok).toBe(true); // shown as text, see embed tests
    expect(withTheme((t) => (t.banner.text = "")).ok).toBe(false);
    expect(withTheme((t) => (t.banner.text = "   ")).ok).toBe(false);
    expect(withTheme((t) => (t.banner.text = "x".repeat(201))).ok).toBe(false);
    expect(withTheme((t) => (t.banner.text = "line\nbreak")).ok).toBe(false);
    expect(withTheme((t) => (t.banner.text = "sep arator")).ok).toBe(false);
    expect(withTheme((t) => (t.banner.link.label = "x".repeat(41))).ok).toBe(false);
  });

  it("requires a banner for a countdown", () => {
    expect(errorsOf(withTheme((t) => delete t.banner)).join()).toContain("needs a banner");
  });

  it("only allows safe artwork keys", () => {
    for (const ok of ["star.svg", "placeholder/christmas/star.svg", "a_b/c-d.webp"]) expect(isAssetKey(ok), ok).toBe(true);
    for (const bad of ["../star.svg", "a/../b.svg", "/star.svg", "star.html", "Star.svg", "a//b.png", "a/.b.png", "x.svg?y"]) {
      expect(isAssetKey(bad), bad).toBe(false);
    }
  });

  it("normalises safe URLs", () => {
    expect(safeHttpUrl("HTTPS://Example.com")).toBe("https://example.com/");
    expect(safeHttpUrl("https://" + "a".repeat(2050) + ".com")).toBeNull();
  });
});

describe("parseUtc", () => {
  it("accepts UTC instants only", () => {
    expect(parseUtc("2026-12-25T00:00:00Z")).toBe(Date.UTC(2026, 11, 25));
    expect(parseUtc("2026-12-25T00:00Z")).toBe(Date.UTC(2026, 11, 25));
    expect(parseUtc("2026-12-25T00:00:00.123Z")).toBe(Date.UTC(2026, 11, 25, 0, 0, 0, 123));
  });

  it("rejects local times, offsets and impossible dates", () => {
    for (const bad of ["2026-12-25T00:00:00", "2026-12-25", "2026-12-25T00:00:00+01:00", "2026-02-30T00:00:00Z", "2026-13-01T00:00:00Z", "2026-12-25T24:00:00Z", "Dec 25 2026", 1766620800000]) {
      expect(parseUtc(bad), String(bad)).toBeNull();
    }
  });
});
