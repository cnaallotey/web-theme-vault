/** Rebuilds every site's config in LOCAL KV from LOCAL D1 (D1 is the source of truth). */
import { rebuildAllSiteConfigs } from "../apps/web/lib/server/site-config";
import { localEnv } from "./local-env";

const { env, dispose } = await localEnv();
try {
  const done = await rebuildAllSiteConfigs(env);
  for (const d of done) console.log(`site:${d.siteId}  ${d.campaigns} campaign(s)`);
  console.log(`Rebuilt ${done.length} site config(s).`);
} finally {
  await dispose();
}
