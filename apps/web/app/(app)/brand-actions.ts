"use server";

import { env } from "cloudflare:workers";
import { revalidatePath } from "next/cache";
import type { ActionResult } from "../../lib/next/action-result";
import { saveBrandSettings } from "../../lib/server";
import { log, run, text } from "./action-kit";

/**
 * White label (Dec 12): how the agency appears to its clients. Needs publish,
 * like the rest of looking after clients, since clients see it at once.
 */
export async function saveBrandingAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return run("publish", async (s) => {
    const brand = await saveBrandSettings(env, s.accountId, {
      name: text(form, "name"),
      logo: text(form, "logo"),
      colour: text(form, "colour"),
      contact: text(form, "contact"),
      hidePlatform: form.get("hidePlatform") === "on",
    });
    await log(s, { action: "account.branding_saved", target: brand.name });
    revalidatePath("/clients");
    return { ok: true, message: `Saved. Clients now see ${brand.name}.` };
  });
}
