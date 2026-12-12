import { CLIENTS } from "./clients";
import { DEVELOPERS } from "./developers";
import { plainText } from "./inline";
import type { Article, Block, HelpContext, HelpSection } from "./types";
import { USING } from "./using";

export * from "./types";
export { anchor, parseInline, plainText, safeHref } from "./inline";

/** Every help article, in reading order within each section (Dec 12). */
export const ARTICLES: Article[] = [...USING, ...CLIENTS, ...DEVELOPERS];

export const findArticle = (slug: string): Article | undefined => ARTICLES.find((a) => a.slug === slug);
export const inSection = (s: HelpSection): Article[] => ARTICLES.filter((a) => a.section === s);

/** Neighbours within the section, for "next" links. */
export function nextInSection(a: Article): Article | undefined {
  const list = inSection(a.section);
  return list[list.indexOf(a) + 1];
}

const SEARCH_CONTEXT: HelpContext = { delivery: "", app: "" };

/** Every word of a block, without marks. */
export function blockText(b: Block): string {
  if ("h2" in b) return b.h2;
  if ("p" in b) return plainText(b.p);
  if ("ul" in b) return b.ul.map(plainText).join(" ");
  if ("ol" in b) return b.ol.map(plainText).join(" ");
  if ("code" in b) return `${b.label} ${b.code}`;
  if ("note" in b) return plainText(b.note);
  return [...b.table.head, ...b.table.rows.flat().map(plainText)].join(" ");
}

/**
 * Finds articles by words, all of which must appear somewhere in the
 * article. Title matches come first, then summary and keywords, then body.
 */
export function searchHelp(query: string): Article[] {
  const words = query.toLowerCase().split(/\s+/).filter((w) => w.length > 1).slice(0, 8);
  if (!words.length) return [];
  const scored: { a: Article; score: number }[] = [];
  for (const a of ARTICLES) {
    const title = a.title.toLowerCase();
    const meta = `${a.summary} ${(a.keywords ?? []).join(" ")}`.toLowerCase();
    const body = a.body(SEARCH_CONTEXT).map(blockText).join(" ").toLowerCase();
    let score = 0;
    let all = true;
    for (const w of words) {
      if (title.includes(w)) score += 5;
      else if (meta.includes(w)) score += 3;
      else if (body.includes(w)) score += 1;
      else all = false;
    }
    if (all) scored.push({ a, score });
  }
  return scored.sort((x, y) => y.score - x.score).map((s) => s.a);
}
