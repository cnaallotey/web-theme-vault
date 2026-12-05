"use server";

import { env } from "cloudflare:workers";
import { redirect } from "next/navigation";
import type { ActionResult } from "../../lib/next/action-result";
import { assertSameOrigin, clearSessionCookie, clientIp, sessionToken, setSessionCookie } from "../../lib/next/session";
import { AppError, consumeLoginToken, deleteSession, getMailer, requestSignInLink } from "../../lib/server";

async function sendLink(purpose: "signin" | "signup", form: FormData): Promise<ActionResult> {
  try {
    await assertSameOrigin();
    await requestSignInLink(env, getMailer(env), {
      purpose,
      email: form.get("email"),
      accountName: form.get("accountName"),
      ip: await clientIp(),
      appOrigin: env.APP_ORIGIN,
    });
  } catch (err) {
    if (err instanceof AppError) return { ok: false, message: err.message };
    throw err;
  }
  redirect("/check-email");
}

export async function signUpAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return sendLink("signup", form);
}

export async function signInAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return sendLink("signin", form);
}

/** Runs only when the owner presses the button, so email link scanners cannot use the link up. */
export async function verifyAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    await assertSameOrigin();
    const session = await consumeLoginToken(env, form.get("token"));
    await setSessionCookie(session.token, session.expiresAt);
  } catch (err) {
    if (err instanceof AppError) return { ok: false, message: err.message };
    throw err;
  }
  redirect("/sites");
}

export async function signOutAction(): Promise<void> {
  await assertSameOrigin();
  await deleteSession(env, await sessionToken());
  await clearSessionCookie();
  redirect("/");
}
