import { normalizeEmail, withinRateLimit } from "./auth";
import { AppError } from "./errors";
import type { Bindings } from "./types";

/**
 * The landing page waitlist. Stores only an email and an optional role.
 * The reply is the same whether or not the email was already on the list,
 * so the form cannot be used to check who signed up.
 */

export const WAITLIST_ROLES = ["store", "agency", "other"] as const;
export type WaitlistRole = (typeof WAITLIST_ROLES)[number];
export const WAITLIST_LIMITS = { perEmail: 3, perIp: 10 } as const;

export interface WaitlistRequest {
  email: unknown;
  role?: unknown;
  /** A hidden field people never fill in. Bots that do get a normal reply and nothing is stored. */
  trap?: unknown;
  ip: string;
}

export async function joinWaitlist(env: Bindings, req: WaitlistRequest, now = new Date()): Promise<void> {
  const email = normalizeEmail(req.email);
  if (!email) throw new AppError("invalid", "Enter a valid email address, like you@yourstore.com.");
  const role = WAITLIST_ROLES.find((r) => r === req.role) ?? null;
  if (typeof req.trap === "string" && req.trap.length > 0) return;

  const okIp = await withinRateLimit(env.DB, `waitlist:ip:${req.ip}`, WAITLIST_LIMITS.perIp, now);
  const okEmail = await withinRateLimit(env.DB, `waitlist:email:${email}`, WAITLIST_LIMITS.perEmail, now);
  if (!okIp || !okEmail) throw new AppError("rate_limited", "Too many tries from here. Try again in an hour.");

  await env.DB.prepare("INSERT INTO waitlist (email, role, created_at) VALUES (?, ?, ?) ON CONFLICT (email) DO NOTHING")
    .bind(email, role, now.toISOString())
    .run();
}
