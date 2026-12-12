"use server";

import { env } from "cloudflare:workers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "../../lib/next/action-result";
import { setSiteHolidays, startHolidayCampaign, startHolidayGroup } from "../../lib/server";
import { log, run, text } from "./action-kit";

/**
 * The holiday planner (Dec 12). Starting campaigns makes drafts, and the
 * holidays a site plans for change nothing visitors see, so all of it needs
 * edit, like starting a campaign by hand.
 */

export async function startHolidayCampaignAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  let campaignId = "";
  const result = await run<undefined>("edit", async (s) => {
    campaignId = (await startHolidayCampaign(env, s.accountId, text(form, "siteId"), text(form, "holiday"), text(form, "day"))).id;
    await log(s, { action: "campaign.created", campaignId });
    return { ok: true };
  });
  if (result.ok) redirect(`/campaigns/${campaignId}`);
  return result;
}

export async function startHolidayGroupAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  let groupId = "";
  const result = await run<undefined>("edit", async (s) => {
    const g = await startHolidayGroup(env, s.accountId, s.email, text(form, "holiday"), text(form, "day"), form.getAll("siteId"));
    groupId = g.id;
    await log(s, { action: "group.created", target: g.themeName, detail: `${g.campaignIds.length} sites` });
    return { ok: true };
  });
  if (result.ok) redirect(`/groups/${groupId}`);
  return result;
}

export async function saveSiteHolidaysAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run("edit", async (s) => {
    const siteId = text(form, "siteId");
    const site = await setSiteHolidays(env, s.accountId, siteId, form.getAll("holiday"));
    await log(s, { action: "site.holidays_saved", siteId, detail: `${site.holidays?.length ?? 0} holidays` });
    revalidatePath(`/sites/${siteId}`);
    revalidatePath("/planner");
    return { ok: true, message: site.holidays?.length ? "Saved. The planner shows these holidays for this site." : "Saved. This site plans for no holidays." };
  });
}
