import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { WAITLIST_LIMITS, joinWaitlist } from "../lib/server/waitlist";
import { NOW } from "./helpers";

let ipCounter = 0;
let ip: string;
const uniqueEmail = () => `fan${Math.random().toString(36).slice(2)}@example.com`;
const row = (email: string) => env.DB.prepare("SELECT email, role, created_at FROM waitlist WHERE email = ?").bind(email).first();

beforeEach(() => {
  ip = `203.0.113.${++ipCounter}`;
});

describe("waitlist", () => {
  it("stores a normalised email and a known role", async () => {
    const email = uniqueEmail();
    await joinWaitlist(env, { email: `  ${email.toUpperCase()} `, role: "agency", ip }, NOW);
    expect(await row(email)).toEqual({ email, role: "agency", created_at: NOW.toISOString() });
  });

  it("ignores unknown roles instead of storing them", async () => {
    const email = uniqueEmail();
    await joinWaitlist(env, { email, role: "<script>", ip }, NOW);
    expect(await row(email)).toMatchObject({ role: null });
  });

  it("answers the same way for an email that is already on the list, and keeps the first entry", async () => {
    const email = uniqueEmail();
    await joinWaitlist(env, { email, role: "store", ip }, NOW);
    await expect(joinWaitlist(env, { email, role: "agency", ip }, new Date(NOW.getTime() + 1000))).resolves.toBeUndefined();
    expect(await row(email)).toEqual({ email, role: "store", created_at: NOW.toISOString() });
  });

  it("rejects invalid emails with directions", async () => {
    for (const email of ["", "not-an-email", "a@b", null, "x".repeat(260) + "@example.com"]) {
      await expect(joinWaitlist(env, { email, ip }, NOW)).rejects.toThrow("Enter a valid email address");
    }
  });

  it("stores nothing when the hidden trap field is filled in", async () => {
    const email = uniqueEmail();
    await joinWaitlist(env, { email, trap: "https://spam.example", ip }, NOW);
    expect(await row(email)).toBeNull();
  });

  it(`limits one address to ${WAITLIST_LIMITS.perIp} tries an hour`, async () => {
    for (let i = 0; i < WAITLIST_LIMITS.perIp; i++) await joinWaitlist(env, { email: uniqueEmail(), ip }, NOW);
    await expect(joinWaitlist(env, { email: uniqueEmail(), ip }, NOW)).rejects.toThrow("Too many tries");
    // A new hour opens a new window.
    await expect(joinWaitlist(env, { email: uniqueEmail(), ip }, new Date(NOW.getTime() + 61 * 60 * 1000))).resolves.toBeUndefined();
  });

  it(`limits one email to ${WAITLIST_LIMITS.perEmail} tries an hour from any address`, async () => {
    const email = uniqueEmail();
    for (let i = 0; i < WAITLIST_LIMITS.perEmail; i++) await joinWaitlist(env, { email, ip: `${ip}-${i}` }, NOW);
    await expect(joinWaitlist(env, { email, ip: `${ip}-x` }, NOW)).rejects.toThrow("Too many tries");
  });
});
