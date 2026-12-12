import { describe, expect, it } from "vitest";
import {
  checkTheme,
  defaultOrnament,
  fontFaceCss,
  fontFamily,
  isFontRef,
  isUploadImageKey,
  sniffUpload,
  uploadName,
  validateSiteConfig,
} from "../src/index";

/** Uploaded pictures and fonts, picture ornaments and holiday logos (added Dec 7). */

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? Array.from(new TextEncoder().encode(p)) : p)));

const PIC = "u/k3j2h5g4f6d7s8a9b0c1.png";
const FONT = "u/a1b2c3d4e5f6a7b8c9d0.woff2";

describe("what a file is, from its contents", () => {
  it("knows pictures and fonts by their first bytes, whatever the name", () => {
    const cases: [Uint8Array, string][] = [
      [bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]), "png"],
      [bytes([0xff, 0xd8, 0xff, 0xe0]), "jpg"],
      [bytes("GIF89a.."), "gif"],
      [bytes("RIFF", [1, 2, 3, 4], "WEBPVP8 "), "webp"],
      [bytes("wOF2...."), "woff2"],
      [bytes("wOFF...."), "woff"],
      [bytes([0, 1, 0, 0, 0, 9]), "ttf"],
      [bytes("OTTO...."), "otf"],
      [bytes('<svg xmlns="http://www.w3.org/2000/svg"/>'), "svg"],
      [bytes('﻿<?xml version="1.0"?>\n<!-- made by hand -->\n<!DOCTYPE svg>\n<svg viewBox="0 0 1 1"></svg>'), "svg"],
    ];
    for (const [b, ext] of cases) expect(sniffUpload(b)?.ext, ext).toBe(ext);
    expect(sniffUpload(bytes("wOF2"))).toMatchObject({ kind: "font", contentType: "font/woff2" });
    expect(sniffUpload(bytes("<svg/>"))).toMatchObject({ kind: "image", contentType: "image/svg+xml" });
  });

  it("refuses everything else: HTML, scripts, text, broken UTF-8, RIFF that is not WebP", () => {
    for (const b of [
      bytes("<html><svg></svg></html>"),
      bytes("<script>alert(1)</script>"),
      bytes("hello"),
      bytes("RIFF", [1, 2, 3, 4], "WAVEfmt "),
      bytes([0x3c, 0x73, 0x76, 0x67, 0xff, 0xfe]),
      bytes("%PDF-1.7"),
      bytes(""),
    ]) {
      expect(sniffUpload(b)).toBeNull();
    }
  });

  it("does not trip on a character cut at the 2048-byte mark", () => {
    const svg = `<svg>${"é".repeat(1100)}</svg>`;
    expect(new TextEncoder().encode(svg).length).toBeGreaterThan(2048);
    expect(sniffUpload(bytes(svg))?.ext).toBe("svg");
  });

  it("makes a tidy display name", () => {
    expect(uploadName("Holiday logo.final.PNG")).toBe("Holiday logo.final");
    expect(uploadName("<b>evil</b>.svg")).toBe("b evil b");
    expect(uploadName(".svg")).toBe("Untitled");
    expect(uploadName("x".repeat(100)).length).toBe(60);
  });
});

describe("uploaded fonts", () => {
  it("are font refs only with an upload key and a font extension", () => {
    expect(isFontRef(FONT)).toBe(true);
    expect(isFontRef("lobster")).toBe(true);
    for (const bad of ["u/abc.woff2", "u/k3j2h5g4f6d7s8a9b0c1.png", "u/K3J2H5G4F6D7S8A9B0C1.woff2", "u/../x.woff2", "x/k3j2h5g4f6d7s8a9b0c1.woff2"]) {
      expect(isFontRef(bad), bad).toBe(false);
    }
  });

  it("get their own family name and @font-face from the delivery origin", () => {
    expect(fontFamily(FONT)).toBe('"tp-a1b2c3d4e5f6a7b8c9d0",system-ui,sans-serif');
    const css = fontFaceCss("https://cdn.example.com", [FONT]);
    expect(css).toContain('font-family:"tp-a1b2c3d4e5f6a7b8c9d0"');
    expect(css).toContain(`src:url("https://cdn.example.com/v1/assets/${FONT}")`);
  });

  it("can be used anywhere a font goes, and nothing else can", () => {
    const ok = checkTheme({
      banner: { text: "Sale", position: "top", background: "#000000", color: "#ffffff", font: FONT },
      popup: { title: "Hi", text: "There", trigger: "time", position: "center", background: "#ffffff", color: "#000000", font: FONT },
      elements: [{ target: "headings", style: { font: FONT } }],
    });
    expect(ok.ok ? [] : ok.errors).toEqual([]);
    const bad = checkTheme({ banner: { text: "Sale", position: "top", background: "#000000", color: "#ffffff", font: "u/../../etc.woff2" } });
    expect(bad.ok).toBe(false);
  });
});

describe("pictures", () => {
  it("use upload keys only", () => {
    expect(isUploadImageKey(PIC)).toBe(true);
    for (const bad of ["placeholder/christmas/star.svg", "u/short.png", FONT, "u/k3j2h5g4f6d7s8a9b0c1.html"]) expect(isUploadImageKey(bad), bad).toBe(false);
  });

  it("can be the banner icon", () => {
    expect(checkTheme({ banner: { text: "Sale", position: "top", background: "#000000", color: "#ffffff", icon: PIC } }).ok).toBe(true);
  });

  it("make a 'Your own picture' ornament, which needs one", () => {
    const o = { ...defaultOrnament("picture"), image: PIC };
    const r = checkTheme({ ornaments: [o] });
    expect(r.ok && r.value.ornaments?.[0]).toMatchObject({ art: "picture", image: PIC, target: "logo" });
    expect(checkTheme({ ornaments: [defaultOrnament("picture")] }).ok).toBe(false);
    expect(checkTheme({ ornaments: [{ ...defaultOrnament("picture"), image: "placeholder/christmas/star.svg" }] }).ok).toBe(false);
  });

  it("are dropped from built-in art, which has its own", () => {
    const r = checkTheme({ ornaments: [{ ...defaultOrnament("santa-hat"), image: PIC }] });
    expect(r.ok && r.value.ornaments?.[0]?.image).toBeUndefined();
  });
});

describe("holiday logo", () => {
  it("takes an uploaded picture and an optional ID or class", () => {
    const r = checkTheme({ logo: { image: PIC, selector: "#site-logo", extra: 1 } });
    expect(r.ok && r.value.logo).toEqual({ image: PIC, selector: "#site-logo" });
    expect(checkTheme({ logo: { image: PIC } }).ok).toBe(true);
  });

  it("refuses built-in art, links and selectors that are not one plain ID or class", () => {
    for (const logo of [
      { image: "placeholder/christmas/star.svg" },
      { image: "https://evil.example/x.png" },
      { image: PIC, selector: "header img" },
      { image: PIC, selector: "#a,#b" },
      { image: PIC, selector: "" },
      "u/k3j2h5g4f6d7s8a9b0c1.png",
    ]) {
      expect(checkTheme({ logo }).ok, JSON.stringify(logo)).toBe(false);
    }
  });

  it("reaches the published config", () => {
    const r = validateSiteConfig({
      v: 1,
      siteId: "abcdefghijklmnop",
      campaigns: [{ id: "c1", startsAt: "2026-12-01T00:00:00.000Z", endsAt: "2027-01-01T00:00:00.000Z", theme: { logo: { image: PIC } } }],
    });
    expect(r.ok && r.value.campaigns[0]?.theme.logo).toEqual({ image: PIC });
  });
});
