import { describe, expect, it } from "vitest";
import {
  ANCHORS,
  ART_SHAPES,
  artLayerCount,
  isEdgeArt,
  ORNAMENT_ART,
  ORNAMENT_ART_IDS,
  ORNAMENT_TARGETS,
  anchorsFor,
  checkTheme,
  defaultOrnament,
  isColor,
  type OrnamentArt,
} from "../src/index";

const errors = (ornaments: unknown) => {
  const r = checkTheme({ ornaments });
  return r.ok ? [] : r.errors;
};
const value = (ornaments: unknown) => {
  const r = checkTheme({ ornaments });
  if (!r.ok) throw new Error(r.errors.join("\n"));
  return r.value.ornaments;
};

describe("ornament art library", () => {
  it("gives every art valid defaults that pass validation", () => {
    for (const id of ORNAMENT_ART_IDS) {
      const art: OrnamentArt = ORNAMENT_ART[id];
      // "Your own picture" has no layers: it draws the owner's uploaded picture, which it needs.
      if (id === "picture") expect(art.layers).toEqual([]);
      else expect(art.layers.length).toBeGreaterThan(0);
      expect(art.layers.every((l) => isColor(l.color))).toBe(true);
      expect(art.sink).toBeGreaterThanOrEqual(0);
      expect(art.sink).toBeLessThanOrEqual(1);
      const o = id === "picture" ? { ...defaultOrnament(id), image: "u/k3j2h5g4f6d7s8a9b0c1.png" } : defaultOrnament(id);
      expect(errors([o])).toEqual([]);
      expect(anchorsFor(id)).toContain(art.defaults.anchor);
    }
  });

  it("lets edge art use only the top and bottom anchors", () => {
    expect(anchorsFor("snow-pile")).toEqual(["top", "bottom"]);
    expect(anchorsFor("santa-hat")).toEqual(ANCHORS);
    expect(errors([{ ...defaultOrnament("snow-pile"), anchor: "left" }]).join()).toContain("use top or bottom");
  });
});

describe("ornament validation", () => {
  it("accepts every target and keeps only known fields", () => {
    for (const target of ORNAMENT_TARGETS) {
      const o = { ...defaultOrnament("star", target), ...(target === "custom" ? { selector: "#hero" } : {}) };
      expect(errors([o])).toEqual([]);
    }
    const [o] = value([{ ...defaultOrnament("santa-hat"), onload: "alert(1)", svg: "<script>", colors: ["#00ff00"] }])!;
    expect(JSON.stringify(o)).not.toContain("alert");
    expect(JSON.stringify(o)).not.toContain("script");
    expect(o).toEqual({ art: "santa-hat", target: "logo", anchor: "top-left", size: 32, rotate: -20, colors: ["#00ff00"] });
  });

  it("drops fields that equal their defaults", () => {
    const [o] = value([{ art: "star", target: "logo", anchor: "top", size: 20, unit: "px", offsetX: 0, motion: "none", match: "all", hideOnMobile: false, colors: [] }])!;
    expect(o).toEqual({ art: "star", target: "logo", anchor: "top", size: 20 });
  });

  it("rejects art that is not in the library, including paths and markup", () => {
    for (const art of ["unicorn", "../christmas/star", "<svg onload=alert(1)>", "", null]) {
      expect(errors([{ ...defaultOrnament("star"), art }]).join()).toContain(".art: must be one of");
    }
  });

  it("rejects unknown targets, anchors, motions and match values", () => {
    const base = defaultOrnament("star");
    expect(errors([{ ...base, target: "body" }]).join()).toContain(".target");
    expect(errors([{ ...base, target: "#checkout" }]).join()).toContain(".target");
    expect(errors([{ ...base, anchor: "middle" }]).join()).toContain(".anchor");
    expect(errors([{ ...base, motion: "explode" }]).join()).toContain(".motion");
    expect(errors([{ ...base, match: "last" }]).join()).toContain(".match");
    expect(errors([{ ...base, hideOnMobile: "yes" }]).join()).toContain(".hideOnMobile");
  });

  it("bounds size by unit, offsets and rotation", () => {
    const base = defaultOrnament("star");
    expect(errors([{ ...base, size: 7 }]).join()).toContain("from 8 to 240");
    expect(errors([{ ...base, size: 241 }]).join()).toContain("from 8 to 240");
    expect(errors([{ ...base, size: 12.5 }]).join()).toContain(".size");
    expect(errors([{ ...base, size: 200, unit: "%" }])).toEqual([]);
    expect(errors([{ ...base, size: 201, unit: "%" }]).join()).toContain("from 5 to 200");
    expect(errors([{ ...base, unit: "em" }]).join()).toContain(".unit");
    expect(errors([{ ...base, offsetX: 101 }]).join()).toContain(".offsetX");
    expect(errors([{ ...base, offsetY: -101 }]).join()).toContain(".offsetY");
    expect(errors([{ ...base, rotate: 181 }]).join()).toContain(".rotate");
    expect(errors([{ ...base, offsetX: -100, offsetY: 100, rotate: -180 }])).toEqual([]);
  });

  it("allows one hex colour per art layer at most", () => {
    const base = defaultOrnament("santa-hat"); // four layers
    expect(errors([{ ...base, colors: ["#fff", "#000000", "#111", "#222"] }])).toEqual([]);
    expect(errors([{ ...base, colors: ["#fff", "#000", "#111", "#222", "#333"] }]).join()).toContain("up to 4 hex colours");
    expect(errors([{ ...base, colors: ["red"] }]).join()).toContain(".colors");
    expect(errors([{ ...base, colors: ["#fff;background:url(x)"] }]).join()).toContain(".colors");
    expect(errors([{ ...base, colors: "#fff" }]).join()).toContain(".colors");
  });

  it("allows at most 8 ornaments in a theme", () => {
    expect(errors(Array.from({ length: 8 }, () => defaultOrnament("star")))).toEqual([]);
    expect(errors(Array.from({ length: 9 }, () => defaultOrnament("star"))).join()).toContain("at most 8");
    expect(errors("snow").join()).toContain("at most 8");
  });

  it("leaves ornaments out of the theme when the list is empty", () => {
    const r = checkTheme({ ornaments: [] });
    expect(r.ok && r.value).toEqual({});
  });
});

describe("ART_SHAPES", () => {
  it("matches the full art table: same pictures, layer counts and edge art", () => {
    expect(Object.keys(ART_SHAPES)).toEqual(Object.keys(ORNAMENT_ART));
    for (const id of ORNAMENT_ART_IDS) {
      expect(artLayerCount(id), id).toBe(ORNAMENT_ART[id].layers.length);
      expect(isEdgeArt(id), id).toBe(!!ORNAMENT_ART[id].edge);
    }
  });
});
