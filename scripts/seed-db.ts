/**
 * Creates a demo account, site and published Christmas campaign in LOCAL D1,
 * using the same publish code as the dashboard, which then writes LOCAL KV.
 * Safe to re-run: it replaces the demo site's campaigns each time.
 *
 *   npm run db:migrate:local && npm run seed:db
 */
import { createCampaign, publishCampaign, updateCampaign } from "../apps/web/lib/server/index";
import { writeSiteConfig } from "../apps/web/lib/server/site-config";
import { localEnv } from "./local-env";

const ACCOUNT = "acc_demo";
const SITE = "demoSite01"; // matches the demo pages' data-site
const now = new Date();
const at = now.toISOString();

const { env, dispose } = await localEnv();
try {
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO accounts (id, name, created_at) VALUES (?, 'Demo Agency (placeholder)', ?)").bind(ACCOUNT, at),
    env.DB.prepare("INSERT OR IGNORE INTO users (id, account_id, email, created_at) VALUES ('usr_demo', ?, 'demo@example.com', ?)").bind(ACCOUNT, at),
    env.DB.prepare("INSERT OR IGNORE INTO sites (id, account_id, domain, exclude_paths, created_at) VALUES (?, ?, 'localhost', '[\"/account\"]', ?)").bind(SITE, ACCOUNT, at),
    env.DB.prepare("DELETE FROM campaigns WHERE site_id = ?").bind(SITE),
  ]);
  await writeSiteConfig(env, SITE, now);

  const draft = await createCampaign(env, ACCOUNT, { siteId: SITE, themeId: "builtin-christmas" }, now);
  const settings = { ...draft.settings, countdown: { target: "2026-12-25T00:00:00Z", label: "Christmas in" } };
  await updateCampaign(env, ACCOUNT, draft.id, { settings, startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-27T00:00:00Z" }, now);
  const live = await publishCampaign(env, ACCOUNT, draft.id, now);
  console.log(`Demo site ${SITE}: campaign ${live.id} is ${live.state}.`);
} finally {
  await dispose();
}
