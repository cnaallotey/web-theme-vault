import type { ThemeDocument } from "@theme/shared";

export interface Bindings {
  DB: D1Database;
  CONFIG_KV: KVNamespace;
}

/** Plain-text settings from wrangler.jsonc "vars". */
export interface AppVars {
  /** Where the dashboard runs, e.g. http://localhost:5173. Used for links and origin checks. */
  APP_ORIGIN: string;
  /** Where the Delivery Worker runs; goes into the install snippet. Placeholder domain in production. */
  DELIVERY_ORIGIN: string;
  /** "console" prints sign-in links to the terminal (localhost only); "resend" sends email. */
  MAIL_MODE: string;
  /** Sender for sign-in emails when MAIL_MODE is "resend". */
  MAIL_FROM?: string;
  /** Local only: where a site with the domain "localhost" is served, for preview links. */
  LOCALHOST_SITE_ORIGIN?: string;
}

export interface Session {
  userId: string;
  accountId: string;
  email: string;
  accountName: string;
}

export interface Site {
  id: string;
  domain: string;
  excludePaths: string[];
  lastSeenAt: string | null;
  createdAt: string;
}

export interface Theme {
  id: string;
  name: string;
  visibility: "builtin" | "private" | "listed";
  /** True for the account's own themes, false for built-in ones. */
  own: boolean;
  document: ThemeDocument;
}

export type CampaignStatus = "draft" | "published" | "off";
/** What the owner sees: worked out from status and dates. */
export type CampaignState = "draft" | "scheduled" | "live" | "ended" | "off";

export interface Campaign {
  id: string;
  siteId: string;
  themeId: string;
  settings: ThemeDocument;
  startsAt: string | null;
  endsAt: string | null;
  status: CampaignStatus;
  state: CampaignState;
  createdAt: string;
  updatedAt: string;
}
