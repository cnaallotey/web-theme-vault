"use server";

import { env, waitUntil } from "cloudflare:workers";
import { revalidatePath } from "next/cache";
import type { ActionResult } from "../../lib/next/action-result";
import { samplePreviewUrl, sitePreviewUrl } from "../../lib/next/preview-urls";
import { assertSameOrigin } from "../../lib/next/session";
import { AppError, decideByLink, getMailer, notifyAnswer, previewFromLink, viewApprovalLink } from "../../lib/server";
import type { PreviewLinks } from "../(app)/actions";

/** The approval page's actions (Dec 7). The link's token is the only key: no sign-in. */

async function guard<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    await assertSameOrigin();
    return await fn();
  } catch (err) {
    if (err instanceof AppError) return { ok: false, message: err.message, details: err.details };
    throw err;
  }
}

export async function approvalPreviewAction(_prev: ActionResult<PreviewLinks>, form: FormData): Promise<ActionResult<PreviewLinks>> {
  return guard(async () => {
    const token = form.get("token");
    const p = await previewFromLink(env, token);
    const { domain } = await viewApprovalLink(env, token);
    return { ok: true, data: { siteUrl: sitePreviewUrl(domain, p.token), sampleUrl: samplePreviewUrl(p.siteId, p.token), expiresAt: p.expiresAt } };
  });
}

export async function approvalDecideAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return guard(async () => {
    const token = form.get("token");
    const status = await decideByLink(
      env,
      token,
      { decision: form.get("decision"), version: form.get("version"), note: form.get("note"), name: form.get("name") },
      new Date(),
      // The emails go after the answer is saved, without making the person wait.
      async (campaignId, answer) => waitUntil(notifyAnswer(env, getMailer(env), env.APP_ORIGIN, campaignId, answer)),
    );
    if (typeof token === "string") revalidatePath(`/approve/${token}`);
    return { ok: true, message: status.state === "approved" ? "Thank you. The agency can see your approval now." : "Thank you. The agency can see what you asked for." };
  });
}
