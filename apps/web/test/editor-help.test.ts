import type { ThemeDocument } from "@theme/shared";
import { describe, expect, it } from "vitest";
import { parseHex, toHex6 } from "../lib/client/colour-code";
import { sameTheme } from "../lib/client/theme-sections";

/** Helpers behind the theme editor's colour codes and unsaved-changes warning (Dec 12). */

describe("typed colour codes", () => {
  it("accepts six or three digits, with or without #, in any case", () => {
    expect(parseHex("#C62828")).toBe("#c62828");
    expect(parseHex("c62828")).toBe("#c62828");
    expect(parseHex(" #fff ")).toBe("#ffffff");
    expect(parseHex("abc")).toBe("#aabbcc");
  });

  it("refuses what is not a colour code", () => {
    for (const v of ["", "#", "#12", "#12345", "#1234567", "red", "#ggg000", "rgb(0,0,0)"]) expect(parseHex(v), v).toBeNull();
  });

  it("gives the colour picker the six digits it needs", () => {
    expect(toHex6("#abc")).toBe("#aabbcc");
    expect(toHex6("#abcd")).toBe("#aabbcc");
    expect(toHex6("#11223344")).toBe("#112233");
    expect(toHex6(undefined, "#ffffff")).toBe("#ffffff");
  });
});

describe("unsaved changes", () => {
  const doc: ThemeDocument = { accent: "#c62828", banner: { text: "Sale", position: "top", background: "#000000", color: "#ffffff" } };

  it("ignores key order and keys left undefined, as the server may return them", () => {
    const fromServer = JSON.parse('{"banner":{"color":"#ffffff","background":"#000000","position":"top","text":"Sale"},"accent":"#c62828"}');
    expect(sameTheme(doc, fromServer)).toBe(true);
    expect(sameTheme(doc, { ...doc, popup: undefined })).toBe(true);
  });

  it("notices real changes, including in lists", () => {
    expect(sameTheme(doc, { ...doc, accent: "#000000" })).toBe(false);
    expect(sameTheme({ ...doc, banner: { ...doc.banner!, messages: ["a", "b"] } }, { ...doc, banner: { ...doc.banner!, messages: ["b", "a"] } })).toBe(false);
  });
});
