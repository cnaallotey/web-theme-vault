/**
 * The help centre's content (Dec 12). Articles are data, not HTML: blocks of
 * plain text with a few inline marks, drawn by components/help/HelpBody.tsx.
 * Nothing in them is ever parsed as HTML.
 *
 * Inline marks: [text](/help/slug) for a link, `code`, **bold**. Links may go
 * only to a path on this site, an anchor, or an https address.
 */

export type HelpSection = "using" | "clients" | "developers";

export type Block =
  | { h2: string }
  | { p: string }
  | { ul: string[] }
  | { ol: string[] }
  | { code: string; label: string }
  | { note: string; tone?: "warn" }
  | { table: { head: string[]; rows: string[][] } };

/** Values that differ between local, staging and production, filled in when a page is drawn. */
export interface HelpContext {
  /** Where the script is served from, as in the install snippet. */
  delivery: string;
  /** The dashboard's own address. */
  app: string;
}

export interface Article {
  slug: string;
  section: HelpSection;
  title: string;
  /** One sentence for the list and search results. */
  summary: string;
  /** Extra words people might search for. */
  keywords?: string[];
  body: (c: HelpContext) => Block[];
}

export const SECTIONS: Record<HelpSection, { title: string; blurb: string }> = {
  using: { title: "Using themejs", blurb: "For agencies and shop owners: sites, themes, campaigns, clients and the team." },
  clients: { title: "For clients", blurb: "For the people an agency invites to review and approve their campaigns." },
  developers: { title: "For developers", blurb: "The script tag, what it loads and sends, and how it behaves on a site." },
};
