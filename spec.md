# Website Theming Platform Spec

Dec 4, 2026 · @Charles

> **Changed Dec 5, 2026:** themes can now restyle the site's own elements, the custom theme builder moved into the first release, and the marketplace is planned in the data model but not built. Changed lines are marked *(changed Dec 5)*.
>
> **Also changed Dec 5, 2026:** ornaments (pictures from a built-in library attached to parts of the site, like snow on buttons or a hat on the logo) moved into the first release. Those lines are marked *(ornaments, Dec 5)*.
>
> **Changed Dec 6, 2026:** more ornament pictures moved into the first release, and the first ten were redrawn with more layers. The banner, countdown, effect, ornament and site element settings gained many more options, and the effects moved into their own file. Popups, promo codes and fonts also moved into the first release, with the popup in its own file and the fonts served from the platform. Changed lines are marked *(changed Dec 6)*.

## Overview

A managed platform that adds a holiday or campaign theme to any website with one script tag. A theme can add a banner and effects and restyle the site's own buttons, links and other elements. Owners pick or build a theme, set dates and publish. *(changed Dec 5)* The theme removes itself when it ends.

**Problem:** seasonal changes usually mean editing code, redeploying and remembering to undo it all later.

**Users**

- **Agencies (first):** manage themes across many client sites.
- **Online shops:** run seasonal sales without a developer.

**Goal for the first release:** at least 3 of 10 agencies or freelancers contacted try it on a client site, and at least 1 pays.

## MVP scope

| Area | In the first release | Later |
| --- | --- | --- |
| Themes | Christmas, New Year, Black Friday sale, custom theme builder *(changed Dec 5)* | Local calendar, marketplace (planned in the data model) |
| Elements | Banner, particle effect, accent colour, countdown. Banner patterns, floating shape, shadow, arrival, delay, ticker, screen choice and link button; countdown unit words and box colours; ten effect kinds with direction, stop time, pointer drift and a phone setting *(changed Dec 6)*. Popup with title, text, button link, timed, scroll or exit trigger, frequency, position, size, pattern and colours; promo codes shown with a copy button on the banner and popup (the shop creates the codes) *(changed Dec 6)* | Logo swaps, promo codes checked or created by the platform |
| Site elements *(changed Dec 5)* | Preset groups: buttons, links, headings, header and nav, footer, page background; added *(changed Dec 6)*: menu links, form fields, images, prices, product cards, selected text. Changes: colours, shape and borders, decorations; added *(changed Dec 6)*: text weight, capitals and spacing, underlines, shadow colour, hover and focus styles, image colour filters, decoration colour; fonts from a built-in list of 16 (system stacks and self-hosted web fonts), also for the banner and popup *(changed Dec 6)* | Click-to-pick in preview, typed CSS selectors, uploaded fonts |
| Ornaments *(ornaments, Dec 5)* | Built-in library of layered SVG pictures (snow pile, icicles, string lights, Santa hat, holly, gift bow, star, party hat, firework, sale tag; added *(changed Dec 6)*: snowflake, bauble, candy cane, gift box, snowman, reindeer antlers, gingerbread, balloon, midnight clock, bunting, pine garland, shopping bag, price burst). Attach to preset targets: all buttons, main button, logo, headings, main heading, product cards, product images, header, footer; added *(changed Dec 6)*: menu, cart icon, prices. Change position, size, rotation, offset, motion and each layer's colour; added *(changed Dec 6)*: more motions and their speed, mirroring, opacity, drop shadow, hide on larger screens | Uploaded artwork, click-to-pick targets |
| Scheduling | Start date, end date, instant off switch | Yearly repeat |
| Sites | Multiple sites per account | Client workspaces, approval links, white label |
| Platforms | Any site that allows a script tag | Shopify app, WordPress plugin |
| Billing | Manual invoicing for early users | Paystack and Stripe subscriptions |
| Insight | Last seen status per site | Banner clicks and campaign reports |

## Flows and requirements

**Setup**

1. Sign up and add a site by its domain.
2. Copy the script tag into the site.
3. The dashboard confirms the script was detected.

**Publishing a theme**

1. Choose a theme and edit text, colour, link, effect and site element styles. *(changed Dec 5)*
2. Preview it on the real site through a private preview link.
3. Set dates and publish.
4. The theme goes live and ends on schedule. The owner can switch it off at any time.

**Building a theme** *(changed Dec 5)*

1. Start from a built-in theme.
2. Edit the banner, effects, ornaments and the styles for each preset element group. *(ornaments, Dec 5)*
3. Preview it on a sample page and on the real site.
4. Save it as a theme of your own. Only your account can use it.

**Requirements**

- Script under 15 KB compressed, loaded asynchronously.
- Changes reach visitors within 5 minutes.
- Effects never block clicks, and none run on checkout pages by default.
- Respect reduced motion settings. Visitors can close the banner.
- If the platform is down, the site works as normal.
- No cookies and no visitor personal data.
- Banner content is rendered as text, never as raw HTML.
- Themes are data, never code. Site element styles use only an approved list of properties with checked values. *(changed Dec 5)*
- All theme changes, including site element styles, are removed completely when a campaign ends or is switched off. *(changed Dec 5)*
- Works on mobile and slow connections.
- Ornament art comes only from the built-in library and is drawn as recoloured CSS masks, never inserted into the page as SVG markup. *(ornaments, Dec 5)*
- Ornaments never block clicks, are hidden from screen readers, hide when their target is hidden or covered, stay still for reduced motion, and never run on checkout pages. *(ornaments, Dec 5)*
- Ornament code is a separate file, loaded only for themes that use ornaments, under 10 KB compressed. The main script stays under 15 KB. *(ornaments, Dec 5)*
- Effect code is a separate file too, loaded only for themes with an effect and never for reduced motion, under 6 KB compressed. *(changed Dec 6)*
- Popup code is a separate file too, loaded only for themes with a popup that the visitor has not already seen, under 6 KB compressed. A centred popup with a dimmed page holds keyboard focus; every popup closes with its button or Escape. How often it shows is remembered in the visitor's browser only. *(changed Dec 6)*
- Fonts are served from the platform's own delivery host, only the ones a theme uses, so visitors' browsers contact no third party. *(changed Dec 6)*

## Architecture

&#91;embedded content: system architecture\]

Publishing writes a small config file per site, so loading a theme never touches the database. To detect installs, the script also sends an occasional ping with only the site ID, which the API rate limits.

**Components**

| Component | Does | Reads and writes |
| --- | --- | --- |
| App Worker (Next.js) | Dashboard, auth, campaigns, publishing, uploads | Reads and writes D1, writes KV and R2 |
| Delivery Worker (plain TypeScript) | Serves the script, config and artwork, receives pings | Reads KV and R2, writes only `last_seen_at` in D1 |
| Embed script | Renders the active theme in the browser | Calls only the Delivery Worker |

**Delivery routes**

| Route | Returns |
| --- | --- |
| `GET /theme.js` | The embed script |
| `GET /v1/config/:siteId` | Published config from KV |
| `GET /v1/assets/:key` | Artwork from R2 |
| `POST /v1/ping` | Records that a site is installed |

**Publish flow**

1. The App Worker checks that the account owns the site.
2. It validates the campaign and saves it to D1.
3. It writes the site's config to KV under `site:{siteId}`.
4. Switching off rewrites that key with the campaign removed.

**Visitor flow**

1. The browser loads the script, which requests the config.
2. If a campaign is within its dates (stored in UTC), the script renders it.
3. On any error or missing config, it does nothing.

**Preview flow:** the app writes a draft config under a random, expiring token. Only a link carrying that token shows the draft.

**Rules**

- D1 is the source of truth. KV holds copies that can be rebuilt from D1.
- Visitor requests never go through the Next.js app.
- Published config holds no account or user data.
- The two Workers share only the config schema.

**Repository layout**

```text
apps/web          Next.js dashboard and API
apps/delivery     Delivery Worker
packages/embed    Embed script
packages/shared   Config schema and types
migrations        D1 migrations
```

**Embed script**

```html
<script async src="https://cdn.example.com/theme.js" data-site="SITE_ID"></script>
```

It reads the config, checks the dates, then renders the banner, effects and countdown inside a Shadow DOM so styles do not leak. Site element styles are written into a single `<style>` element that the script owns and removes when the theme ends. *(changed Dec 5)* Accent colour is exposed as the CSS variable `--theme-accent`, which sites opt into. For themes with ornaments it loads `ornaments.<hash>.js` from the same host, with Subresource Integrity, and draws them in the same Shadow DOM. *(ornaments, Dec 5)* Effects and the popup load the same way, from `effects.<hash>.js` and `popup.<hash>.js`; web fonts come from `/fonts/` on the same host. *(changed Dec 6)* The domain is a placeholder.

**Data model**

| Table | Key fields |
| --- | --- |
| accounts | id, name, plan |
| users | id, account\_id, email, role |
| sites | id, account\_id, domain, last\_seen\_at |
| themes | id, account\_id (empty for built-in), name, visibility (builtin, private; listed reserved for the marketplace), default\_settings (the theme document) *(changed Dec 5)* |
| campaigns | id, site\_id, theme\_id, settings, starts\_at, ends\_at, status |

**Build stack**

| Part | Tool |
| --- | --- |
| Dashboard and API | Next.js with TypeScript and Tailwind, on Cloudflare Workers through [vinext](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/) |
| Database | Cloudflare D1 (replaces PostgreSQL) |
| Published site config | Workers KV |
| Embed script | Plain TypeScript, served as a Workers static asset |
| Theme artwork and uploads | Cloudflare R2 |
| Ping rate limits | Workers rate limiting |
| Local development and deploys | Wrangler |

Cloudflare recommends vinext for new Next.js apps, but it has been described as beta. Run `npx vinext check` early, and fall back to the [OpenNext adapter](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/) if something breaks. KV updates are not instant everywhere, so test the 5 minute target, including the off switch.

## Pricing, launch and open questions

**Pricing to test** (proposed, not researched)

| Plan | Monthly price | Sites |
| --- | --- | --- |
| Shop | $5 | 1 |
| Agency | $29 | Up to 20 |

**Launch plan**

1. Contact 10 agencies or freelancers and offer a Christmas theme on one client site.
2. Ship the script and one Christmas theme, configured by hand.
3. Build the dashboard if at least 3 say yes and 1 pays.
4. Add New Year, then use feedback to pick the next campaign.

**Risks**

- Christmas demand is short, so campaigns beyond holidays need to carry the rest of the year.
- Overlays may clash with some site layouts. Preview before publishing is essential.
- Strict content security policies may block the script.
- Ornament targets (logo, main button, product cards) are best guesses from common markup, so some sites will need the preview to confirm placement. *(ornaments, Dec 5)*
- A compromised script would affect every client site, so access to publishing it must be tightly limited.

**Open questions**

- [x] What is the product name? **themejs** *(decided Dec 5)*
- [ ] Is this part of Clientra or a separate brand?
- [ ] Should local buyers pay in cedis through Paystack?
- [ ] Who designs the theme artwork? The ornament pictures are placeholders too. *(ornaments, Dec 5)*
- [ ] Marketplace: who can sell themes? *(added Dec 5)*
- [ ] Marketplace: what commission does the platform take? *(added Dec 5)*
- [ ] Marketplace: how are sellers paid out? *(added Dec 5)*
- [ ] Marketplace: how are themes reviewed before listing? *(added Dec 5)*
