import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  LINK_TTL_MS,
  RATE_LIMITS,
  SESSION_TTL_MS,
  consumeLoginToken,
  deleteSession,
  getSession,
  requestSignInLink,
} from "../lib/server/auth";
import type { Mailer } from "../lib/server/mailer";
import { NOW } from "./helpers";

const APP = "http://localhost:5173";
let sent: { to: string; url: string; purpose: string }[];
const mailer: Mailer = {
  sendSignInLink: async (to, url, purpose) => void sent.push({ to, url, purpose }),
  sendClientLink: async (to, url) => void sent.push({ to, url, purpose: "client" }),
  sendTeamInvite: async (to, url) => void sent.push({ to, url, purpose: "team" }),
  sendAlert: async () => {
    throw new Error("alert sent instead");
  },
};
let ipCounter = 0;
let ip: string;

const tokenFrom = (url: string) => new URL(url).searchParams.get("token")!;
const signUp = (email: string, accountName = "Acme Agency", now = NOW) =>
  requestSignInLink(env, mailer, { purpose: "signup", email, accountName, ip, appOrigin: APP }, now);
const signIn = (email: string, now = NOW) => requestSignInLink(env, mailer, { purpose: "signin", email, ip, appOrigin: APP }, now);
const uniqueEmail = () => `person${Math.random().toString(36).slice(2)}@example.com`;

beforeEach(() => {
  sent = [];
  ip = `198.51.100.${++ipCounter}`;
});

describe("sign-up and sign-in links", () => {
  it("creates the account and a session from a sign-up link", async () => {
    const email = uniqueEmail();
    await signUp(`  ${email.toUpperCase()} `);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: email, purpose: "signup" });
    expect(sent[0]!.url).toMatch(/^http:\/\/localhost:5173\/auth\/verify\?token=[A-Za-z0-9]{43}$/);

    const session = await consumeLoginToken(env, tokenFrom(sent[0]!.url), NOW);
    const who = await getSession(env, session.token, NOW);
    expect(who).toMatchObject({ email, accountName: "Acme Agency" });
    expect(who!.accountId).toMatch(/^acc_/);
  });

  it("stores only hashes of link and session tokens", async () => {
    const email = uniqueEmail();
    await signUp(email);
    const linkToken = tokenFrom(sent[0]!.url);
    const session = await consumeLoginToken(env, linkToken, NOW);
    const dump = JSON.stringify([
      (await env.DB.prepare("SELECT * FROM login_tokens").all()).results,
      (await env.DB.prepare("SELECT * FROM sessions").all()).results,
    ]);
    expect(dump).not.toContain(linkToken);
    expect(dump).not.toContain(session.token);
  });

  it("works only once", async () => {
    await signUp(uniqueEmail());
    const token = tokenFrom(sent[0]!.url);
    await consumeLoginToken(env, token, NOW);
    await expect(consumeLoginToken(env, token, NOW)).rejects.toMatchObject({ code: "invalid" });
  });

  it("expires after 15 minutes", async () => {
    await signUp(uniqueEmail());
    const token = tokenFrom(sent[0]!.url);
    await expect(consumeLoginToken(env, token, new Date(NOW.getTime() + LINK_TTL_MS))).rejects.toMatchObject({ code: "invalid" });
  });

  it("rejects made-up or malformed tokens", async () => {
    for (const bad of ["", "x", "a".repeat(43), "<script>", null, 42]) {
      await expect(consumeLoginToken(env, bad, NOW)).rejects.toMatchObject({ code: "invalid" });
    }
  });

  it("signs an existing user in to the same account", async () => {
    const email = uniqueEmail();
    await signUp(email);
    const first = await getSession(env, (await consumeLoginToken(env, tokenFrom(sent[0]!.url), NOW)).token, NOW);
    await signIn(email);
    expect(sent[1]?.purpose).toBe("signin");
    const second = await getSession(env, (await consumeLoginToken(env, tokenFrom(sent[1]!.url), NOW)).token, NOW);
    expect(second?.accountId).toBe(first?.accountId);
  });

  it("never reveals whether an email has an account", async () => {
    await expect(signIn(uniqueEmail())).resolves.toBeUndefined();
    expect(sent).toHaveLength(0); // unknown email: nothing sent, same reply

    const email = uniqueEmail();
    await signUp(email, "First");
    await consumeLoginToken(env, tokenFrom(sent[0]!.url), NOW);
    await expect(signUp(email, "Second")).resolves.toBeUndefined();
    expect(sent[1]?.purpose).toBe("signin"); // existing email: a sign-in link, no second account
    const accounts = await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE email = ?").bind(email).first<{ n: number }>();
    expect(accounts?.n).toBe(1);
  });

  it("validates the email and account name", async () => {
    await expect(signUp("not-an-email")).rejects.toMatchObject({ code: "invalid" });
    await expect(signUp(uniqueEmail(), "   ")).rejects.toMatchObject({ code: "invalid" });
    await expect(signUp(uniqueEmail(), "x".repeat(81))).rejects.toMatchObject({ code: "invalid" });
  });

  it("rate limits link requests per email and per IP", async () => {
    const email = uniqueEmail();
    for (let i = 0; i < RATE_LIMITS.perEmail; i++) await signUp(email);
    await expect(signUp(email)).rejects.toMatchObject({ code: "rate_limited" });
    // A new window an hour later.
    await expect(signUp(email, "Acme", new Date(NOW.getTime() + RATE_LIMITS.windowMs + 1))).resolves.toBeUndefined();

    ip = "203.0.113.250"; // a fresh IP for the per-IP limit
    for (let i = 0; i < RATE_LIMITS.perIp; i++) await signIn(uniqueEmail());
    await expect(signIn(uniqueEmail())).rejects.toMatchObject({ code: "rate_limited" });
  });
});

describe("sessions", () => {
  async function newSession() {
    await signUp(uniqueEmail());
    return consumeLoginToken(env, tokenFrom(sent.at(-1)!.url), NOW);
  }

  it("expire after 30 days without use", async () => {
    const s = await newSession();
    expect(await getSession(env, s.token, new Date(NOW.getTime() + SESSION_TTL_MS - 1))).not.toBeNull();
    const t = await newSession();
    expect(await getSession(env, t.token, new Date(NOW.getTime() + SESSION_TTL_MS))).toBeNull();
  });

  it("are extended while in use", async () => {
    const s = await newSession();
    const day20 = new Date(NOW.getTime() + 20 * 86400000);
    expect(await getSession(env, s.token, day20)).not.toBeNull();
    const day45 = new Date(NOW.getTime() + 45 * 86400000);
    expect(await getSession(env, s.token, day45)).not.toBeNull();
  });

  it("end on sign-out", async () => {
    const s = await newSession();
    await deleteSession(env, s.token);
    expect(await getSession(env, s.token, NOW)).toBeNull();
  });

  it("ignore malformed cookie values", async () => {
    for (const bad of [undefined, "", "x".repeat(43), "' OR 1=1 --"]) expect(await getSession(env, bad, NOW)).toBeNull();
  });
});

describe("email sending", () => {
  const LOCAL = "http://localhost:5173";

  it("fails clearly when no provider is configured", async () => {
    const { getMailer } = await import("../lib/server/mailer");
    await expect(getMailer({}).sendSignInLink("a@example.com", "http://x", "signin")).rejects.toMatchObject({ code: "unavailable" });
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await getMailer({ MAIL_MODE: "console", APP_ORIGIN: LOCAL }).sendSignInLink("a@example.com", "http://x/link", "signin");
    expect(log.mock.calls[0]![0]).toContain("http://x/link");
  });

  it("never prints links to logs outside localhost", async () => {
    const { getMailer } = await import("../lib/server/mailer");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    log.mockClear(); // The spy may carry calls from the previous test.
    for (const origin of ["https://themejs.clientra.tech", undefined, "http://localhost.evil.example"]) {
      await expect(getMailer({ MAIL_MODE: "console", APP_ORIGIN: origin }).sendSignInLink("a@example.com", "http://x/l", "signin")).rejects.toMatchObject({
        code: "unavailable",
      });
    }
    expect(log).not.toHaveBeenCalled();
  });

  it("needs both a Resend key and a sender", async () => {
    const { getMailer } = await import("../lib/server/mailer");
    for (const vars of [{ MAIL_MODE: "resend" }, { MAIL_MODE: "resend", RESEND_API_KEY: "re_test" }, { MAIL_MODE: "resend", MAIL_FROM: "a <a@b.c>" }]) {
      await expect(getMailer(vars).sendSignInLink("a@example.com", "https://x/l", "signin")).rejects.toMatchObject({ code: "unavailable" });
    }
  });

  it("sends through Resend with the link as text and escaped HTML", async () => {
    const { getMailer } = await import("../lib/server/mailer");
    const f = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ id: "1" }), { status: 200 }));
    const url = 'https://themejs.clientra.tech/auth/verify?token=abc&x="<b>';
    await getMailer({ MAIL_MODE: "resend", RESEND_API_KEY: "re_test", MAIL_FROM: "themejs <signin@themejs.clientra.tech>" }, f).sendSignInLink(
      "owner@example.com",
      url,
      "signup",
    );
    const [endpoint, init] = f.mock.calls[0]!;
    expect(endpoint).toBe("https://api.resend.com/emails");
    expect((init!.headers as Record<string, string>).Authorization).toBe("Bearer re_test");
    const body = JSON.parse(String(init!.body));
    expect(body).toMatchObject({ from: "themejs <signin@themejs.clientra.tech>", to: ["owner@example.com"], subject: "Finish creating your themejs account" });
    expect(body.text).toContain(url);
    expect(body.html).not.toContain("<b>");
    expect(body.html).toContain("&amp;x=&quot;&lt;b&gt;");
  });

  it("reports Resend failures without logging the address", async () => {
    const { getMailer } = await import("../lib/server/mailer");
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const vars = { MAIL_MODE: "resend", RESEND_API_KEY: "re_test", MAIL_FROM: "t <s@t.c>" };
    const rejected = vi.fn<typeof fetch>(async () => new Response('{"message":"bad to: owner@example.com"}', { status: 422 }));
    await expect(getMailer(vars, rejected).sendSignInLink("owner@example.com", "https://x/l", "signin")).rejects.toMatchObject({ code: "unavailable" });
    expect(String(err.mock.calls[0]![0])).not.toContain("owner@example.com");
    const offline = vi.fn<typeof fetch>(async () => Promise.reject(new Error("network")));
    await expect(getMailer(vars, offline).sendSignInLink("owner@example.com", "https://x/l", "signin")).rejects.toMatchObject({ code: "unavailable" });
  });
});
