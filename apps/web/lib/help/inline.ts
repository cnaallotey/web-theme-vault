/**
 * Splits help text into plain text, links, code and bold (Dec 12). Only links
 * to this site's own paths, anchors and https addresses become links; anything
 * else (javascript:, data:, //host) stays as plain text.
 */

export type Inline = { text: string } | { code: string } | { bold: string } | { link: string; href: string };

const TOKEN = /\[([^\]]+)\]\(([^)\s]+)\)|`([^`]+)`|\*\*([^*]+)\*\*/g;

export function safeHref(href: string): boolean {
  if (href.startsWith("#")) return /^#[a-z0-9-]+$/.test(href);
  if (href.startsWith("/")) return !href.startsWith("//") && !href.includes("\\");
  try {
    return new URL(href).protocol === "https:";
  } catch {
    return false;
  }
}

export function parseInline(s: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of s.matchAll(TOKEN)) {
    if (m.index > last) out.push({ text: s.slice(last, m.index) });
    if (m[1] !== undefined) out.push(safeHref(m[2]!) ? { link: m[1], href: m[2]! } : { text: m[0] });
    else if (m[3] !== undefined) out.push({ code: m[3] });
    else out.push({ bold: m[4]! });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}

/** The words of a piece of help text, without its marks, for search. */
export function plainText(s: string): string {
  return parseInline(s)
    .map((p) => ("text" in p ? p.text : "code" in p ? p.code : "bold" in p ? p.bold : p.link))
    .join("");
}

/** An anchor for a heading, so a section can be linked to: "1. Add your site" -> "1-add-your-site". */
export const anchor = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
