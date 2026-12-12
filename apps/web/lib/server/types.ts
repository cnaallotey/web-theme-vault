import type { HolidayKey, ThemeDocument } from "@theme/shared";
import type { Role } from "./roles";

export interface Bindings {
  DB: D1Database;
  CONFIG_KV: KVNamespace;
  /** Built-in artwork and owners' uploaded files (under u/). */
  ARTWORK: R2Bucket;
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
  /** The Shopify app's client ID (Dec 12). Placeholder until the app exists in a Shopify Partner account. */
  SHOPIFY_API_KEY?: string;
  /** The Shopify app's secret, a Worker secret. */
  SHOPIFY_API_SECRET?: string;
}

/** Someone an agency invited to see a client's sites, signed in on the client pages (Dec 7). */
export interface ClientSession {
  email: string;
}

export interface Session {
  userId: string;
  accountId: string;
  email: string;
  accountName: string;
  /** What this person may do in the account (Dec 11). */
  role: Role;
}

export interface Site {
  id: string;
  domain: string;
  excludePaths: string[];
  lastSeenAt: string | null;
  createdAt: string;
  /** The agency's client this site belongs to, if any (Dec 7). */
  clientId: string | null;
  /** The holidays this site plans for (Dec 12); null means all of them. */
  holidays: HolidayKey[] | null;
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
  /** "yearly" when it comes back every year on the same dates. */
  repeat: "yearly" | null;
  /** With repeat: a moving holiday the yearly runs follow (Dec 12). */
  holiday: HolidayKey | null;
  status: CampaignStatus;
  state: CampaignState;
  /** The group it was made in, when put on several sites at once (Dec 11). */
  groupId: string | null;
  createdAt: string;
  updatedAt: string;
}
