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
| 11 | Plan site limits | Plan stored, limits not enforced. |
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
