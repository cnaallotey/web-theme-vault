import type { ThemeDocument } from "@theme/shared";

export interface Bindings {
  DB: D1Database;
  CONFIG_KV: KVNamespace;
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
