import { env } from "cloudflare:workers";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppError, getSession, type Session } from "../server";

/**
 * Glue between the Next.js request and the auth module.
 * Every dashboard page calls requireAccount(); every server action goes
 * through run() in app/(app)/actions.ts, which also checks the request's origin.
 */

const secure = () => env.APP_ORIGIN.startsWith("https://");
// __Host- cookies must be Secure, so plain-http local dev uses a plain name.
const cookieName = () => (secure() ? "__Host-session" : "session");

export async function sessionToken(): Promise<string | undefined> {
  return (await cookies()).get(cookieName())?.value;
}

export async function currentAccount(): Promise<Session | null> {
  return getSession(env, await sessionToken());
}

/** The signed-in account, or a redirect to sign in. */
export async function requireAccount(): Promise<Session> {
  const session = await currentAccount();
  if (!session) redirect("/signin");
  return session;
}

/** Rejects changes that did not come from one of our own pages (defence in depth over SameSite). */
export async function assertSameOrigin(): Promise<void> {
  const origin = (await headers()).get("origin");
  if (origin !== env.APP_ORIGIN) throw new AppError("invalid", "This form was sent from another site. Reload this page and try again.");
}

export async function setSessionCookie(token: string, expiresAt: Date): Promise<void> {
  (await cookies()).set(cookieName(), token, { httpOnly: true, secure: secure(), sameSite: "lax", path: "/", expires: expiresAt });
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).delete(cookieName());
}

export async function clientIp(): Promise<string> {
  return (await headers()).get("cf-connecting-ip") ?? "local";
}
