/** Colour codes as the editor shows and takes them (Dec 12). */

/** <input type=color> only takes #rrggbb. */
export function toHex6(c: string | undefined, fallback = "#000000"): string {
  if (!c) return fallback;
  if (/^#[0-9a-f]{3,4}$/i.test(c)) return `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}`.toLowerCase();
  return c.slice(0, 7).toLowerCase();
}

/** A typed colour code as #rrggbb, accepting #rgb and a missing #, or null when it is not one. */
export function parseHex(input: string): string | null {
  const v = input.trim().replace(/^#?/, "#").toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(v)) return v;
  if (/^#[0-9a-f]{3}$/.test(v)) return toHex6(v);
  return null;
}
