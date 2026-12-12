"use server";

import { env, waitUntil } from "cloudflare:workers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "../../lib/next/action-result";
import { samplePreviewUrl, sitePreviewUrl } from "../../lib/next/preview-urls";
import {
  assertSameOrigin,
  clearClientSessionCookie,
  clientIp,
  clientSessionToken,
  requireClient,
  setClientSessionCookie,
} from "../../lib/next/session";
import {
  AppError,
  clientCampaignPreview,
  consumeClientToken,
  decideAsMember,
  deleteClientSession,
  describeCampaign,
  getMailer,
  notifyAnswer,
  requestClientLink,
} from "../../lib/server";
import type { PreviewLinks } from "../(app)/actions";

/**
 * Actions on the client pages (Dec 7): sign-in for invited client members,
 * previews and approvals. Same origin check as the dashboard; everything else
 * is scoped by the signed-in member's email in lib/server/client-view.ts.
 */

async function guard<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    await assertSameOrigin();
    return await fn();
  } catch (err) {
    if (err instanceof AppError) return { ok: false, message: err.message, details: err.details };
    throw err;
  }
}

const text = (form: FormData, key: string) => {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
};

export async function clientSignInAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const result = await guard<undefined>(async () => {
    await requestClientLink(env, getMailer(env), { email: form.get("email"), ip: await clientIp(), appOrigin: env.APP_ORIGIN });
    return { ok: true };
  });
  if (result.ok) redirect("/client/check-email");
  return result;
}

/** Runs only when the person presses the button, so email link scanners cannot use the link up. */
export async function clientVerifyAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const result = await guard<undefined>(async () => {
    const session = await consumeClientToken(env, form.get("token"));
    await setClientSessionCookie(session.token, session.expiresAt);
    return { ok: true };
  });
  if (result.ok) redirect("/client");
  return result;
}

export async function clientSignOutAction(): Promise<void> {
  await assertSameOrigin();
  await deleteClientSession(env, await clientSessionToken());
  await clearClientSessionCookie();
  redirect("/client/signin");
}

export async function clientPreviewAction(_prev: ActionResult<PreviewLinks>, form: FormData): Promise<ActionResult<PreviewLinks>> {
  return guard(async () => {
    const s = await requireClient();
    const id = text(form, "campaignId");
    const p = await clientCampaignPreview(env, s.email, id);
    const { domain } = await describeCampaign(env, id);
    return { ok: true, data: { siteUrl: sitePreviewUrl(domain, p.token), sampleUrl: samplePreviewUrl(p.siteId, p.token), expiresAt: p.expiresAt } };
  });
}

export async function clientDecideAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return guard(async () => {
    const s = await requireClient();
    const id = text(form, "campaignId");
    const status = await decideAsMember(
      env,
      s.email,
      id,
      { decision: form.get("decision"), version: form.get("version"), note: form.get("note") },
      new Date(),
      // The emails go after the answer is saved, without making the person wait.
      async (campaignId, answer) => waitUntil(notifyAnswer(env, getMailer(env), env.APP_ORIGIN, campaignId, answer)),
    );
    revalidatePath(`/client/campaigns/${id}`);
    return { ok: true, message: status.state === "approved" ? "Approved. The agency can see it now." : "Sent. The agency can see what you asked for." };
  });
}
