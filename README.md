# PRODUCT_NAME

Seasonal and campaign themes for any website, added with one script tag. See [`spec.md`](spec.md) (source of truth) and [`docs/decisions.md`](docs/decisions.md).

## Layout

```text
apps/web          Next.js dashboard and API (vinext on Workers)
apps/delivery     Delivery Worker: theme.js, config, artwork, ping
packages/embed    Embed script (built to packages/embed/dist/theme.js)
packages/shared   Config schema and types
migrations        D1 migrations
```

## Commands

Requires Node 22 or 24 (LTS). Everything runs locally; nothing here deploys.

```bash
npm install
npm run build          # embed (with 15 KB size check), delivery bundle, web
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
