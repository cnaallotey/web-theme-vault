# Decisions

Choices made while building. `spec.md` stays the source of truth; this file records defaults the owner approved and tooling choices.

## Approved defaults (Dec 5, 2026)

| # | Topic | Decision |
| --- | --- | --- |
| 1 | Dashboard timing | Build straight through; no pause after Phase 3 for outreach. |
| 2 | Preview route | Add `GET /v1/preview/:token` to the Delivery Worker. Links look like `client-site.com/?theme_preview=TOKEN`; tokens expire after 24 hours. |
| 4 | Repository | Separate git repo in `web-theme-vault`. |
| 5 | Closed banner | Remembered in `localStorage`, keyed by campaign ID. Not a cookie, no personal data. |
| 6 | Checkout pages | Skipped when the path matches `/checkout`, `/cart`, `/basket`, `/payment` or `/order`, plus an optional per-site exclude list. |
| 7 | Countdown target | A fixed moment set by the owner in their browser's timezone, stored in UTC. |
| 8 | Overlapping campaigns | Refused: one campaign per site at a time. |
| 9 | Uploads | No user uploads in v1. Particles drawn in code; R2 holds placeholder art. |
| 10 | Users and roles | One user per account at sign-up, no invites. `role` kept but not enforced. |
| 11 | Plan site limits | Plan stored, limits not enforced. Dec 12: paid plans now stop new sites past their limit (see "Billing, test mode"). |
| 12 | Install ping | Sent on a sample of page loads, rate limited by site ID, Origin checked against the site's domain. |
| — | Scope change | Site element theming (preset groups; colours, shape and borders, decorations) and the theme builder are in the first release. Marketplace planned in the data model only. See `spec.md`. |

## Product name (Dec 5, 2026)

- **themejs**, written in lower case as given. It replaces the `PRODUCT_NAME` placeholder in the dashboard and README. Internal identifiers that people never see (`tpv1:` storage keys, `data-theme-platform`) are unchanged.

## Tooling (Phase 1)

- **vinext 1.4.7** for the App Worker. `npx vinext check` reported 100% compatible. Scaffolded with `create-vinext-app --legacy-wrangler-cloudflare-init` so local dev and deploys use Wrangler, as the spec says, instead of the newer `cf` CLI (still `1.0.0-rc` at the time).
- **Shared local state:** both Workers persist to `.wrangler/state` at the repo root (`persistState` in `apps/web/vite.config.ts`, `--persist-to` for the Delivery Worker), with matching placeholder binding IDs. `remoteBindings: false` keeps the dashboard off real Cloudflare resources.
- **Tests:** Vitest 4. Delivery tests run inside the Workers runtime via `@cloudflare/vitest-plugin` (the renamed `@cloudflare/vitest-pool-workers`). Embed tests run in happy-dom.
- **Embed size check:** gzip level 9, limit 15 KB, enforced in `packages/embed/scripts/build.mjs`.
- **Delivery build:** `wrangler deploy --dry-run --outdir dist` bundles the Worker locally to prove it builds. `--dry-run` uploads nothing.

## Phase 2 (embed script and Christmas theme)

- **Theme format:** one `ThemeDocument` (see `packages/shared/src/schema.ts`) covers the banner, countdown, particles, accent colour and site element rules. Values are hex colours, bounded integers, fixed words, plain text or http(s) URLs only. Unknown fields are dropped.
- **One validator for everything:** `validateSiteConfig` in `packages/shared` is used by the seed script now, the App Worker in Phase 3 and the embed script in the browser, so the script also rejects anything unsafe.
- **Server clock:** `GET /v1/config/:siteId` returns `{ now, config }`. The script schedules against the server's time, so a wrong visitor clock cannot show or hide a campaign. Responses may be up to 60 s old, so starts and ends can be off by up to about a minute.
- **5 minute budget:** KV propagation (about 60 s) + KV edge cache (60 s) + browser cache (60 s). Not yet measured on real Cloudflare (local only).
- **Element styles** go into one `<style data-theme-platform>` in the page head with `!important`, so they win over the site's class-based styles. **Decorations** are CSS background patterns (no pseudo-elements, no layout changes), so they work on `<input>` buttons and never move anything.
- **Banner** sits at the bottom by default in the Christmas theme, so it does not cover site navigation. It is a fixed overlay inside a Shadow DOM.
- **Closing the banner** hides the banner and stops particles; element styles stay. Remembered per campaign in `localStorage`.
- **Checkout pages:** on default checkout paths the script makes no request at all. On paths from the site's `excludePaths` the whole theme stays off. A once-a-second check follows single-page-app navigation and starts or ends campaigns on time; it stops once no campaign is live or upcoming.
- **Artwork:** served from R2 with the content type taken from the extension, `nosniff` and a sandboxing CSP. The star icon is placeholder art.

## Phase 3 (D1 schema and publishing)

- **Schema:** `migrations/0001_initial.sql` holds the five spec tables. Additions: `sites.exclude_paths` (decision #6), `themes.account_id` and `themes.visibility` (Dec 5 scope change), `created_at` and `updated_at`, and a `UNIQUE (account_id, domain)` on sites. Two accounts can add the same domain because domains are not verified.
- **Built-in themes** are generated from `themes/*.json` into a migration (`npm run themes:migration -- 0003_name`), validated first. Applied migrations are never edited.
- **Campaign status** records intent only (`draft`, `published`, `off`). Whether it is scheduled, live or ended is worked out from the UTC dates.
- **Campaign settings** hold the full theme document, copied from the theme when the draft is created and then edited. Editing the theme later does not change existing campaigns.
- **Ownership:** every query in `apps/web/lib/server` filters on the account, and campaigns are reached through their site. Anything belonging to another account is reported as not found. `site-config.ts` takes a bare site ID and is internal: only called after an ownership check, or by the local rebuild script.
- **One campaign at a time per site:** the overlap check and the status change run in one SQL statement, so two publishes at once cannot both pass. Back-to-back campaigns (one ends when the next starts) are allowed.
- **Order of writes:** D1 first, then KV. If the KV write fails, the owner sees "saved, but the live site could not be updated" and can simply publish or switch off again; both are safe to repeat. `npm run kv:rebuild:local` rebuilds every site's KV copy from D1.
- **Published config** holds only the site ID, exclude paths and live or upcoming published campaigns (ID, dates, theme). Ended campaigns are dropped on the next write.
- **Off switch, measured locally:** the Delivery Worker served the new config immediately; the demo page dropped the theme on the first load after the browser's 60 s cache ran out. A page that stays open keeps the theme until the visitor navigates or reloads.

## Phase 4 (dashboard)

- **Auth: email sign-in links** (chosen Dec 5). No passwords. Links are 43 random characters, stored only as a SHA-256 hash, single use, valid 15 minutes. Opening a link shows a "Sign in" button and only the button press uses it up, so mail scanners that open links do not sign anyone in. The reply never says whether an email has an account.
- **Sessions:** a random token in an `HttpOnly`, `SameSite=Lax` cookie (`__Host-session` on https, `session` on plain-http local dev), stored hashed in D1, valid 30 days and extended while in use. Signing out deletes it.
- **Rate limits:** sign-in and sign-up requests are limited to 5 per email and 20 per IP an hour, as a fixed window in D1 (`rate_limits`).
- **Email provider:** placeholder. `MAIL_MODE=console` prints links to the terminal. Any other value refuses to send until a provider and sending domain are chosen (open question).
- **Every dashboard page** calls `requireAccount()`; **every action** goes through `run()`, which checks the request's `Origin` against `APP_ORIGIN` and then the session. `test/route-guards.test.ts` fails if a page or action skips either. The data layer still scopes every query by account, so another account's site, campaign or theme is a 404.
- **Preview links:** the app writes the draft config to KV under `preview:{token}` (32 random characters) for 24 hours. The embed script reads `?theme_preview=TOKEN`, keeps it for the tab in `sessionStorage`, and fetches `/v1/preview/:token` (never cached). `?theme_preview=off` leaves preview mode. Previews show a "Theme preview" badge. A token for a different site, or an expired one, falls back to the live theme.
- **Sample preview page:** `/preview/sample` on the dashboard serves a plain shop page with the real embed script, shown in a frame under each preview link. The frame is sandboxed (`allow-scripts` only), so code in it cannot reach the dashboard. It sends `frame-ancestors 'self'` instead of `X-Frame-Options`, which blocks sandboxed frames. Note: the Claude app's built-in browser refuses sandboxed frames (`ERR_BLOCKED_BY_CLIENT`); Chrome shows them.
- **Open pages pick up changes:** the embed script re-checks the config every 5 minutes while the tab is visible (chosen Dec 5). With the caches above, an open page drops a switched-off theme within about 8 minutes at worst, and new page loads within about 3.
- **Dates** are entered in the owner's time zone (shown on the form) and stored as UTC.
- **Themes:** built-in themes are read-only. "Make a copy" creates a private theme the account can edit. A campaign copies the theme when created, so editing a theme never changes a running campaign.
- **Headers:** dashboard pages send `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: same-origin` (sign-in tokens are in URLs) and `nosniff`.

## Phase 5 (install detection)

- **Ping:** after the script loads a site's config, it sends `POST /v1/ping` with the body `{"site":"SITE_ID"}` and nothing else: no cookies, no referrer, text/plain so there is no CORS preflight. Fire and forget; failures are ignored.
- **How often:** at most once a day per browser and site, remembered as a local timestamp in `localStorage` (`tpv1:ping:SITE_ID`), which never leaves the browser. If storage is blocked the script does not ping, so it can never ping on every page. No ping on checkout pages, skipped paths or in preview mode. Request volume is about one small request per unique visitor per day. There is no random sampling, because the owner's own first visit must be detected straight away.
- **Rate limit:** Workers rate limiting binding `PING_LIMITER`, 10 pings a minute per site ID, keyed on the site ID only (no visitor IP). Over the limit answers 429. The limit applies per Cloudflare location, as Workers rate limiting does. `namespace_id` is a placeholder.
- **Only the site's own domain counts:** the request's `Origin` must match the site's domain, with or without `www.`. Pings from other domains, from the dashboard's sample preview page or without an Origin are ignored. A staging or preview domain that is not the added domain therefore does not count. `Origin` can be forged outside a browser, so this stops honest mistakes, not deliberate faking.
- **Cost control:** checks run cheapest first: body size (128 bytes) and shape, Origin, rate limiter, then a cached KV read that proves the site exists, and only then one D1 `UPDATE` of `last_seen_at`. That update only runs when the stored time is over 10 minutes old, so a busy site writes to D1 at most about 6 times an hour.
- **No information leak:** valid pings answer 204 whether or not anything was recorded, so the route does not reveal which site IDs exist.
- **The Delivery Worker writes only `sites.last_seen_at`**, as the spec says. It reads `domain` in the same `UPDATE`'s condition.
- **Dashboard:** "Not detected yet" (with what to do), "Detected, seen 3 hours ago", or "Not seen for N days" after 7 days. With once-a-day pings and 10-minute steps, "last seen" is approximate.
- **Entry module rule:** workerd treats every named export of the Delivery Worker's `src/index.ts` as an entry point and will not start if one is not a handler. Helpers live in other files; `test/entry-exports.test.ts` enforces this. (Found in the local check: the tests passed but `wrangler dev` refused to start.)
- **To confirm before deploying:** that Workers rate limiting is included in the chosen Workers plan at no extra cost.

## Phase 6 (New Year and Black Friday themes)

- **Two new built-in themes** in `themes/new-year.json` and `themes/black-friday.json`, shipped by migration `0004_new_year_black_friday.sql` (generated; it upserts all built-in themes, so Christmas is rewritten unchanged).
  - **New Year:** midnight navy and gold, pill buttons with a glow, sparkle pattern on the header, falling confetti, a starburst icon.
  - **Black Friday sale:** black and yellow, square bordered buttons that invert on hover, diagonal stripes on the footer, a price-tag icon, no particles (a sale theme stays calm and fast).
- **Same building blocks as Christmas:** no new decorations or effects, so the embed script did not change.
- **No countdowns in built-in themes:** a fixed date would go stale after one season. Owners add a countdown per campaign in the editor.
- **Contrast:** every built-in theme must meet WCAG AA (4.5:1) for banner text, element text on its own background, hover states, and text without a background on a white page. `packages/shared/test/builtin-themes.test.ts` checks it.
- **Readability over decoration:** New Year's footer has no pattern, because multicolour confetti dots behind footer text hurt readability. Black Friday's footer stripes stay: they are one even grey, and the yellow text keeps about 6.9:1 on the lighter stripe.
- **Still placeholders:** banner copy, link URLs (`example.com`) and artwork (`themes/artwork/placeholder/`), per the open artwork question.

## Phase 7 (ornaments)

Defaults approved Dec 5: ornament code in its own file, preset targets only, built-in library only, spec updated.

- **Format:** `ThemeDocument.ornaments`, up to 8 per theme. Each names an art from the library, a target, an anchor (four corners and four edges), a size in px or % of the target, optional offset, rotation, per-layer colours, motion (sway, twinkle, bounce), "every one" or "first only", and hide on phones. `packages/shared/src/ornaments.ts` holds the format and the art manifest; `validate.ts` checks it like everything else and drops unknown fields.
- **Art is CSS masks, not SVG markup.** Each picture is one or more single-colour SVG layers (`packages/embed/art/<art>/<n>.svg`). Each layer is drawn as a coloured box with the SVG as its `mask-image`, so a theme can recolour every layer and no SVG ever enters the host page. A test checks every file has only plain shapes: no script, links, styles, events or embedded data.
- **Edge art** (snow pile, icicles, string lights) repeats along the top or bottom edge of its target and follows rounded corners. Other art keeps its proportions. Each art has a `sink`, how far it overlaps into its target, so a hat sits on the logo instead of floating above it.
- **Served as static files of the Delivery Worker,** not from R2: art and engine ship and version together. `ornaments.<hash>.js` is cached for a year; art for a day. Both send `Access-Control-Allow-Origin: *`, needed for `integrity` and for CSS masks.
- **Separate engine file:** theme.js knows the engine's hashed name and SRI hash at build time (esbuild `define`). It loads the engine only when the live campaign has ornaments. If the file cannot load (site CSP, offline, wrong hash) or the engine throws, the rest of the theme still shows. Sizes now: theme.js 8.96 KB, engine 4.28 KB gzip (limits 15 KB and 10 KB, both checked on every build).
- **Placement:** ornaments are positioned from the target's on-screen box, in a layer inside the campaign's Shadow DOM. Targets in fixed elements use a fixed layer, so they do not lag on scroll. Positions update on resize, scroll, page changes (MutationObserver) and once a second as a safety net.
- **Hiding:** an ornament hides when its target has no size, is `visibility:hidden`, is scrolled out of a clipping container, or is covered at its centre by something else, such as a menu, a cookie notice or our own banner.
- **Limits:** 24 per ornament and 40 on a page. Closing the banner removes ornaments too.
- **Targets are best guesses:** logo is the first element named like "logo" (not "logout"), preferring the picture inside, then the home link in the header. Main button is the largest visible button, preferring `primary`, `cta` or `hero` class names and anything above the fold. Product cards use common shop markup (`.product-card`, `li.product`, `[data-product-id]`, schema.org Product). Header and footer skip those inside articles and sections. Headings are measured by their text, not their full-width box.
- **Built-in themes** got ornaments in migration `0005_ornaments.sql`: Christmas (Santa hat on the logo, holly by the main heading, twinkling lights under the header, snow on buttons; the snow replaces the old CSS snowcap on buttons), New Year (party hat, firework by the heading, a twinkling star on the main button), Black Friday (sale tags on product cards).
- **White snow on white pages:** the snow pile's back layer is a light blue outline that peeks out above the snow, so it shows on light backgrounds.
- **Dashboard:** an Ornaments section in the theme and campaign editors (`components/OrnamentsEditor.tsx`), with thumbnails drawn the same way as on sites. Form controls shared with the theme editor moved to `components/controls.tsx`.
- **Not done yet:** uploaded artwork, a click-to-pick target in the preview, drag to position. The art is placeholder, per the open artwork question.

## Deployment (Dec 5, 2026)

- **Hosts:** dashboard at `themejs.clientra.tech`, script and config at `themejs-cdn.clientra.tech` (chosen Dec 5). They are separate origins, so the dashboard's cookie and pages never share an origin with files served to client sites. Both names are one level under clientra.tech, so Cloudflare's free certificate covers them. They are Workers custom domains, which take priority over the `*.clientra.tech` wildcard that points to Vercel. `*.workers.dev` and preview URLs are off for both Workers.
- **Account and plan:** Cloudflare account of charlesallotey1995@gmail.com, on Workers Paid (as stated Dec 5).
- **Resources:** D1 `themejs-db` (Western Europe), KV `themejs-config`, R2 `themejs-artwork`, rate limiter namespace `73001`. The IDs are in `env.production` of both `wrangler.jsonc` files; they are not secrets.
- **Email: Resend** (chosen Dec 5), called over its HTTP API with no SDK. The sender is `themejs <signin@themejs.clientra.tech>` (`MAIL_FROM`), so `themejs.clientra.tech` must be verified in Resend. The API key is the Worker secret `RESEND_API_KEY`. Console mode only works on localhost, so a misconfigured deploy can never write live sign-in links to logs. Failures log the HTTP status only, never the address.
- **Deploys run the tests first.** `npm run deploy:web` builds with `CLOUDFLARE_ENV=production`, so the built `dist/server/wrangler.json` holds the production settings.
- **Logs:** Workers Logs are not turned on. The Delivery Worker handles visitor requests, and the spec says no visitor personal data. Use `wrangler tail` to debug.

## Team and activity (Dec 11, 2026)

- **Replaces default #10.** Accounts can have several people. Roles were picked on Dec 11: owner (everything), publisher (everything except the team), editor (edit and preview).
- **Where each action sits:** editors can create and save themes and draft campaigns, preview, use click-to-pick, upload and delete unused files, save brand colours and make or stop approval links. Publishing, switching off, saving a published campaign (that changes the live site at once), adding sites, pages to skip and everything on the Clients pages need publisher. Inviting, role changes and removing people need owner.
- **Role column:** `users.role` (0001) allowed only owner and member, and SQLite cannot widen a CHECK without rebuilding the table, which would cascade-delete every session. So 0013 adds `team_role` and `role` stays unused.
- **One account per email:** `users.email` is unique, so a person belongs to one account. Joining with an email that has another account is refused on the join page; the inviter is not told, the same way sign-in never says whether an email has an account.
- **Activity log:** written by the dashboard actions after a change succeeds, and by approval answers and team joins where they happen. A failed log write is reported in the Worker log but never undoes the change. Names are copied as text. Previews and click-to-pick are not logged. Placeholders: kept 365 days, 25 people an account, 20 invitations an hour (open questions in `spec.md`).

## Email alerts and campaign groups (Dec 11, 2026)

- **Alerts sent:** to the agency's team when a client approves or asks for changes (from the approval link or the client pages), and about a day before a published campaign's run starts or ends. Each person turns each kind on or off on the Team page; all are on until turned off (placeholder, open question in `spec.md`). Alerts go only to people in the campaign's own account.
- **Answer alerts** go out with `waitUntil` after the answer is saved, so the client does not wait for email, and a failed email never loses the answer. Approvals call them through a callback, which keeps `approvals.ts` from importing the alerts code.
- **Timed job:** the App Worker now has its own entry, `apps/web/worker/index.ts`, which hands every request to vinext and adds a `scheduled` handler. A cron trigger runs it every 15 minutes (cron triggers are free). It announces runs that start or end between one hour and one day from now; closer than an hour is skipped as too late to act on. Each run is recorded in `alerts_sent` (kind, campaign, that year's start) before its emails go, so a yearly campaign is announced every year and overlapping jobs never send one twice. A run recorded but not emailed is not retried. At most 50 runs a go; the rest wait 15 minutes.
- **Before a start, the email warns** when the script has not been detected on the site or not seen for 7 days (the same rule as the Sites page), and when the client has not approved the current version.
- **The job reads every account's published campaigns,** the one place that does. It sends each campaign's email only to that campaign's account, and changes nothing.
- **Sender:** alerts use the same `MAIL_FROM` as sign-in emails (`signin@themejs.clientra.tech`) until a sender is chosen (open question).
- **Campaign groups ("bulk publish"):** one theme on several sites with the same dates. Making a group makes a draft on each site (needs edit). Publishing, switching off and new dates go through the same functions as doing it one campaign at a time, so every check (overlap, limits, editors and live campaigns) still applies; one site's refusal does not stop the others, and each one is reported by domain. Each site's campaign can still be changed on its own. Each change is logged on its own campaign, so its History shows it. Placeholder: 50 sites a group.
- **Actions split:** the shared guard (`run`), the log helper and the form readers moved to `app/(app)/action-kit.ts`, and group actions live in `group-actions.ts`. The route guard test checks every `*actions.ts` file in the dashboard.
- **Local testing:** `curl "http://localhost:5173/cdn-cgi/handler/scheduled"` runs the job once against the local database; with `MAIL_MODE=console` the emails print in the dev server's terminal.

## Moving holidays and the planner (Dec 12, 2026)

- **Holiday dates live in `packages/shared/src/holidays.ts`:** fixed days, Western Easter worked out by the anonymous Gregorian rule, weekday rules (second Sunday of May, third Sunday of June, the day after the fourth Thursday of November, first Friday of December), and Eid from a table of expected dates for 2026 to 2035. The Eid table is a placeholder to confirm (open question in `spec.md`). All days are midnight UTC.
- **A campaign that follows a holiday** is a yearly campaign with a `holiday` key. Its saved dates are the first run; the anchor is the holiday day nearest to them, which must be within 31 days. Each later run moves by the days between that year's holiday and the anchor, so the time of day and length stay the same. Fixed holidays are refused (the plain yearly repeat covers them).
- **The script stays the same.** Only the App Worker knows about holidays: it sends the current or next run as plain dates. The 15-minute job (`refreshHolidayRuns`) rewrites a site's config once after a run ends, recorded in `holiday_runs_written`, so the next run is in place long before it starts. The embed bundle does not include the holiday code; its size is unchanged (theme.js 14.09 KB gzip).
- **Approvals:** the holiday is part of what an approval covers only when one is set, so approvals given before Dec 12 stay valid.
- **Clashes** are checked run by run for 10 years, so a fixed yearly campaign and an Easter one clash only if they meet in some year.
- **Planner:** `/planner` lists the next 366 days of holidays each site marks, with the site's campaign for it: any live or scheduled campaign whose run covers the day, whatever its theme, or else a draft whose dates cover it. A Black Friday sale still running on 25 December counts as planned for Christmas. Starting from the planner makes a draft (or a campaign group for several sites) with the holiday's theme and suggested dates; it needs edit. A site's holiday list needs edit too, since it changes nothing visitors see. `?site=` shows one site and is refused for another account's site.
- **Nudges:** a fourth email alert kind, on by default. The job sends them in its 08:00 UTC run, for holidays 14 days away or closer with at least one site lacking a campaign, once per holiday per account (`nudges_sent`). The Sites page shows the same nudge.
- **Mother's Day** has two entries, Mothering Sunday (UK and Ireland) and Mother's Day in May (Ghana, US and many others), rather than a setting.

## Banner views, reports and exports (Dec 12, 2026)

- **Banner views** are a fifth counted event (`s`, `banner_view`). The script sends it once per page view, right after the banner is on the page, so a visitor who closed the banner, a theme without a banner, and preview links send none. The embed grew by 0.01 KB (theme.js 14.10 KB gzip).
- **The table was rebuilt** (`0016_banner_views.sql`) because SQLite cannot change a CHECK: same columns, counts copied, plus an index on `day` for reports across campaigns. Local counts from Dec 6 and 7 came through unchanged.
- **Views get their own rate limiter** (`VIEW_LIMITER`, 1,200 a minute per site, placeholder) alongside `EVENT_LIMITER` (300 a minute) for clicks. Popup views moved to it too. Without this, a busy site's views would use up its click limit. Rate limiter bindings come with Workers; production needs the new binding deployed with the Delivery Worker.
- **Write volume:** every page view with a banner is one D1 write. That is the main cost of this feature and is an open question in `spec.md` (sample or batch for the busiest sites).
- **Banner click rate** is clicks over views, shown only where there are views and no more clicks than views, since clicks were counted from Dec 7 and views only from Dec 12.
- **Reports page** (`/reports`): the last 7, 30, 90 or 365 days, or any range up to 366 days, for all sites, one site or one client's sites. Totals, a chart of banner views per day (banner clicks for ranges before views existed), and one row per campaign with activity. Any team role can read it.
- **CSV exports** go through `GET /reports/export`, a route handler, not a server action, so it can send a file. It checks the session itself (route handlers are not covered by the dashboard layout), answers 404 for anything not the account's, and is never cached. Cells are always quoted, and a cell that starts like a formula gets an apostrophe. Files start with a byte order mark so Excel reads UTF-8. The route guard test checks every dashboard route handler.
- **Clients** still see the Results card on the client pages, now with banner views, but no download link: the export route is for the team. Whether clients get downloads is an open question.

## Help centre, tips and developer docs (Dec 12, 2026)

- **Public, at `/help`,** outside the signed-in area, in the dashboard's look, so agencies can send links to clients and developers. Listed in the sitemap and allowed in robots.txt. robots.txt now also keeps out the pages added since Dec 7 and the token pages (`/approve`, `/join`).
- **Content is data** in `apps/web/lib/help/` (`using.ts`, `clients.ts`, `developers.ts`): blocks of plain text with three inline marks (links, code, bold), drawn by `components/help/HelpBody.tsx` as React text. No Markdown library and no HTML parsing. Links that are not this site's paths, anchors or https stay as text.
- **Facts come from the code where they can:** the install line is the same `installSnippet()` the site page uses, and lifetimes, limits, role descriptions, report events, ornament targets and the moving holidays are read from their constants. Tests check every link and tip resolves to a real article, heading or dashboard page, and that the privacy page lists every event the script sends.
- **Three sections:** using themejs (13 guides), for clients (4, linked from the client pages' header and the approval page), for developers (9: the script tag, CSP, privacy and data, preview links, skipped pages, the accent variable, ornament targets, delivery endpoints, removing).
- **Search** is server-side over title, summary, keywords and text: every word must match, title matches rank first. No search service.
- **Tips:** one line at the top of nine dashboard pages, from `lib/help/tips.ts`, with a link to the guide. "Hide tip" is remembered in that browser's localStorage only; nothing is stored on the server. Tips appear after the page loads, so a hidden one never flashes.
- **Developer facts worth knowing,** found while writing: the script needs a classic `<script>` (it reads `document.currentScript`), and sites with a CSP need `style-src 'unsafe-inline'` because the script adds `<style>` elements. There is no way to delete a site yet, so "Removing the script" says to switch off its campaigns.

## White label (Dec 12, 2026)

- **Stored on the account** (`migrations/0017_white_label.sql`): `brand_name`, `brand_logo`, `brand_colour`, `brand_contact`, `brand_hide_platform`. Empty values fall back to the account name and the platform look. The database also checks the colour's form.
- **Set on the Clients page,** "How your clients see you", with a live preview of the client header. Needs publish, like the rest of looking after clients, because clients see it at once. Saving is logged as `account.branding_saved`.
- **Safe by construction:** the colour is a checked six-digit hex value set as CSS variables (`--brand`, `--brand-on`), never free CSS; the text colour on it is picked by contrast. The logo is a key from the account's own image uploads, served by the delivery Worker like theme pictures, and an upload in use as the logo cannot be deleted. The contact becomes a `mailto:` or https link only. The name is text, at most 60 characters, without `<>"`.
- **Where it shows:** the approval page (its frame moved to `app/approve/[token]/layout.tsx` so it can read the link), the client pages, the client invitation and sign-in emails, and the agency name shown to clients (`COALESCE(brand_name, name)`). "Leave out the themejs name" removes "Made with themejs", the platform help links and the platform name from client emails; the help link becomes the agency's contact.
- **Whose brand:** an approval link shows its campaign's agency. The client pages and the sign-in email show a brand only when every client the person belongs to is under one agency; otherwise neutral, so one agency's brand never shows to another agency's client. The client sign-in pages are shared, so they stay neutral.
- **Email sender:** the platform's verified address is kept and only the display name changes (`"Agency via themejs" <address>`, or `"Agency" <address>` when hidden), with quotes, angle brackets, commas, colons and line breaks removed. Email logos are used only for PNG, JPEG and GIF, which email programs show. The email parts live in `lib/server/brand-mail.ts`, which imports nothing, so the mailer does not depend on the rest of the server code.
- **Not built (open questions):** custom domains (Cloudflare for SaaS, paid), a sender address per agency, which plan includes it, and a branded sign-in page.

## WordPress plugin and Shopify app (Dec 12, 2026)

- **In `integrations/`,** outside the four architecture modules, since neither is TypeScript code the apps import. Its own vitest project (Node) reads the files and, when PHP is installed, lints the plugin and runs its functions with stubbed WordPress functions.
- **Both only add the script tag for a pasted site ID.** No sign-in, no data stored, no requests from the store or the WordPress server. The site ID must have the shared form (`/^[A-Za-z0-9_-]{8,64}$/`) and is escaped; the tag is a classic async script, as the script needs.
- **WordPress** (`integrations/wordpress/themejs`): Settings, themejs (needs `manage_options`); `wp_enqueue_script` with the async strategy (WordPress 6.3+), `data-site` added in `script_loader_tag`; front end only. The delivery and app hosts can be changed with `THEMEJS_SCRIPT_ORIGIN` / `THEMEJS_APP_ORIGIN` or filters, https only (or localhost). `readme.txt` is in the plugin directory's format with the required External services section. Uninstalling deletes the option.
- **Shopify** (`integrations/shopify`): a theme app extension with one app embed, `themejs`, in the head, with a site ID setting; Liquid checks each character before adding the tag. The app asks for no access scopes. Its page (`/shopify`) is shown inside Shopify admin: it checks Shopify's HMAC and the shop domain, may be framed only by that shop's admin, and links to the theme editor with the embed switched on. `/api/shopify/webhooks` checks the body's HMAC and acknowledges the three privacy topics and uninstall, since nothing is stored. Without `SHOPIFY_API_KEY` and `SHOPIFY_API_SECRET` both answer 503.
- **Not done (needs accounts, ask first):** a Shopify Partner account and the app itself (the client ID is a placeholder), a WordPress.org account, store listings and their reviews.

## Billing, test mode (Dec 12, 2026)

- **Stripe Checkout and Stripe's billing page,** over Stripe's HTTP API with fetch, no SDK. `BILLING_MODE` is `off` (production for now), `stripe` or `local`. In `stripe` mode a live key (`sk_live_`/`rk_live_`) turns billing off with a message: test mode only. `local` mode, allowed only on localhost, applies a plan at once with no payment, so the flow can be tried without a Stripe account.
- **Plans** are the spec's proposed Shop ($5, 1 site) and Agency ($29, up to 20 sites); trial accounts keep working with no limit (open question). A paid plan only blocks adding sites past its limit; sites already there keep working. `accounts.plan` stays what the app reads, set from the subscription (`subscriptions` table, migration 0018).
- **Owners only:** a new `billing` permission, owner only. Choosing a plan is logged in the activity log.
- **Webhook** at `/api/billing/stripe`: `Stripe-Signature` checked (HMAC-SHA256, five-minute window); each event recorded in `billing_events` after it is handled, so retries change nothing; subscription changes carry Stripe's event time, and an older one never overwrites a newer one. The plan comes from the price ID, so changes in Stripe's billing page are followed. The account is found by the subscription's `account_id` metadata (set at checkout) or by its Stripe customer. `past_due` keeps the plan while Stripe retries; `canceled`, `unpaid` and `incomplete_expired` go back to the trial (placeholder).
- **Only Stripe's own pages are followed** after asking Stripe for one (`checkout.stripe.com`, `billing.stripe.com`).
- **Not done (needs a Stripe account, ask first):** the Stripe account, products and prices, the webhook endpoint and live keys. Paystack and cedis remain an open question.
