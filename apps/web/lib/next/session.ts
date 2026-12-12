import { env } from "cloudflare:workers";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppError, getClientSession, getSession, type ClientSession, type Session } from "../server";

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

// Client pages (Dec 7) use their own cookie, so one browser can be signed in to both.
const clientCookieName = () => (secure() ? "__Host-client-session" : "client_session");

export async function clientSessionToken(): Promise<string | undefined> {
  return (await cookies()).get(clientCookieName())?.value;
}

/** The signed-in client member, or a redirect to the client sign-in page. */
/** The signed-in client person, or null (Dec 12: for page titles). */
export async function currentClient(): Promise<ClientSession | null> {
  return getClientSession(env, await clientSessionToken());
}

export async function requireClient(): Promise<ClientSession> {
  const session = await getClientSession(env, await clientSessionToken());
  if (!session) redirect("/client/signin");
  return session;
}

export async function setClientSessionCookie(token: string, expiresAt: Date): Promise<void> {
  (await cookies()).set(clientCookieName(), token, { httpOnly: true, secure: secure(), sameSite: "lax", path: "/", expires: expiresAt });
}

export async function clearClientSessionCookie(): Promise<void> {
  (await cookies()).delete(clientCookieName());
}

export async function clientIp(): Promise<string> {
  return (await headers()).get("cf-connecting-ip") ?? "local";
}
