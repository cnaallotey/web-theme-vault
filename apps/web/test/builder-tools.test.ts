import type { ThemeDocument } from "@theme/shared";
import { describe, expect, it } from "vitest";
import { HISTORY_LIMIT, MERGE_MS, record, redo, startHistory, undo } from "../lib/client/history";
import { readThemeFile, THEME_FILE_MAX_CHARS, themeFileName, themeFileText } from "../lib/client/theme-file";
import { resetSection, sectionChanged } from "../lib/client/theme-sections";

describe("undo and redo", () => {
  it("steps back and forward through separate edits", () => {
    let h = startHistory("a");
    h = record(h, "b", 1000);
    h = record(h, "c", 1000 + MERGE_MS + 1);
    expect(h.present).toBe("c");
    h = undo(h);
    expect(h.present).toBe("b");
    h = undo(h);
    expect(h.present).toBe("a");
    expect(undo(h)).toBe(h);
    h = redo(redo(h));
    expect(h.present).toBe("c");
    expect(redo(h)).toBe(h);
  });

  it("merges quick edits into one step, so one undo takes back a whole gesture", () => {
    let h = startHistory("");
    for (const [i, text] of ["S", "Sa", "Sal", "Sale"].entries()) h = record(h, text, 1000 + i * 100);
    expect(h.present).toBe("Sale");
    expect(undo(h).present).toBe("");
  });

  it("never merges into a step that was just undone, imported or reset", () => {
    let h = startHistory("a");
    h = record(h, "b", 1000);
    h = undo(h);
    h = record(h, "x", 1001);
    expect(undo(h).present).toBe("a");
    h = record(h, "imported", 1002, 0);
    h = record(h, "edited", 1003);
    expect(undo(h).present).toBe("imported");
  });

  it("clears redo after a new edit", () => {
    let h = record(startHistory("a"), "b", 1000);
    h = undo(h);
    h = record(h, "c", 5000);
    expect(h.future).toEqual([]);
  });

  it("keeps a bounded number of steps", () => {
    let h = startHistory(0);
    for (let i = 1; i <= HISTORY_LIMIT + 20; i++) h = record(h, i, i * 10_000);
    expect(h.past.length).toBe(HISTORY_LIMIT);
  });
});

describe("resetting one section", () => {
  const saved: ThemeDocument = {
    accent: "#c62828",
    banner: { text: "Saved", position: "top", background: "#000000", color: "#ffffff" },
    particles: { kind: "snow", density: "low" },
  };

  it("puts back only that section", () => {
    const doc: ThemeDocument = { ...saved, accent: "#0000ff", banner: { ...saved.banner!, text: "Changed" } };
    expect(sectionChanged(doc, saved, "banner")).toBe(true);
    expect(sectionChanged(doc, saved, "effect")).toBe(false);
    const next = resetSection(doc, saved, "banner");
    expect(next.banner?.text).toBe("Saved");
    expect(next.accent).toBe("#0000ff");
  });

  it("removes a section the saved theme did not have", () => {
    const doc: ThemeDocument = { ...saved, ornaments: [{ art: "star", target: "logo", anchor: "top", size: 20 }] };
    expect(resetSection(doc, saved, "ornaments").ornaments).toBeUndefined();
  });

  it("drops the countdown and a banner-only effect when the banner goes", () => {
    const noBanner: ThemeDocument = { particles: { kind: "snow", density: "low" } };
    const doc: ThemeDocument = { ...saved, countdown: { target: "2026-12-25T00:00:00Z", label: "In" }, particles: { kind: "snow", density: "low", area: "banner" } };
    const next = resetSection(doc, noBanner, "banner");
    expect(next.banner).toBeUndefined();
    expect(next.countdown).toBeUndefined();
    expect(next.particles).toEqual({ kind: "snow", density: "low" });
  });

  it("copies the saved value, so later edits never change the saved version", () => {
    const next = resetSection({}, saved, "banner");
    next.banner!.text = "Edited";
    expect(saved.banner!.text).toBe("Saved");
  });
});

describe("theme files", () => {
  const doc: ThemeDocument = { accent: "#c62828", banner: { text: "Sale on", position: "top", background: "#000000", color: "#ffffff" } };

  it("round-trips a theme", () => {
    const r = readThemeFile(themeFileText("My Christmas", doc));
    expect(r).toEqual({ ok: true, name: "My Christmas", document: doc });
  });

  it("also reads a bare theme document", () => {
    expect(readThemeFile(JSON.stringify(doc))).toEqual({ ok: true, document: doc });
  });

  it("names files safely", () => {
    expect(themeFileName("My Christmas!")).toBe("my-christmas.themejs.json");
    expect(themeFileName("../../etc")).toBe("etc.themejs.json");
    expect(themeFileName("★")).toBe("theme.themejs.json");
  });

  it("runs the theme validator, so a file can hold only what a theme can", () => {
    const bad = { ...doc, banner: { ...doc.banner, link: { url: "javascript:alert(1)", label: "Go" } } };
    const r = readThemeFile(JSON.stringify({ format: "themejs-theme", version: 1, name: "x", document: bad }));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors[0]).toContain("banner.link.url");
  });

  it("drops fields a theme does not have", () => {
    const r = readThemeFile(JSON.stringify({ ...doc, script: "alert(1)", accountId: "acc_1" }));
    expect(r.ok && JSON.stringify(r.document)).not.toMatch(/alert|acc_1/);
  });

  it("rejects files that are not themes", () => {
    for (const text of ["not json", "[]", "null", JSON.stringify({ format: "other", document: doc }), JSON.stringify({ format: "themejs-theme", version: 2, document: doc })]) {
      expect(readThemeFile(text).ok).toBe(false);
    }
    expect(readThemeFile(" ".repeat(THEME_FILE_MAX_CHARS + 1)).ok).toBe(false);
  });
});
