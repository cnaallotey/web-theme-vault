import { env } from "cloudflare:workers";
import type { ActionResult } from "../../lib/next/action-result";
import { assertSameOrigin, requireAccount } from "../../lib/next/session";
import { AppError, assertCan, logActivity, teamActor, type NewActivity, type Permission, type Session } from "../../lib/server";

/**
 * What every dashboard action file shares (Dec 11): the guard every action
 * goes through, the activity log and form readers. Server only.
 */

/**
 * Every dashboard action: same-origin check, signed-in account, the role's
 * permission (Dec 11), then the account-scoped data layer. Expected failures
 * come back as messages.
 */
export async function run<T>(need: Permission, fn: (s: Session) => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    await assertSameOrigin();
    const session = await requireAccount();
    assertCan(session.role, need);
    return await fn(session);
  } catch (err) {
    if (err instanceof AppError) return { ok: false, message: err.message, details: err.details };
    throw err; // redirects and unexpected errors
  }
}

/** Adds a line to the activity log, as the signed-in person. */
export const log = (s: Session, entry: NewActivity) => logActivity(env, s.accountId, teamActor(s), entry);

export const text = (form: FormData, key: string) => {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
};

export function json(form: FormData, key: string): unknown {
  try {
    return JSON.parse(text(form, key));
  } catch {
    throw new AppError("invalid", "The form data could not be read. Reload the page and try again.");
  }
}

export const dateOrNull = (form: FormData, key: string) => text(form, key) || null;
