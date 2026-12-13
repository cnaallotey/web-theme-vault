import { LIMITS, ORNAMENT_LIMITS, ORNAMENT_TARGETS, PICK_PARAM, REPORT_EVENTS, SCAN_VALUE } from "@theme/shared";
import { installSnippet } from "../install-snippet";
import type { Article } from "./types";

/**
 * Developer docs (Dec 12): how the script behaves on a site. Each fact here
 * matches the code in packages/embed and apps/delivery; the numbers and names
 * that can be are read from the code.
 */

const events = Object.entries(REPORT_EVENTS).map(([code, name]) => [`\`${code}\``, `\`${name}\``]);
const presetTargets = ORNAMENT_TARGETS.filter((t) => t !== "custom")
  .map((t) => `\`${t}\``)
  .join(", ");

export const DEVELOPERS: Article[] = [
  {
    slug: "script-tag",
    section: "developers",
    title: "The script tag",
    summary: "What the tag needs, where it goes, and what happens when it loads.",
    keywords: ["script", "tag", "async", "currentScript", "spa", "single page", "module", "install"],
    body: (c) => [
      { code: installSnippet(c.delivery, "YOUR_SITE_ID"), label: "One tag per page, in the <head>" },
      { ul: [
        "`data-site` is the site's ID from its **Install** card. Without a valid ID the script does nothing.",
        "Keep `async`. The script never blocks rendering and never throws into your page; any error makes it remove what it added and stay quiet.",
        "Load it as a classic script, not `type=\"module\"`: it finds its own tag through `document.currentScript`, which modules do not set. A tag manager that inserts a classic script works.",
        "Included twice, the second copy does nothing.",
      ] },
      { h2: "What happens on load" },
      { ol: [
        "On a skipped page (see [Skipped pages](/help/skipped-pages)) it stops before making any request.",
        "It fetches the site's config, a small JSON file, giving up after 8 seconds.",
        "It shows the campaign that is live now, if any. A theme with an effect, ornaments, a popup or click-to-pick loads that part as a separate file, only when needed.",
        "Once a second it checks the time and the path, so campaigns start and end on time and single-page apps that change the address are followed onto and off skipped pages.",
        "Every five minutes, while the tab is visible, it fetches the config again, so edits and the off switch reach pages left open.",
      ] },
      { h2: "What it adds to the page" },
      { ul: [
        "A `<div data-theme-platform>` at the end of `<body>` with a Shadow DOM holding the banner, effects and ornaments, so your CSS and ours never mix.",
        "A `<style>` in `<head>` for site element styles, the accent colour variable and web fonts (browsers ignore `@font-face` inside a Shadow DOM).",
        "Nothing else. Everything is removed when the campaign ends or is switched off, without a reload.",
      ] },
    ],
  },
  {
    slug: "csp",
    section: "developers",
    title: "Content Security Policy",
    summary: "The sources to allow if your site sends a Content-Security-Policy header.",
    keywords: ["csp", "content security policy", "header", "blocked", "nonce", "script-src", "style-src"],
    body: (c) => [
      { p: "If your site sends a Content-Security-Policy, allow the delivery host in these directives. Everything the script loads or sends goes to that one host." },
      { table: { head: ["Directive", "Add", "Why"], rows: [
        ["`script-src`", `\`${c.delivery}\``, "The script and the parts it loads on demand."],
        ["`connect-src`", `\`${c.delivery}\``, "The config, and the install ping and report events."],
        ["`img-src`", `\`${c.delivery}\``, "Banner and popup pictures, and uploaded ornament pictures."],
        ["`font-src`", `\`${c.delivery}\``, "Fonts a theme uses."],
        ["`style-src`", "`'unsafe-inline'`", "The `<style>` elements in `<head>` and in the Shadow DOM. Without it, banners show unstyled."],
      ] } },
      { code: `script-src 'self' ${c.delivery}; connect-src 'self' ${c.delivery}; img-src 'self' ${c.delivery}; font-src 'self' ${c.delivery}; style-src 'self' 'unsafe-inline'`, label: "Example, added to your existing policy" },
      { p: "Ornament pictures from the built-in library are drawn as CSS masks from data in the script, so they need nothing extra. No `eval` or inline script is used, so `'unsafe-eval'` is not needed." },
    ],
  },
  {
    slug: "privacy",
    section: "developers",
    title: "Privacy and data",
    summary: "Exactly what the script sends and stores: no cookies and nothing about visitors.",
    keywords: ["privacy", "gdpr", "cookies", "consent", "data", "tracking", "localStorage", "storage"],
    body: () => [
      { p: "The script sets no cookies and sends nothing about the visitor: no IP-based identifiers, no user agent, no page address, no referrer. Requests are made with `credentials: \"omit\"` and `referrerPolicy: \"no-referrer\"`." },
      { h2: "What it sends" },
      { table: { head: ["Request", "Body", "When"], rows: [
        ["`POST /v1/ping`", "`{\"site\":\"…\"}`", "At most once a day per browser, to show the site page that the script is installed. Not from previews or skipped pages."],
        ["`POST /v1/event`", "`{\"site\":\"…\",\"c\":\"campaign\",\"e\":\"b\"}`", "Each kind of event at most once per page view. Not from previews."],
      ] } },
      { p: "Event kinds:" },
      { table: { head: ["Code", "Counted as"], rows: events } },
      { p: "The server keeps only a count per campaign, UTC day and kind. An event counts only if its campaign is published on that site and it comes from the site's own domain, and events are rate limited per site." },
      { h2: "What it stores in the browser" },
      { table: { head: ["Key", "Where", "Holds"], rows: [
        ["`tpv1:closed:<campaign>`", "localStorage", "The visitor closed this campaign's banner."],
        ["`tpv1:popup:<campaign>`", "localStorage or sessionStorage", "The popup was seen (once, or this visit)."],
        ["`tpv1:ping:<site>`", "localStorage", "When the install ping was last sent."],
        ["`tpv1:preview`, `tpv1:pick`", "sessionStorage", "Only on preview links: the preview token for this tab, and whether click-to-pick or a scan is on."],
      ] } },
      { p: "None of these identify a person. Whether you need consent for them depends on your law and your setup; check with your own adviser." },
    ],
  },
  {
    slug: "preview-testing",
    section: "developers",
    title: "Preview links and testing",
    summary: "How preview links work on your site, and how to leave preview mode.",
    keywords: ["preview", "theme_preview", "test", "staging", "token", "pick"],
    body: () => [
      { p: "The dashboard's preview button opens your site with `?theme_preview=<token>`. The token selects a draft for 24 hours; the page shows a \"Theme preview\" badge and nothing is counted." },
      { ul: [
        "The token is kept in sessionStorage, so the preview follows you around the site in that tab.",
        "`?theme_preview=off` leaves preview mode in that tab.",
        "An expired or wrong token is dropped and the live site shows instead.",
        `\`?${PICK_PARAM}=1\` together with a working preview link turns on click-to-pick, which the dashboard uses to choose an ornament's element. On its own it does nothing.`,
        `\`?${PICK_PARAM}=${SCAN_VALUE}\` with a working preview link shows the scan bar for theme suggestions instead, and the theme is not drawn, so the scan reads the site as it is.`,
      ] },
      { p: "To try the script on a staging copy, add the staging host as its own site in the dashboard: events and the install ping count only on a site's own domain (and `www.` of it)." },
    ],
  },
  {
    slug: "skipped-pages",
    section: "developers",
    title: "Skipped pages",
    summary: "Where the script never runs: checkout and cart pages, and the paths you choose.",
    keywords: ["checkout", "cart", "exclude", "skip", "paths", "basket", "payment"],
    body: () => [
      { p: "The script makes no request and shows nothing on a page whose path has a segment named `checkout`, `cart`, `basket`, `payment` or `order`, also in the plural or with an extension. It matches whole segments only." },
      { table: { head: ["Path", "Skipped"], rows: [
        ["`/checkout`, `/checkouts/abc`, `/cart`, `/cart.php`, `/order/123`", "Yes"],
        ["`/checkout-guide`, `/blog/carts-and-horses`", "No"],
      ] } },
      { p: `**Pages to skip** on a site's page adds up to ${LIMITS.excludePaths} more path prefixes, such as \`/account\`. A prefix covers that path and everything under it. On single-page apps the script notices within a second when the path moves onto or off a skipped page.` },
    ],
  },
  {
    slug: "accent-variable",
    section: "developers",
    title: "The accent colour variable",
    summary: "Use --theme-accent in your own CSS to follow the live theme's colour.",
    keywords: ["css", "variable", "accent", "custom property", "--theme-accent"],
    body: () => [
      { p: "A theme with an accent colour sets `--theme-accent` on `:root` while its campaign is live, and removes it when the campaign ends. Use it with a fallback, so your design stays as it is the rest of the year." },
      { code: ".promo-box {\n  border-left: 6px solid var(--theme-accent, #94a3b8);\n}", label: "Your CSS" },
    ],
  },
  {
    slug: "ornament-targets",
    section: "developers",
    title: "Ornament targets",
    summary: "How ornaments find elements, and how to name your own by ID or class.",
    keywords: ["ornament", "selector", "target", "class", "id", "custom", "markup"],
    body: () => [
      { p: `Preset targets: ${presetTargets}. Each is found by common markup: class names used by Shopify, WooCommerce and most themes, schema.org Product markup, and ARIA labels. Sites differ, so the preview shows what was found.` },
      { p: `For anything else, an ornament can name one element by ID (\`#holiday-spot\`) or by one or more classes (\`.hero.title\`), up to ${ORNAMENT_LIMITS.selector} characters. Other CSS selectors are refused, both when saved and again on the page.` },
      { p: "To give an ornament a stable place, add a class to your markup for it, such as `class=\"theme-ornament-spot\"`. Ornaments follow their element as it moves or resizes, hide when it is hidden or covered, never catch clicks, and are `aria-hidden`." },
    ],
  },
  {
    slug: "delivery-endpoints",
    section: "developers",
    title: "Delivery endpoints and caching",
    summary: "The URLs the script uses on the delivery host, with their caching and limits.",
    keywords: ["api", "endpoint", "cache", "cdn", "rate limit", "config", "json", "performance", "size"],
    body: (c) => [
      { p: `Everything is served from \`${c.delivery}\`. All of it is public: it holds only what visitors would see anyway.` },
      { table: { head: ["Request", "What", "Caching"], rows: [
        ["`GET /theme.js`", "The script, under 15 KB compressed.", "5 minutes, served stale for a day while it refreshes."],
        ["`GET /effects.<hash>.js`, `/ornaments.<hash>.js`, `/popup.<hash>.js`, `/picker.<hash>.js`, `/scan.<hash>.js`", "Parts loaded only when a theme or a preview link needs them.", "A year; the name changes with the contents."],
        ["`GET /v1/config/<site>`", "The site's published campaigns as JSON.", "60 seconds, so edits reach visitors within a few minutes."],
        ["`GET /v1/preview/<token>`", "A draft for a preview link.", "Never cached."],
        ["`GET /v1/assets/<key>`, `/fonts/<file>`", "Pictures and fonts.", "A day."],
        ["`POST /v1/ping`, `POST /v1/event`", "Install ping and report events (see [Privacy and data](/help/privacy)).", "Never cached; rate limited per site."],
      ] } },
      { p: "If the delivery host cannot be reached, the script gives up quietly and your site is unchanged. Responses allow any origin, and POST bodies are plain text so browsers send no preflight." },
    ],
  },
  {
    slug: "removing",
    section: "developers",
    title: "Removing the script",
    summary: "Taking themejs off a site.",
    keywords: ["remove", "uninstall", "delete"],
    body: () => [
      { p: "Delete the script tag from your pages. With it gone nothing loads, and themes leave no trace in your markup, since everything the script adds is removed when a campaign ends anyway." },
      { p: "Visitors' browsers may keep the small `tpv1:` entries described in [Privacy and data](/help/privacy); they are unused without the script. To stop themes even where the tag is still on a page, switch off the site's campaigns in the dashboard." },
    ],
  },
];
