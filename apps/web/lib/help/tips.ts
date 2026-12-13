/**
 * In-app tips (Dec 12): one short line at the top of a dashboard page, with a
 * link to the help article that explains it. Each person can hide each tip;
 * that is remembered in their browser only. Kept free of server code, since
 * the tip is drawn in the browser.
 */

export interface Tip {
  id: string;
  text: string;
  link: string;
  href: string;
}

export const TIPS = {
  sites: { id: "sites-1", text: "New here? Add a site, paste its script tag into your pages, then start a campaign from the site's page.", link: "Getting started", href: "/help/getting-started" },
  site: { id: "site-1", text: "Pick a theme below to start a draft. Nothing changes on your site until you publish it.", link: "How campaigns work", href: "/help/campaigns" },
  campaign: { id: "campaign-1", text: "Preview opens your real site with this draft showing, for you only. Check it on your phone too before you publish.", link: "Preview and publishing", href: "/help/campaigns#preview-on-your-real-site" },
  themes: { id: "themes-1", text: "Make a copy of any built-in theme to change it. Campaigns keep their own copy, so editing a theme never changes a live campaign.", link: "The theme builder", href: "/help/themes" },
  planner: { id: "planner-1", text: "Every site marks every holiday until you untick some in the Holidays card on its page.", link: "The holiday planner", href: "/help/holiday-planner" },
  clients: { id: "clients-1", text: "Invited client people see only their own sites, read only. Send them the guide for clients so they know what to expect.", link: "Guide for clients", href: "/help/client-guide" },
  team: { id: "team-1", text: "Editors can draft and preview but cannot change what visitors see. Publishers can publish but cannot change the team.", link: "Roles explained", href: "/help/team-roles" },
  reports: { id: "reports-1", text: "Each kind of event is counted once per page view, with nothing stored about visitors. Banner and popup views are estimated from 1 in 10 page views.", link: "About reports", href: "/help/reports" },
  groups: { id: "groups-1", text: "Each site gets its own draft, so you can still change one site's promo code before publishing them together.", link: "One theme on several sites", href: "/help/several-sites" },
} as const satisfies Record<string, Tip>;
