import type { ThemeDocument } from "@theme/shared";

/**
 * The editor's sections and the parts of the theme document each one owns,
 * so a single section can be put back to the last saved version.
 */

export const SECTIONS = {
  accent: ["accent"],
  banner: ["banner"],
  countdown: ["countdown"],
  popup: ["popup"],
  effect: ["particles"],
  ornaments: ["ornaments"],
  elements: ["elements"],
  logo: ["logo"],
} as const satisfies Record<string, readonly (keyof ThemeDocument)[]>;

export type SectionId = keyof typeof SECTIONS;

/** JSON with object keys sorted, so the same theme saved by the server compares equal whatever its key order. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v)
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v) ?? "undefined";
}

const same = (a: unknown, b: unknown) => stable(a) === stable(b);

/** True when two themes are the same, whatever their key order (Dec 12: unsaved changes). */
export const sameTheme = (a: ThemeDocument, b: ThemeDocument) => same(a, b);

/** True when the section differs from the saved version. */
export const sectionChanged = (doc: ThemeDocument, saved: ThemeDocument, id: SectionId): boolean =>
  SECTIONS[id].some((k) => !same(doc[k], saved[k]));

/**
 * Puts one section back as it was saved. Without a banner there is nowhere for
 * a countdown or a banner-only effect to go, so those are dropped too.
 */
export function resetSection(doc: ThemeDocument, saved: ThemeDocument, id: SectionId): ThemeDocument {
  const next: ThemeDocument = { ...doc };
  for (const k of SECTIONS[id]) {
    if (saved[k] === undefined) delete next[k];
    else (next as Record<string, unknown>)[k] = structuredClone(saved[k]);
  }
  if (!next.banner) {
    delete next.countdown;
    if (next.particles?.area === "banner") {
      const { area: _gone, ...rest } = next.particles;
      next.particles = rest;
    }
  }
  return next;
}
