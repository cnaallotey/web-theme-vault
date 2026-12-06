/**
 * Landing page copy. Kept in one place so the FAQ section and its JSON-LD
 * (for search results) can never disagree. Every claim here is something the
 * product does today; pricing and launch dates are not decided, so they are
 * not stated.
 */

export const SITE = {
  name: "themejs",
  title: "Holiday themes for any website, one script tag | themejs",
  description:
    "Add Christmas, New Year and Black Friday themes to any website with one script tag: holiday banners, countdown timers, snow effects, ornaments and restyled buttons. Join the waitlist.",
  keywords: [
    "holiday website theme",
    "Christmas website theme",
    "Christmas theme for website",
    "seasonal website theme",
    "website holiday decorations",
    "snow effect for website",
    "add snowfall to website",
    "Black Friday banner",
    "Black Friday countdown timer",
    "New Year website theme",
    "holiday banner for Shopify",
    "Shopify Christmas theme",
    "WordPress holiday banner",
    "Webflow Christmas theme",
    "website countdown banner",
    "seasonal promo bar",
    "holiday sale banner",
    "website themes for agencies",
  ],
} as const;

export interface Season {
  id: "plain" | "black-friday" | "christmas" | "new-year";
  name: string;
  dates: string;
}

/** The hero demo's calendar, in the order it plays. Dates are examples. */
export const SEASONS: Season[] = [
  { id: "plain", name: "Your site", dates: "Nov 20" },
  { id: "black-friday", name: "Black Friday", dates: "Nov 27" },
  { id: "christmas", name: "Christmas", dates: "Dec 1" },
  { id: "new-year", name: "New Year", dates: "Dec 31" },
];

export const STEPS = [
  {
    title: "Paste one script tag",
    body: "Add the tag to your site's header once, in Shopify's theme.liquid, a WordPress header plugin or your site builder's custom code setting. The dashboard confirms when it sees your site.",
  },
  {
    title: "Pick a holiday theme",
    body: "Start from Christmas, New Year or Black Friday. Change the banner text, colours, countdown, snow or confetti, ornaments and how your buttons, links and header look.",
  },
  {
    title: "Set the dates and publish",
    body: "The theme goes live on its start date and removes itself on its end date. Change your mind? The off switch takes it down within five minutes.",
  },
];

export const CHANGES = [
  {
    id: "banner",
    name: "Holiday banner and countdown",
    body: "A sale banner at the top or bottom of every page, with a link and a countdown timer to Christmas, New Year or the end of your Black Friday sale.",
  },
  {
    id: "effects",
    name: "Snow, confetti and sparkle",
    body: "Falling snow for Christmas, confetti for New Year, sparkle for anything else. Light enough for phones, and never in the way of a click.",
  },
  {
    id: "ornaments",
    name: "Ornaments on your site",
    body: "Snow piled on your buttons, a Santa hat on your logo, string lights under your header, sale tags on product cards.",
  },
  {
    id: "elements",
    name: "Buttons, links and headings",
    body: "Recolour buttons, links, headings, header, footer and page background, with rounded corners, borders, shadows and holiday patterns.",
  },
];

export const FACTS = [
  {
    title: "Script size, compressed",
    value: 9,
    unit: "KB",
    label: "It loads after your page, so it never holds it up.",
  },
  {
    title: "Time to reach visitors",
    value: 5,
    unit: "min",
    label: "For any change, or the off switch, to reach everyone.",
  },
  {
    title: "Cookies set",
    value: 0,
    unit: "",
    label:
      "No cookies and no visitor tracking. Your visitors' data stays yours.",
  },
  {
    title: "Checkout pages touched",
    value: 0,
    unit: "",
    label: "Nothing runs on cart, checkout or payment pages.",
  },
];

/**
 * The season planner: example campaigns for one shop, as month-day pairs
 * (inclusive). The year is the coming season's, worked out when shown.
 */
export const CAMPAIGNS = [
  {
    id: "black-friday",
    name: "Black Friday sale",
    from: "11-27",
    to: "11-30",
    note: "Banner, countdown, sale tags",
  },
  {
    id: "christmas",
    name: "Christmas",
    from: "12-01",
    to: "12-26",
    note: "Snow, ornaments, red buttons",
  },
  {
    id: "new-year",
    name: "New Year",
    from: "12-31",
    to: "01-02",
    note: "Confetti, gold, party hats",
  },
] as const;
export const PLANNER_RANGE = { from: "11-16", to: "01-08" };

export const AGENCY_POINTS = [
  {
    name: "Every client site in one account",
    body: "Add as many sites as you manage and schedule each one's Christmas, New Year and Black Friday campaigns ahead of time.",
  },
  {
    name: "Preview links for client sign-off",
    body: "Send a private link that shows the theme on the client's real site. Nobody else sees it, and it expires after a day.",
  },
  {
    name: "Install check",
    body: "The dashboard shows when each site last loaded the script, so you know the tag is still in place before the season starts.",
  },
];

export const PLATFORM_GUIDES = [
  {
    name: "Shopify Christmas theme",
    body: "Open Online Store, Themes, Edit code, and paste the script tag into theme.liquid before </head>. Your Shopify store gets holiday banners, snow and ornaments without changing your Shopify theme, and nothing runs on the cart or checkout.",
  },
  {
    name: "WordPress and WooCommerce holiday banner",
    body: "Add the tag with any header-scripts plugin or your theme's header settings. It works with any WordPress theme and with WooCommerce stores, and needs no WordPress plugin of its own.",
  },
  {
    name: "Webflow, Squarespace and Wix",
    body: "Paste the tag into your site's custom code or code injection setting. Some site builders only allow custom code on paid plans.",
  },
  {
    name: "Any custom website",
    body: "If you can add a script tag to your HTML, you can run holiday themes: React, Next.js, Vue, static sites and server-rendered pages alike.",
  },
];

export const FAQ = [
  {
    q: "What is themejs?",
    a: "themejs adds seasonal themes to any website with one script tag. You choose a Christmas, New Year or Black Friday theme, set the dates and publish. Your site shows a holiday banner, a countdown, falling snow, ornaments and restyled buttons, and the theme removes itself when the campaign ends.",
  },
  {
    q: "How do I add a Christmas theme to my website?",
    a: "Paste the themejs script tag into your site's header once. Then pick the Christmas theme in the dashboard, change the banner text and colours if you like, preview it on your real site and set the start and end dates.",
  },
  {
    q: "Does it work with Shopify, WordPress, Webflow, Squarespace and Wix?",
    a: "Yes. themejs works on any website that lets you add a script tag, including Shopify, WordPress, WooCommerce, Webflow, Squarespace, Wix and custom-built sites. There is no app or plugin to install.",
  },
  {
    q: "Will a holiday theme slow down my website?",
    a: "No. The script is about 9 KB compressed and loads asynchronously, after your page. Ornament code, about 4 KB more, only loads for themes that use ornaments. If themejs is ever unreachable, your site simply shows without the theme.",
  },
  {
    q: "Will it get in the way of checkout?",
    a: "No. Nothing runs on cart, checkout, basket, payment or order pages, and you can exclude any other pages. Effects and ornaments never block clicks.",
  },
  {
    q: "How do I remove the Christmas theme after the holidays?",
    a: "You don't have to. Every campaign has an end date and removes itself completely, including restyled buttons and ornaments. The off switch takes a theme down within five minutes.",
  },
  {
    q: "Can I design my own seasonal theme?",
    a: "Yes. Start from a built-in theme and change the banner, countdown, snow, confetti or sparkle, ornaments and their colours, and how your buttons, links, headings, header, footer and background look. Save it as your own and reuse it every year.",
  },
  {
    q: "Is it accessible?",
    a: "Visitors can close the banner, and closing it also removes effects and ornaments. Banner text is plain text. Falling snow and confetti never show for visitors who prefer reduced motion, and ornaments stay still for them. Ornaments are hidden from screen readers. Built-in themes meet WCAG AA contrast.",
  },
  {
    q: "Does it use cookies or track my visitors?",
    a: "No. themejs sets no cookies and collects no personal data about your visitors. To confirm the tag is installed, the script reports only your site's ID, at most once a day per browser.",
  },
  {
    q: "How much will it cost?",
    a: "Pricing isn't final yet. Everyone on the waitlist hears about it before themejs opens.",
  },
];
