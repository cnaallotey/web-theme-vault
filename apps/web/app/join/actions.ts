"use server";

import { env } from "cloudflare:workers";
import { redirect } from "next/navigation";
import type { ActionResult } from "../../lib/next/action-result";
import { assertSameOrigin, setSessionCookie } from "../../lib/next/session";
import { AppError, joinTeam } from "../../lib/server";

/**
 * Joining a team from an invitation (Dec 11). The token in the form is the
 * only key: joinTeam checks it, uses it once, and signs the person in.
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

/** Runs only when the person presses the button, so email link scanners cannot use the invitation up. */
export async function joinTeamAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const result = await guard<undefined>(async () => {
    const session = await joinTeam(env, form.get("token"));
    await setSessionCookie(session.token, session.expiresAt);
    return { ok: true };
  });
  if (result.ok) redirect("/sites");
  return result;
}
