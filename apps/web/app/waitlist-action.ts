"use server";

import { env } from "cloudflare:workers";
import type { ActionResult } from "../lib/next/action-result";
import { assertSameOrigin, clientIp } from "../lib/next/session";
import { AppError, joinWaitlist } from "../lib/server";

/** The landing page waitlist form. Same-origin only, rate limited, same reply for new and known emails. */
export async function joinWaitlistAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    await assertSameOrigin();
    await joinWaitlist(env, { email: form.get("email"), role: form.get("role"), trap: form.get("website"), ip: await clientIp() });
    return { ok: true, message: "You're on the list. We'll email you when themejs opens." };
  } catch (err) {
    if (err instanceof AppError) return { ok: false, message: err.message };
    throw err;
  }
}
