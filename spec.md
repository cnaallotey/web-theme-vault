# Website Theming Platform Spec

Dec 4, 2026 · @Charles

> **Changed Dec 5, 2026:** themes can now restyle the site's own elements, the custom theme builder moved into the first release, and the marketplace is planned in the data model but not built. Changed lines are marked *(changed Dec 5)*.
>
> **Also changed Dec 5, 2026:** ornaments (pictures from a built-in library attached to parts of the site, like snow on buttons or a hat on the logo) moved into the first release. Those lines are marked *(ornaments, Dec 5)*.
>
> **Changed Dec 6, 2026:** more ornament pictures moved into the first release, and the first ten were redrawn with more layers. The banner, countdown, effect, ornament and site element settings gained many more options, and the effects moved into their own file. Popups, promo codes and fonts also moved into the first release, with the popup in its own file and the fonts served from the platform. Changed lines are marked *(changed Dec 6)*.

> **Changed Dec 7, 2026:** nine more built-in holiday themes, sixteen holiday ornament pictures and three more effects moved into the first release, along with yearly repeat for campaigns. The landing page lets visitors try any built-in theme on the page itself. Click reports, click-to-pick, owners' own pictures and fonts, holiday logo swaps, client workspaces and approval links also moved into the first release. Changed lines are marked *(changed Dec 7)*.

> **Changed Dec 11, 2026:** team members with roles (owner, publisher, editor) and an activity log moved into the first release, along with email alerts and campaign groups (one theme on several sites, published or switched off together). Changed lines are marked *(changed Dec 11)*.

> **Changed Dec 12, 2026:** campaigns can repeat every year with a holiday that moves (Easter, Eid, Mothering Sunday, Mother's Day, Father's Day, Black Friday, Ghana Farmers' Day), and a holiday planner shows each site's coming holidays with a nudge when one is near and nothing is planned. Banner views, a Reports page across campaigns and CSV exports also moved into the first release, along with a public help centre (guides, a guide for clients and developer docs) and in-app tips. White label also moved in: an agency can show clients its own name, logo, colour and contact, and leave out the themejs name. So did a WordPress plugin, a Shopify app (both add the script for a pasted site ID) and monthly plans paid through Stripe, in test mode only. Changed lines are marked *(changed Dec 12)*.

> **Proposed Dec 12, 2026 (not decided):** theme suggestions from a scan of the owner's own page, made by Claude. See "Proposed: theme suggestions from a page scan". Nothing is built and the scope is not changed.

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
| Themes | Christmas, New Year, Black Friday sale, custom theme builder *(changed Dec 5)*; added *(changed Dec 7)*: Valentine's Day, Halloween, Easter, Eid, Ghana Independence Day, Ghana Founders' Day, Ghana Farmers' Day, Mother's Day, Father's Day | Other local calendars, marketplace (planned in the data model) |
| Elements | Banner, particle effect, accent colour, countdown. Banner patterns, floating shape, shadow, arrival, delay, ticker, screen choice and link button; countdown unit words and box colours; ten effect kinds with direction, stop time, pointer drift and a phone setting *(changed Dec 6)*; falling petals, autumn leaves and flying bats *(changed Dec 7)*. Popup with title, text, button link, timed, scroll or exit trigger, frequency, position, size, pattern and colours; promo codes shown with a copy button on the banner and popup (the shop creates the codes) *(changed Dec 6)*; banner and popup icons from the owner's own pictures, and a holiday logo that replaces the site's logo while the campaign runs *(changed Dec 7)* | Promo codes checked or created by the platform |
| Site elements *(changed Dec 5)* | Preset groups: buttons, links, headings, header and nav, footer, page background; added *(changed Dec 6)*: menu links, form fields, images, prices, product cards, selected text. Changes: colours, shape and borders, decorations; added *(changed Dec 6)*: text weight, capitals and spacing, underlines, shadow colour, hover and focus styles, image colour filters, decoration colour; fonts from a built-in list of 16 (system stacks and self-hosted web fonts), also for the banner and popup *(changed Dec 6)*; added *(changed Dec 7)*: any element the owner names by ID or class, typed or picked by clicking it on their own site; fonts the owner uploads, for site elements, the banner and the popup *(changed Dec 7)* | Other CSS selectors (tags, nesting, positions) |
| Ornaments *(ornaments, Dec 5)* | Built-in library of layered SVG pictures (snow pile, icicles, string lights, Santa hat, holly, gift bow, star, party hat, firework, sale tag; added *(changed Dec 6)*: snowflake, bauble, candy cane, gift box, snowman, reindeer antlers, gingerbread, balloon, midnight clock, bunting, pine garland, shopping bag, price burst; added *(changed Dec 7)*: heart, rose, pumpkin, bat, ghost, spider web, witch hat, Easter egg, bunny ears, tulip, crescent moon, lantern, Ghana flag, kente band, cocoa pod, necktie). Attach to preset targets: all buttons, main button, logo, headings, main heading, product cards, product images, header, footer; added *(changed Dec 6)*: menu, cart icon, prices. Change position, size, rotation, offset, motion and each layer's colour; added *(changed Dec 6)*: more motions and their speed, mirroring, opacity, drop shadow, hide on larger screens; added *(changed Dec 6)*: an element the owner names by ID or class; *(changed Dec 7)*: picked by clicking it on their own site; *(changed Dec 7)*: the owner's own uploaded picture as an ornament | Recolouring uploaded pictures |
| Scheduling | Start date, end date, instant off switch; yearly repeat on the same UTC dates, up to 183 days a year *(changed Dec 7)*; yearly repeat that follows a holiday that moves, from a table of dates *(changed Dec 12)* | Monthly or weekly repeats, local calendars beyond the built-in list |
| Help *(changed Dec 12)* | A public help centre at /help with search: guides for agencies, a guide for clients, and developer docs for the script; a short tip on each dashboard page linking to its guide, each hidden by the person who reads it | Video guides, a contact form, help in other languages |
| Planner *(changed Dec 12)* | A calendar of each site's coming holidays for the next twelve months, with what is planned for each, one-click drafts with suggested dates, and an email nudge two weeks before a holiday with nothing planned | Holidays the owner adds, other countries' calendars |
| Sites | Multiple sites per account; client workspaces: sites grouped by client, with the client's people invited to see them; approval links *(changed Dec 7)*; campaign groups: one theme on several sites with the same dates, published, switched off or given new dates together *(changed Dec 11)* ; white label: the agency's name, logo, colour and contact on client pages, approval links and client emails, with the themejs name optional *(changed Dec 12)* | Custom domains for client pages and the script, a custom sender address, clients who edit or publish |
| Team *(changed Dec 11)* | Several people per account, invited by email, each an owner, publisher or editor; an activity log of who did what | Custom roles, per-site access |
| Alerts *(changed Dec 11)* | Emails to the team when a client approves or asks for changes, and about a day before a published campaign starts or ends; each person chooses which they get | Other channels (Slack, SMS), daily digests, script-missing alerts on their own |
| Platforms | Any site that allows a script tag; a WordPress plugin and a Shopify app (theme app embed) that add it for a pasted site ID *(changed Dec 12)* | Listing in the WordPress plugin directory and the Shopify App Store, linking a shop to a site without copying the ID |
| Billing | Manual invoicing for early users; Shop and Agency monthly plans through Stripe Checkout, in test mode only, with each plan's site limit; Stripe's billing page to change plan, update the card or cancel *(changed Dec 12)* | Live payments, Paystack, annual plans, taxes |
| Insight | Last seen status per site; click reports per campaign: banner clicks, popup views, popup button clicks and codes copied, counted per UTC day *(changed Dec 7)*; banner views and the banner click rate, a Reports page across every campaign by date range, site and client, and CSV exports of a campaign or a report *(changed Dec 12)* | Reports for clients to download, scheduled report emails, visitor-level analytics |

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

**Working with a client** *(changed Dec 7)*

1. Add the client and choose which sites belong to it.
2. Invite the client's people by email. They sign in on the client pages and see only that client's sites, campaigns, previews and click reports.
3. Make an approval link for a campaign and send it however you like. Whoever opens it previews the campaign on the real site and approves it or asks for changes, giving their name. Invited people can also answer from the client pages.
4. The agency sees each answer on the campaign and still publishes. Publishing a client's campaign that is not approved shows a warning but is allowed.
5. The agency chooses how clients see it: a name, a logo from its files, a colour and a contact, and whether to leave out the themejs name. Client pages, approval links and the emails clients get use them. *(changed Dec 12)*

**Working as a team** *(changed Dec 11)*

1. An owner invites someone by email and picks their role. The email links to a page where they press Join; that signs them in.
2. Owners do everything, including the team. Publishers do everything except the team. Editors edit themes and draft campaigns, preview them and make approval links, but cannot change what visitors see.
3. Everyone on the team sees the activity log: every change, who made it and when, and every answer from clients.
4. Each person chooses which alert emails they get: a client's answer, and a campaign starting or ending within a day.

**One theme on several sites** *(changed Dec 11)*

1. Choose a theme, tick the sites and set the dates. Each site gets a draft campaign with that theme and those dates.
2. Change any site's draft on its own if it needs something different, like its own promo code.
3. Publish them together. Each one is checked as if published on its own; a site whose dates clash is skipped and named. Switch them off or give them new dates together the same way.

**Planning the year's holidays** *(changed Dec 12)*

1. Open the Planner. It lists the next twelve months of holidays by month, and for each one every site marking it, with its campaign (live, scheduled or a draft) or "Nothing planned".
2. Press "Start a campaign" on a site, or "Start on all N sites without one". Each makes a draft with the holiday's theme and suggested dates; nothing goes live until it is published.
3. On a draft, choose "Every year with Easter" (or another holiday that moves) under Repeat. The dates come back each year moved by as many days as the holiday moved, at the same time of day and for the same length. The next runs are shown.
4. On a site's page, untick the holidays it does not mark. Each site marks every holiday until changed.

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
- Ornament art comes only from the built-in library and is drawn as recoloured CSS masks, never inserted into the page as SVG markup. *(ornaments, Dec 5)* An owner's own picture is drawn as a CSS background the same way. *(changed Dec 7)*
- Ornaments never block clicks, are hidden from screen readers, hide when their target is hidden or covered, stay still for reduced motion, and never run on checkout pages. *(ornaments, Dec 5)*
- Ornament code is a separate file, loaded only for themes that use ornaments, under 10 KB compressed. The main script stays under 15 KB. *(ornaments, Dec 5)*
- Effect code is a separate file too, loaded only for themes with an effect and never for reduced motion, under 6 KB compressed. *(changed Dec 6)*
- Click-to-pick code is a separate file too, loaded only on a preview link opened for picking, under 6 KB compressed. *(changed Dec 7)*
- Popup code is a separate file too, loaded only for themes with a popup that the visitor has not already seen, under 6 KB compressed. A centred popup with a dimmed page holds keyboard focus; every popup closes with its button or Escape. How often it shows is remembered in the visitor's browser only. *(changed Dec 6)*
- A yearly campaign comes back every year at the same UTC month, day and time; 29 February becomes 28 February in other years. Overlap checks cover every year's run. *(changed Dec 7)*
- The landing page's try-out runs the real script with a built-in theme under the site ID `tryout-<theme>`. Only built-in themes can be tried, and their configs are written only when missing or changed. *(changed Dec 7)*
- Click reports store only a count per campaign, UTC day and kind of event: nothing about the visitor. Each kind is sent at most once per page view. Preview links send nothing. An event counts only when its campaign is published on that site and it comes from the site's own domain, and events are rate limited per site. A campaign's report is shown only to the account that owns it. *(changed Dec 7)*
- Banner views are counted once per page view where the banner is shown, and not when the visitor closed it earlier. Views (banner and popup) have their own rate limit per site, 1,200 a minute (placeholder), so they never use up the limit for clicks; views past it are dropped. The Reports page and its CSV cover at most 366 days, only the account's own campaigns, and a site or client of another account is not found. CSV cells are quoted and any cell a spreadsheet would run as a formula starts with an apostrophe. Downloads need a signed-in team member and are never cached. *(changed Dec 12)*
- Click-to-pick works only on a private preview link the dashboard opens for the owner's own site. While picking, clicks on the page do nothing but choose an element. A pick is always one ID or classes on one element, checked again when saved and before use on the page. The page sends the pick only to the dashboard tab that opened it, after that tab sends the preview token, and the dashboard accepts it only from that tab and the site's own origins. Where a site cuts that link, the owner copies the name instead. *(changed Dec 7)*
- Fonts are served from the platform's own delivery host, only the ones a theme uses, so visitors' browsers contact no third party. *(changed Dec 6)*
- Owners upload pictures (PNG, JPEG, WebP, GIF, SVG) and fonts (WOFF2, WOFF, TTF, OTF) to their account's files. What a file is comes from its contents, never its name or the type the browser claims; anything else is refused. Each file is stored in R2 under a random name and served by the Delivery Worker with a sandboxing Content-Security-Policy and `nosniff`; pictures are only ever shown as `<img>` or CSS backgrounds, so script in an SVG never runs. Limits (placeholders): 1 MB a file, 40 files and 20 MB an account. A theme or campaign can use only files of its own account, checked on every save, and a file in use cannot be deleted. *(changed Dec 7)*
- A client belongs to one agency account, and a site to at most one client of the same account. Invited client members only view and answer: they never edit, publish or switch off. They sign in with an emailed link like the dashboard's, but on separate pages with a separate cookie, and a link for one never opens the other. Invitation links last 7 days; sign-in links 15 minutes. What a member can see is worked out from their invitations on every request, so removing them takes effect at once. Switched-off campaigns are hidden from them. Limits (placeholders): 200 clients an account, 20 people a client, 30 invitations an hour. *(changed Dec 7)*
- Every dashboard action names the permission it needs (edit, publish or team) and is refused for roles without it; forms a role cannot use are replaced by a note. Publishing, switching off, saving a published campaign, sites, pages to skip and clients need publish; the team needs owner. An account always keeps at least one owner. A team invitation is 43 random characters stored only as a hash, works once, for 7 days, and needs a press on the join page. Each email belongs to one account, so an email already in another account cannot join, and the inviter is not told. Removing someone signs them out everywhere. Limits (placeholders): 25 people an account counting open invitations, 20 invitations an hour. *(changed Dec 11)*
- Alert emails go only to people in the campaign's own account who chose that kind. A client's answer is emailed after it is saved, without making the client wait, and a failed email never loses the answer. A timed job every 15 minutes announces each run of a published campaign that starts or ends between one hour and one day from now, once per run (every year for a yearly campaign); a start email warns when the script has not been seen on the site for 7 days or the client has not approved the current version. Names and notes in emails are escaped, and subjects stay on one line. Each email says why it was sent and links to the choices. *(changed Dec 11)*
- A campaign group makes one draft per site, all at once, only on the account's own sites. Publishing, switching off and new dates for a group go through the same checks as one campaign at a time, and each site's result is shown. Limit (placeholder): 50 sites a group. *(changed Dec 11)*
- A campaign that follows a holiday that moves keeps its first run's dates, which must be within 31 days of a day of that holiday and at most 183 days long. Each later run is moved by the days between that year's holiday and the first one, worked out in UTC. Only the current or next run is sent to the site's script, as plain dates; a timed job writes the next run into the config once, after a run ends. When the table of dates runs out (Eid after 2035), the campaign has no more runs and shows as ended. Clashes are checked against every run for 10 years. *(changed Dec 12)*
- Only owners choose or change the plan. Billing runs in Stripe test mode only: live keys are refused and billing stays off. Each Stripe webhook is checked against its signing secret and is no older than five minutes; each event is handled once, and an older event never undoes a newer one. The plan comes from the price, never from the browser. A paid plan stops new sites past its limit; existing sites keep working. While Stripe retries a failed payment the plan stays; when a subscription ends the account goes back to the trial (placeholder). Trial accounts have no site limit (placeholder). *(changed Dec 12)*
- The WordPress plugin and the Shopify app embed add the script only for a site ID of the right form (8 to 64 letters, digits, `_` or `-`), escaped, as a classic async script. The plugin needs `manage_options` to change its one setting and makes no requests from the server. The Shopify app asks for no access scopes and stores nothing; its page in Shopify admin and its webhooks check Shopify's signature and refuse anything unsigned. *(changed Dec 12)*
- White label settings need owner or publisher. The name is at most 60 characters with no `<`, `>` or `"`; the colour is a six-digit hex colour; the contact is an email address or an https address; the logo must be one of the account's own uploaded pictures, which then cannot be deleted while in use. Client pages show an agency's brand only when every client the person belongs to is that agency's; someone invited by two agencies sees neutral pages. Client emails keep the platform's sending address with the agency's name, as "Agency via themejs" or "Agency" when the platform is hidden, with characters that break an address removed. The client sign-in pages stay neutral. *(changed Dec 12)*
- Help articles are data drawn as text, never HTML; links in them can go only to this site's own pages, anchors or https addresses. Numbers in them (link lifetimes, limits, roles) come from the code, and tests check that every link and tip leads to a real page or heading and that the install line matches the dashboard's. The help centre needs no sign-in; hiding a tip is remembered only in that browser. *(changed Dec 12)*
- Holiday nudges go once a day at 08:00 UTC (placeholder), to people who left them on, for a holiday 14 days away or closer (placeholder) that has at least one site marking it with no live, scheduled or draft campaign for it, once per holiday per account. *(changed Dec 12)*
- The activity log records each change after it succeeds, with the person's email (or the name typed on an approval link) and what it was done to, copied as text so it reads the same after people leave or things are deleted. It never records visitors. Entries older than 365 days (placeholder) are removed. Each account sees only its own. *(changed Dec 11)*
- An approval link opens one campaign without sign-in: what it is, a preview on the real site, and Approve or Ask for changes (with a note). It is 43 random characters stored only as a hash, works for 14 days, and stops when the agency stops it or makes a new one. Each answer records the name given (or the member's email), the note, and a hash of the campaign's design and dates as shown, so an approval covers exactly that version and the campaign shows when it has changed since. An answer on a page that is out of date is refused. Answers never publish anything. Previews and answers through a link are rate limited, and the page is not indexed. *(changed Dec 7)*
- A holiday logo replaces the site's logo with an uploaded picture while the campaign runs: an `<img>` logo shows the picture in its place, anything else gets it as a background with its own contents hidden, so the logo keeps its size, place, link and alt text. It is found like the logo ornament target, or by an ID or class the owner names, and everything is put back when the campaign ends. Closing the banner does not bring the old logo back. *(changed Dec 7)*

## Architecture

&#91;embedded content: system architecture\]

Publishing writes a small config file per site, so loading a theme never touches the database. To detect installs, the script also sends an occasional ping with only the site ID, which the API rate limits. For click reports it sends a small event with the site ID, campaign ID and kind of event, also rate limited. *(changed Dec 7)*

**Components**

| Component | Does | Reads and writes |
| --- | --- | --- |
| App Worker (Next.js) | Dashboard, auth, campaigns, publishing, uploads, client pages and approval links *(changed Dec 7)*, team and activity log, campaign groups, and the email alerts job on a 15-minute cron trigger *(changed Dec 11)* | Reads and writes D1, writes KV and R2, sends email |
| Delivery Worker (plain TypeScript) | Serves the script, config and artwork, receives pings and click events | Reads KV and R2, writes only `last_seen_at` and `campaign_stats` counts in D1 *(changed Dec 7)* |
| Embed script | Renders the active theme in the browser | Calls only the Delivery Worker |

**Delivery routes**

| Route | Returns |
| --- | --- |
| `GET /theme.js` | The embed script |
| `GET /v1/config/:siteId` | Published config from KV |
| `GET /v1/assets/:key` | Artwork, and owners' uploaded pictures and fonts (under `u/`), from R2 *(changed Dec 7)* |
| `POST /v1/ping` | Records that a site is installed |
| `POST /v1/event` | Counts a banner click, popup view, popup button click or code copy *(changed Dec 7)* |

**Publish flow**

1. The App Worker checks that the account owns the site.
2. It validates the campaign and saves it to D1.
3. It writes the site's config to KV under `site:{siteId}`.
4. Switching off rewrites that key with the campaign removed.

**Visitor flow**

1. The browser loads the script, which requests the config.
2. If a campaign is within its dates (stored in UTC), the script renders it.
3. On any error or missing config, it does nothing.

**Preview flow:** the app writes a draft config under a random, expiring token. Only a link carrying that token shows the draft. With `theme_pick=1` added, the page also loads the click-to-pick bar (`picker.<hash>.js`). *(changed Dec 7)*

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

It reads the config, checks the dates, then renders the banner, effects and countdown inside a Shadow DOM so styles do not leak. Site element styles are written into a single `<style>` element that the script owns and removes when the theme ends. *(changed Dec 5)* Accent colour is exposed as the CSS variable `--theme-accent`, which sites opt into. For themes with ornaments it loads `ornaments.<hash>.js` from the same host, with Subresource Integrity, and draws them in the same Shadow DOM. *(ornaments, Dec 5)* Effects, the popup and the click-to-pick bar *(changed Dec 7)* load the same way, from `effects.<hash>.js`, `popup.<hash>.js` and `picker.<hash>.js`; web fonts come from `/fonts/` on the same host. *(changed Dec 6)* A holiday logo is swapped by the ornaments file, and uploaded fonts and pictures come from `/v1/assets/u/` on the same host. *(changed Dec 7)* The domain is a placeholder.

**Data model**

| Table | Key fields |
| --- | --- |
| accounts | id, name, plan; brand\_name, brand\_logo, brand\_colour, brand\_contact, brand\_hide\_platform *(changed Dec 12)* |
| users | id, account\_id, email, role (unused); team\_role (owner, publisher or editor); alert\_answers, alert\_starting, alert\_ending *(changed Dec 11)*; alert\_nudges *(changed Dec 12)* |
| sites | id, account\_id, domain, last\_seen\_at; holidays (list of holiday keys, empty for all) *(changed Dec 12)* |
| themes | id, account\_id (empty for built-in), name, visibility (builtin, private; listed reserved for the marketplace), default\_settings (the theme document) *(changed Dec 5)* |
| campaigns | id, site\_id, theme\_id, settings, starts\_at, ends\_at, repeat (empty or yearly; the dates hold the first run) *(changed Dec 7)*, status, group\_id *(changed Dec 11)*, holiday (a holiday that moves, with yearly) *(changed Dec 12)* |
| campaign\_stats | campaign\_id, day (UTC), event (banner\_view *(changed Dec 12)*, banner\_click, popup\_view, popup\_click, promo\_copy), count *(changed Dec 7)* |
| uploads | id, account\_id, kind (image or font), name, key (the R2 name, `u/<random>.<ext>`), content\_type, bytes, created\_at *(changed Dec 7)* |
| clients | id, account\_id, name; sites gain client\_id *(changed Dec 7)* |
| client\_members | id, client\_id, email *(changed Dec 7)* |
| client\_sessions | id (hash), email, expires\_at; login\_tokens gain audience (account or client) *(changed Dec 7)* |
| approval\_links | id (hash of the token), campaign\_id, expires\_at, cancelled\_at *(changed Dec 7)* |
| approval\_decisions | campaign\_id, decision (approved or changes), version (hash), name, via (link or member), note *(changed Dec 7)* |
| team\_invites | id (hash of the token), account\_id, email, team\_role, invited\_by, expires\_at, used\_at, cancelled\_at *(changed Dec 11)* |
| activity | id, account\_id, actor, actor\_kind (team, client or link), action, target, site\_id, campaign\_id, detail, created\_at *(changed Dec 11)* |
| campaign\_groups | id, account\_id, name, theme\_id, created\_by, created\_at *(changed Dec 11)* |
| alerts\_sent | kind (starting or ending), campaign\_id, run\_start, sent\_at: each run announced once *(changed Dec 11)* |
| nudges\_sent | account\_id, holiday, day, sent\_at: each holiday nudged once an account *(changed Dec 12)* |
| holiday\_runs\_written | campaign\_id, run\_start, written\_at: each holiday run written to the config once *(changed Dec 12)* |
| subscriptions | account\_id, provider (stripe or local), customer\_id, subscription\_id, plan, status, current\_period\_end, cancel\_at\_period\_end, event\_at *(changed Dec 12)* |
| billing\_events | id (Stripe event), type, received\_at: each event handled once *(changed Dec 12)* |

**Build stack**

| Part | Tool |
| --- | --- |
| Dashboard and API | Next.js with TypeScript and Tailwind, on Cloudflare Workers through [vinext](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/) |
| Database | Cloudflare D1 (replaces PostgreSQL) |
| Published site config | Workers KV |
| Embed script | Plain TypeScript, served as a Workers static asset |
| Theme artwork and uploads | Cloudflare R2 |
| Ping and event rate limits | Workers rate limiting |
| Local development and deploys | Wrangler |

Cloudflare recommends vinext for new Next.js apps, but it has been described as beta. Run `npx vinext check` early, and fall back to the [OpenNext adapter](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/) if something breaks. KV updates are not instant everywhere, so test the 5 minute target, including the off switch.

## Proposed: theme suggestions from a page scan *(proposed Dec 12, not decided)*

> Not in either column of the MVP scope yet, and nothing is built. This section records the proposal so it can be decided; the questions it needs answered are at the end of the open questions, marked *(AI proposal, Dec 12)*.

**Idea:** the owner scans one page of their site, and Claude suggests a theme that fits its layout: colours taken from the site's own brand colours, fonts that match the site, which buttons and headings to restyle, where ornaments go (logo, main button, cart icon) and where the banner sits (for example at the bottom when the header stays fixed at the top). The suggestion opens in the editor as a draft. Nothing goes live until the owner publishes it.

**Flow**

1. In the theme editor, the owner presses "Suggest from my site" and chooses a site.
2. The site opens in a new tab through the private preview link, as click-to-pick does today. A bar asks the owner to scan the page they are on.
3. The scan reads an outline of the page and sends it back to the dashboard tab the same way a pick does: the logo, header, menu, main heading, buttons, prices, product cards, cart icon and footer, with each one's position, whether it stays fixed on scroll, its colours and fonts, and its ID or class names in the form a theme accepts.
4. The App Worker sends the outline to Claude, which returns a theme in the theme format.
5. The App Worker checks the suggestion like any saved theme (`checkTheme`), applies the readability fixes, and removes any ID or class name that the scan did not find, so nothing can point at an element that is not on the site.
6. The editor shows the suggestion with its sketch, a list of what was suggested and why, and the usual preview link. The owner edits, saves or discards it.

**Requirements**

- The scan runs only in the owner's browser on a preview link they opened, never for visitors. The visitor script (`theme.js`) does not change and stays under its 15 KB limit; the scan is part of the picker file, which loads only for preview links.
- A suggestion is a draft. It is never published, scheduled or applied to a site on its own.
- Every ID or class name in a suggestion must come from the scan. Every colour pair must pass the readability check (4.5:1) after the fixes are applied.
- The outline holds structure, positions, colours, fonts and names only: no form values, no text typed by visitors, no cookies or storage. Whether it holds the page's visible text (headings, button words) is an open question.
- Suggestions are limited per account per month, and each scan is recorded in the activity log.
- If Claude is unavailable, refuses, or returns something that fails the checks, the editor says so in plain words and leaves the theme unchanged.
- The Claude API key is a secret of the App Worker only. Neither the browser nor the Delivery Worker sees it.

**Architecture notes**

| Part | Layer | Does |
| --- | --- | --- |
| Scan | Embed (picker file) | Builds the outline on the owner's page and posts it to the dashboard tab |
| Outline and suggestion types, the name filter | Shared | The outline's shape, and the check that every suggested name is in the outline |
| Suggest action | Web (App Worker) | Checks ownership and the monthly limit, calls Claude with structured output in the theme format, runs the checks and returns the draft |

This keeps to the layer order (embed and web both use shared; nothing imports upward).

**Cost** (estimate, not measured): about 10,000 tokens in and 5,000 out per suggestion, roughly $0.10 to $0.20 each on Claude Opus 5.5 at today's prices. A screenshot of the page would help judge the look but needs either a large library in the picker file or a paid screenshot service, so the first version would send the text outline only.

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
- Owners may upload fonts or pictures they have no licence to use on the web. The Files page asks them to check; the platform cannot. *(changed Dec 7)*
- If theme suggestions are built, a suggestion can look wrong on pages the owner did not scan, and each one costs money whether or not it is kept. The preview link and the monthly limit are the guards. *(AI proposal, Dec 12)*

**Open questions**

- [x] What is the product name? **themejs** *(decided Dec 5)*
- [ ] Is this part of Clientra or a separate brand?
- [ ] Should local buyers pay in cedis through Paystack?
- [ ] Who designs the theme artwork? The ornament pictures are placeholders too. *(ornaments, Dec 5)*
- [ ] How much file space should each plan get? 40 files and 20 MB an account are placeholders. *(added Dec 7)*
- [ ] How many clients and invited people should each plan allow? 200 clients and 20 people a client are placeholders. *(added Dec 7)*
- [ ] How many team members should each plan allow? 25 people an account is a placeholder. *(added Dec 11)*
- [ ] How long should the activity log be kept? 365 days is a placeholder. *(added Dec 11)*
- [ ] Should alert emails be on for everyone until they turn them off? On is a placeholder. *(added Dec 11)*
- [ ] Which address should alert emails come from? They use the sign-in sender for now. *(added Dec 11)*
- [ ] How many sites can one campaign group hold? 50 is a placeholder. *(added Dec 11)*
- [ ] Are the Eid dates right? The table (2026 to 2035) holds expected dates that need checking against the moon sighting each year. *(added Dec 12)*
- [ ] Mother's Day: the planner lists both Mothering Sunday (UK and Ireland, three Sundays before Easter) and Mother's Day (second Sunday of May). Should sites start with only one? *(added Dec 12)*
- [ ] Should every site mark every holiday until changed? All is a placeholder. *(added Dec 12)*
- [ ] When should holiday nudges go? 14 days ahead at 08:00 UTC is a placeholder. *(added Dec 12)*
- [ ] Ghana Founders' Day: 4 August is used. Should 21 September (Kwame Nkrumah's birthday) be used instead, or both? *(added Dec 12)*
- [ ] Banner views add one database write per page view with a banner. Is that acceptable for the busiest sites, or should views be sampled or batched? 1,200 views a minute per site is a placeholder limit. *(added Dec 12)*
- [ ] Should clients be able to download their campaigns' reports from the client pages? They see the Results card but have no download. *(added Dec 12)*
- [ ] Should the help centre live on its own domain (for example help.themejs…) or stay at /help on the app? It stays at /help for now. *(added Dec 12)*
- [ ] Who checks the setup steps for Shopify, WordPress, Wix, Squarespace and Webflow when those products change their menus? *(added Dec 12)*
- [ ] Are the suggested run lengths right (for example Christmas from 1 to 27 December, Black Friday 4 days either side)? *(added Dec 12)*
- [ ] Which plan includes white label? Every account has it for now. *(added Dec 12)*
- [ ] Should agencies get their own domain for client pages and the script (for example clients.agency.com)? It needs Cloudflare for SaaS custom hostnames, a paid resource, so nothing is built or created. *(added Dec 12)*
- [ ] Should client emails come from the agency's own address or domain? That needs each agency's domain verified with the email provider. For now they come from the platform's address with the agency's name. *(added Dec 12)*
- [ ] Should the client sign-in page show an agency's brand? Without a custom domain it cannot tell whose client is signing in, so it shows the themejs look. *(added Dec 12)*
- [ ] What does a trial include, and for how long? Trial accounts have no site limit and no end date for now. *(added Dec 12)*
- [ ] What happens when a paid plan ends? The account goes back to the trial for now, and its sites keep working. *(added Dec 12)*
- [ ] Are the Shop ($5, 1 site) and Agency ($29, up to 20 sites) prices final, and should there be annual plans? Both are the proposed prices from this spec. *(added Dec 12)*
- [ ] Should Stripe collect taxes (Stripe Tax) and in which currencies should prices show? US dollars only for now. *(added Dec 12)*
- [ ] When should billing go live? It needs a Stripe account (not created), live keys and a webhook endpoint. Billing is off in production until then. *(added Dec 12)*
- [ ] Shopify App Store apps that charge merchants are expected to use Shopify's own billing. Should Shopify stores pay through Shopify, or should the app stay free with payment on themejs? *(added Dec 12)*
- [ ] Should the Shopify app and the WordPress plugin be listed in the Shopify App Store and the WordPress plugin directory? Each needs an account (not created), a review and a privacy policy page. *(added Dec 12)*
- [ ] Should a Shopify store be linked to its themejs site through sign-in, instead of pasting the site ID? *(added Dec 12)*
- [ ] Theme suggestions from a page scan: should they be in the first release, later, or not at all? *(AI proposal, Dec 12)*
- [ ] May an Anthropic API account and key be created for it? It is a paid resource billed per suggestion, so nothing is created. *(AI proposal, Dec 12)*
- [ ] Which plans get suggestions, and how many a month? 20 a month per account would be a placeholder. *(AI proposal, Dec 12)*
- [ ] Which Claude model should it use? Claude Opus 5.5 is the starting point; a cheaper model costs less per suggestion and may suggest less well. *(AI proposal, Dec 12)*
- [ ] Should the outline include the page's visible text (headings, button words)? It helps the suggestion fit the shop, but it sends more of the site's content to Anthropic. Leaving it out would be the placeholder. *(AI proposal, Dec 12)*
- [ ] What should the privacy policy and terms say about page outlines sent to Anthropic, and should owners have to agree before their first scan? *(AI proposal, Dec 12)*
- [ ] Should a suggestion also pick the holiday, or only style a theme for the holiday the owner chose? Only the chosen holiday would be the placeholder. *(AI proposal, Dec 12)*
- [ ] Should clients or agency editors be able to ask for suggestions, or only owners and publishers? *(AI proposal, Dec 12)*
- [ ] Marketplace: who can sell themes? *(added Dec 5)*
- [ ] Marketplace: what commission does the platform take? *(added Dec 5)*
- [ ] Marketplace: how are sellers paid out? *(added Dec 5)*
- [ ] Marketplace: how are themes reviewed before listing? *(added Dec 5)*
