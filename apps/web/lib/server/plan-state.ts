import { writeSiteConfig } from "./site-config";
import type { Bindings } from "./types";

/**
 * Whether an account's themes show on its sites (Dec 13). When a trial or a
 * paid plan ends, the sites keep working but their configs are rewritten with
 * no campaigns; choosing a plan rewrites them from D1 again. Nothing in the
 * account is deleted either way.
 */

/** Rewrites every site of the account. A failed write is logged; the next publish or plan change retries it. */
async function rewriteSites(env: Bindings, accountId: string, now: Date): Promise<void> {
  const { results } = await env.DB.prepare("SELECT id FROM sites WHERE account_id = ?").bind(accountId).all<{ id: string }>();
  for (const { id } of results) {
    try {
      await writeSiteConfig(env, id, now);
    } catch (err) {
      console.error("Could not rewrite a site's config after a plan change", err instanceof Error ? err.message : err);
    }
  }
}

/** Shows or stops the account's themes. Returns true when anything changed. */
export async function setThemesShowing(env: Bindings, accountId: string, showing: boolean, now = new Date()): Promise<boolean> {
  const res = showing
    ? await env.DB.prepare("UPDATE accounts SET themes_off_at = NULL WHERE id = ? AND themes_off_at IS NOT NULL").bind(accountId).run()
    : await env.DB.prepare("UPDATE accounts SET themes_off_at = ? WHERE id = ? AND themes_off_at IS NULL").bind(now.toISOString(), accountId).run();
  if (!res.meta.changes) return false;
  await rewriteSites(env, accountId, now);
  return true;
}

/**
 * For the timed job: stops the themes of trial accounts whose 14 days are over.
 * The caller runs it only where billing is set up, since otherwise nobody could
 * choose a plan. Returns how many accounts.
 */
export async function endTrials(env: Bindings, now = new Date()): Promise<number> {
  const { results } = await env.DB.prepare(
    `SELECT id FROM accounts WHERE plan = 'trial' AND themes_off_at IS NULL
       AND COALESCE(trial_ends_at, strftime('%Y-%m-%dT%H:%M:%fZ', created_at, '+14 days')) <= ?`,
  )
    .bind(now.toISOString())
    .all<{ id: string }>();
  let ended = 0;
  for (const { id } of results) if (await setThemesShowing(env, id, false, now)) ended++;
  return ended;
}
