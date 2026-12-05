# themejs

Seasonal and campaign themes for any website, added with one script tag. See [`spec.md`](spec.md) (source of truth) and [`docs/decisions.md`](docs/decisions.md).

## Layout

```text
apps/web          Next.js dashboard and API (vinext on Workers)
apps/delivery     Delivery Worker: theme.js, config, artwork, ping
packages/embed    Embed script (dist/theme.js) and ornament engine (dist/ornaments.<hash>.js, art in art/)
packages/shared   Config schema and types
migrations        D1 migrations
```

## Commands

Requires Node 22 or 24 (LTS). Everything runs locally; nothing here deploys.

```bash
npm install
npm run build          # embed (size checks: theme.js 15 KB, ornaments 10 KB), delivery bundle, web
npm test               # all tests
npm run typecheck
npm run dev:delivery   # http://localhost:8787  (theme.js, /v1/config/:siteId)
npm run dev:web        # http://localhost:5173  (dashboard)
```

Both Workers share local D1, KV and R2 data in `.wrangler/state`.

## Try the demo

```bash
npm run db:migrate:local   # create local D1 tables and built-in themes
npm run seed:local         # artwork to local R2 (and the hand-written demo config to KV)
npm run seed:db            # demo account, site and published campaign via the real publish code
npm run dev:delivery       # terminal 1
npm run demo               # terminal 2: demo shop on http://localhost:8788
```

`npm run kv:rebuild:local` rebuilds every site's config in KV from D1.

The demo shop links to test pages for checkout, an excluded path, a site with no config and an unreachable platform.

## Try the dashboard

```bash
npm run db:migrate:local   # once, and after pulling new migrations
npm run dev:delivery       # terminal 1: http://localhost:8787
npm run dev:web            # terminal 2: dashboard on http://localhost:5173
npm run demo               # terminal 3: demo shop on http://localhost:8788
```

Sign up at http://localhost:5173/signup. No email is sent locally (`MAIL_MODE=console`): the sign-in link is printed in the dashboard's terminal.

Add the site `localhost` to preview on the demo shop. The shop's script tag uses the seeded site `demoSite01`, so a preview link for a new site falls back to that site's live theme there. Paste the new site's script tag into `demo/index.html` to preview it on the real page, or use the sample page shown under each preview link.

Install detection: loading a page with the script sends one ping per browser a day. To ping again from the same browser, remove the `tpv1:ping:SITE_ID` entry from the shop page's local storage.

## Production

| What | Where |
| --- | --- |
| Dashboard (App Worker `themejs-app`) | https://themejs.clientra.tech |
| Script, config, artwork, pings (Delivery Worker `themejs-delivery`) | https://themejs-cdn.clientra.tech |
| D1 / KV / R2 | `themejs-db` / `themejs-config` / `themejs-artwork` |

Both Workers read their live settings from `env.production` in their `wrangler.jsonc`. Each deploy runs the tests first.

```bash
npm run db:migrate:prod        # apply new migrations to themejs-db
npm run artwork:upload:prod    # upload themes/artwork to themejs-artwork
npm run deploy:delivery        # script + Delivery Worker
npm run deploy:web             # dashboard
```

Sign-in emails go through Resend. The API key is a Worker secret, never in the repo:

```bash
cd apps/web && npx wrangler secret put RESEND_API_KEY --env production
```
