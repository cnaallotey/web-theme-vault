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
} as const satisfies Record<string, readonly (keyof ThemeDocument)[]>;

export type SectionId = keyof typeof SECTIONS;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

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
