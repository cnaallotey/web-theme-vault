import handler from "vinext/server/fetch-handler";
import { endTrialsIfBilling, getMailer, nudgeTime, sendDueAlerts, sendNudges, type AppVars, type Bindings, type MailVars } from "../lib/server";
import { refreshHolidayRuns } from "../lib/server/site-config";

/**
 * The App Worker's entry (Dec 11): every request goes to vinext as before,
 * and the cron trigger in wrangler.jsonc runs the timed jobs every 15 minutes:
 * - the email alerts about campaigns that start or end within a day;
 * - rewriting the config of sites whose holiday campaign has a new run (Dec 12);
 * - once a day, the holiday nudges (Dec 12);
 * - stopping the themes of accounts whose 14-day trial is over (Dec 13).
 */
export default {
  ...handler,
  async scheduled(controller: ScheduledController, env: Bindings & AppVars & MailVars, ctx: ExecutionContext) {
    const now = new Date(controller.scheduledTime);
    const mailer = getMailer(env);
    const job = async (name: string, run: () => Promise<unknown>) => {
      try {
        console.log(`${name}: ${JSON.stringify(await run())}`);
      } catch (err) {
        console.error(`${name} failed`, err instanceof Error ? err.message : err);
      }
    };
    ctx.waitUntil(
      (async () => {
        await job("Trials ended", () => endTrialsIfBilling(env, now));
        await job("Holiday runs", () => refreshHolidayRuns(env, now));
        await job("Alerts job", () => sendDueAlerts(env, mailer, env.APP_ORIGIN, now));
        if (nudgeTime(now)) await job("Holiday nudges", () => sendNudges(env, mailer, env.APP_ORIGIN, now));
      })(),
    );
  },
};
