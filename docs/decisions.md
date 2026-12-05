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

## Tooling (Phase 1)

- **vinext 1.4.7** for the App Worker. `npx vinext check` reported 100% compatible. Scaffolded with `create-vinext-app --legacy-wrangler-cloudflare-init` so local dev and deploys use Wrangler, as the spec says, instead of the newer `cf` CLI (still `1.0.0-rc` at the time).
- **Shared local state:** both Workers persist to `.wrangler/state` at the repo root (`persistState` in `apps/web/vite.config.ts`, `--persist-to` for the Delivery Worker), with matching placeholder binding IDs. `remoteBindings: false` keeps the dashboard off real Cloudflare resources.
- **Tests:** Vitest 4. Delivery tests run inside the Workers runtime via `@cloudflare/vitest-plugin` (the renamed `@cloudflare/vitest-pool-workers`). Embed tests run in happy-dom.
- **Embed size check:** gzip level 9, limit 15 KB, enforced in `packages/embed/scripts/build.mjs`.
- **Delivery build:** `wrangler deploy --dry-run --outdir dist` bundles the Worker locally to prove it builds. `--dry-run` uploads nothing.
