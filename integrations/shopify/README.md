# themejs Shopify app (Dec 12)

The app adds the themejs script to a Shopify store without editing theme code.

- **Theme app extension** (`extensions/themejs-embed`): an app embed named
  "themejs" with one setting, the site ID. Switched on in the theme editor
  (Online Store, Themes, Customize, App embeds), it adds
  `<script async src="https://themejs-cdn.clientra.tech/theme.js" data-site="…">`
  to the head of every storefront page. Shopify's checkout does not load app
  embeds, and the script skips cart and checkout pages anyway.
- **App page** (`/shopify` on the dashboard, `apps/web/app/shopify/route.ts`):
  shown inside Shopify admin. It checks Shopify's signature and explains where
  to find the site ID, with a button that opens the theme editor with the embed
  switched on.
- **Webhooks** (`/api/shopify/webhooks`): the three privacy topics every public
  app must answer, and uninstall. The app stores nothing about shops or their
  customers, so each signed request is acknowledged.

The app asks for no access scopes and keeps no data.

## Not done (needs your go-ahead)

Creating the app needs a **Shopify Partner account**, which is not created.
After that:

1. From this folder, run `npx @shopify/cli app config link` to create the app
   and fill in `client_id`.
2. Set `SHOPIFY_API_KEY` (the client ID) in `apps/web/wrangler.jsonc` vars and
   `npx wrangler secret put SHOPIFY_API_SECRET --env production` in `apps/web`.
3. `npx @shopify/cli app deploy` to push the extension, then try it on a
   development store.
4. Listing on the Shopify App Store needs Shopify's review, a privacy policy URL
   and listing content (placeholders for now).

The delivery host and dashboard addresses are the production placeholder domains.
