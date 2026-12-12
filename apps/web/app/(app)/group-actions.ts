"use server";

import { env } from "cloudflare:workers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "../../lib/next/action-result";
import { can, createGroup, getGroup, publishGroup, setGroupDates, switchOffGroup, type GroupOutcome, type Session } from "../../lib/server";
import { dateOrNull, log, run, text } from "./action-kit";

/**
 * Campaign groups (Dec 11): one theme on several sites at once. Making a group
 * makes drafts, so it needs edit; publishing and switching off need publish,
 * like doing it one campaign at a time. Each site's change is logged on its
 * own campaign, so its History shows it.
 */

const sites = (n: number) => `${n} ${n === 1 ? "site" : "sites"}`;

/** One message for a group change: how many worked, and why the others did not. */
function report(outcomes: GroupOutcome[], done: string, none: string): ActionResult {
  const failed = outcomes.filter((o) => !o.ok);
  if (outcomes.length === 0) return { ok: true, message: none };
  if (!failed.length) return { ok: true, message: `${done} on ${sites(outcomes.length)}.` };
  const worked = outcomes.length - failed.length;
  return {
    ok: false,
    message: worked ? `${done} on ${worked} of ${sites(outcomes.length)}. The others need a look:` : `Nothing changed. Each site needs a look:`,
    details: failed.map((o) => `${o.domain}: ${o.message}`),
  };
}

async function logEach(s: Session, outcomes: GroupOutcome[], action: "campaign.published" | "campaign.switched_off" | "campaign.saved", detail: string | null) {
  for (const o of outcomes) if (o.ok) await log(s, { action, campaignId: o.campaignId, detail });
}

export async function createGroupAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  let groupId = "";
  const result = await run<undefined>("edit", async (s) => {
    const g = await createGroup(env, s.accountId, s.email, {
      name: text(form, "name"),
      themeId: text(form, "themeId"),
      siteIds: form.getAll("siteId"),
      startsAt: dateOrNull(form, "startsAt"),
      endsAt: dateOrNull(form, "endsAt"),
      repeat: text(form, "repeat") || null,
      holiday: text(form, "holiday") || null,
    });
    groupId = g.id;
    await log(s, { action: "group.created", target: g.themeName, detail: sites(g.campaignIds.length) });
    return { ok: true };
  });
  if (result.ok) redirect(`/groups/${groupId}`);
  return result;
}

export async function publishGroupAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run("publish", async (s) => {
    const id = text(form, "groupId");
    const { name } = await getGroup(env, s.accountId, id);
    const outcomes = await publishGroup(env, s.accountId, id);
    await logEach(s, outcomes, "campaign.published", name);
    revalidatePath(`/groups/${id}`);
    return report(outcomes, "Published", "Every campaign in the group is already published.");
  });
}

export async function switchOffGroupAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run("publish", async (s) => {
    const id = text(form, "groupId");
    const { name } = await getGroup(env, s.accountId, id);
    const outcomes = await switchOffGroup(env, s.accountId, id);
    await logEach(s, outcomes, "campaign.switched_off", name);
    revalidatePath(`/groups/${id}`);
    return report(outcomes, "Switched off", "Nothing in the group is published.");
  });
}

export async function saveGroupDatesAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run("edit", async (s) => {
    const id = text(form, "groupId");
    const dates = {
      startsAt: dateOrNull(form, "startsAt"),
      endsAt: dateOrNull(form, "endsAt"),
      repeat: text(form, "repeat") || null,
      holiday: text(form, "holiday") || null,
    };
    // Editors change the drafts; published campaigns need publish, as on the campaign page.
    const outcomes = await setGroupDates(env, s.accountId, id, dates, new Date(), can(s.role, "publish"));
    await logEach(s, outcomes, "campaign.saved", null);
    revalidatePath(`/groups/${id}`);
    return report(outcomes, "New dates saved", "The group has no campaigns.");
  });
}
