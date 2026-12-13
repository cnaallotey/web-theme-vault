/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";

/**
 * Static guard: the account check is easy to forget on a new page or action,
 * so every dashboard page and every exported dashboard action is checked here.
 * The data layer also scopes every query by account (see access-control.test.ts);
 * this makes sure nothing reaches it without a signed-in account.
 */
const pages = import.meta.glob("../app/\\(app\\)/**/page.tsx", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const layouts = import.meta.glob("../app/\\(app\\)/layout.tsx", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const actionFiles = import.meta.glob("../app/\\(app\\)/*actions.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const kits = import.meta.glob("../app/\\(app\\)/action-kit.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
// Every dashboard action file (actions.ts; group-actions.ts from Dec 11; planner-actions.ts and suggest-actions.ts from Dec 12), as one source.
const allActions = Object.values(actionFiles).join("\n");
const kit = Object.values(kits)[0] ?? "";

describe("dashboard route guards", () => {
  it("finds the dashboard files", () => {
    expect(Object.keys(pages).length).toBeGreaterThanOrEqual(5);
    expect(Object.keys(layouts)).toHaveLength(1);
    expect(Object.keys(actionFiles).sort()).toEqual(["../app/(app)/actions.ts", "../app/(app)/billing-actions.ts", "../app/(app)/brand-actions.ts", "../app/(app)/group-actions.ts", "../app/(app)/planner-actions.ts", "../app/(app)/suggest-actions.ts"]);
    expect(kit).toBeTruthy();
  });

  it.each(Object.entries({ ...pages, ...layouts }))("%s calls requireAccount()", (_path, source) => {
    expect(source).toMatch(/await requireAccount\(\)/);
  });

  it("every exported action goes through run(), which checks origin and account", () => {
    for (const [path, file] of Object.entries(actionFiles)) {
      expect(file.startsWith('"use server"'), path).toBe(true);
      expect(file, path).toMatch(/import \{[^}]*\brun\b[^}]*\} from "\.\/action-kit"/);
    }
    expect(kit).toMatch(/await assertSameOrigin\(\);\s*const session = await requireAccount\(\);\s*assertCan\(session\.role, need\);\s*return await fn\(session\)/);
    const source = allActions;
    const bodies = source.split(/\nexport async function /).slice(1);
    expect(bodies.length).toBeGreaterThanOrEqual(10);
    for (const body of bodies) {
      const name = body.slice(0, body.indexOf("("));
      expect(body, name).toMatch(/(await |return )run(<[^>]+>)?\("(edit|publish|team|billing)", async \(s\)/);
    }
  });

  /** Roles (Dec 11): what changes the live site or the client list needs "publish", the team needs "team". */
  it("asks for the right permission, and logs every change", () => {
    const source = allActions;
    const need = (name: string) => {
      const body = source.split(/\nexport async function /).find((b) => b.startsWith(`${name}(`))!;
      expect(body, name).toBeTruthy();
      return /run(?:<[^>]+>)?\("(\w+)"/.exec(body)![1];
    };
    for (const name of ["publishAction", "switchOffAction", "createSiteAction", "saveExcludePathsAction", "createClientAction", "deleteClientAction", "setSiteClientAction", "inviteMemberAction"]) {
      expect(need(name), name).toBe("publish");
    }
    for (const name of ["inviteTeammateAction", "cancelTeamInviteAction", "setTeammateRoleAction", "removeTeammateAction"]) expect(need(name), name).toBe("team");
    // Groups (Dec 11): drafts and dates need edit, going live or off needs publish.
    for (const name of ["publishGroupAction", "switchOffGroupAction"]) expect(need(name), name).toBe("publish");
    for (const name of ["createGroupAction", "saveGroupDatesAction", "saveAlertPrefsAction"]) expect(need(name), name).toBe("edit");
    // Planner (Dec 12): drafts and a site's holiday list change nothing visitors see.
    for (const name of ["startHolidayCampaignAction", "startHolidayGroupAction", "saveSiteHolidaysAction"]) expect(need(name), name).toBe("edit");
    // White label (Dec 12): clients see it at once, so it needs publish.
    expect(need("saveBrandingAction")).toBe("publish");
    // Suggestions (Dec 12): a scan and a suggestion change nothing until the theme is saved.
    for (const name of ["startScanAction", "suggestThemeAction"]) expect(need(name), name).toBe("edit");
    // Billing (Dec 12): owners only.
    for (const name of ["startCheckoutAction", "openPortalAction", "cancelLocalPlanAction"]) expect(need(name), name).toBe("billing");
    expect(source).toMatch(/setGroupDates\(env, s\.accountId, id, dates, new Date\(\), can\(s\.role, "publish"\)\)/);
    // Alert choices are the person's own: by user ID, never by a form field.
    expect(source).toMatch(/setAlertPrefs\(env, s\.userId, prefs\)/);
    expect(source).toMatch(/updateCampaign\(env, s\.accountId, id, patch, new Date\(\), can\(s\.role, "publish"\)\)/);

    // Opening Stripe's billing page (Dec 12) changes nothing by itself.
    // A scan only opens the site, like a pick; the suggestion it leads to is logged (Dec 12).
    const unlogged = ["campaignPreviewAction", "themePreviewAction", "startPickAction", "startScanAction", "saveAlertPrefsAction", "openPortalAction"];
    for (const body of source.split(/\nexport async function /).slice(1)) {
      const name = body.slice(0, body.indexOf("("));
      if (!unlogged.includes(name)) expect(body, name).toMatch(/await (log|logEach)\(s, /);
    }
  });
});

/** The client pages and the approval page (added Dec 7). */
const clientPages = import.meta.glob("../app/client/\\(in\\)/**/{page,layout}.tsx", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const clientActions = import.meta.glob("../app/client/actions.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const approveActions = import.meta.glob("../app/approve/actions.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

// Route handlers in the dashboard (Dec 12: the report download) are not wrapped by the layout.
const dashboardRoutes = import.meta.glob("../app/\\(app\\)/**/route.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

describe("dashboard route handlers", () => {
  it("finds them", () => expect(Object.keys(dashboardRoutes)).toEqual(["../app/(app)/reports/export/route.ts"]));

  it.each(Object.entries(dashboardRoutes))("%s checks the session first and answers 404 for anything not the account's", (_path, source) => {
    expect(source).toMatch(/const session = await currentAccount\(\);\s*if \(!session\) return /);
    expect(source).toMatch(/session\.accountId/);
    expect(source).toMatch(/status: 404/);
    expect(source).toMatch(/"Cache-Control": "private, no-store"/);
  });
});

// The client's report download (Dec 13).
const clientRoutes = import.meta.glob("../app/client/**/route.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

describe("client route handlers", () => {
  it("finds them", () => expect(Object.keys(clientRoutes)).toEqual(["../app/client/(in)/campaigns/[campaignId]/report/route.ts"]));

  it.each(Object.entries(clientRoutes))("%s checks the client session first and answers 404 for anything not theirs", (_path, source) => {
    expect(source).toMatch(/const session = await currentClient\(\);\s*if \(!session\) return /);
    expect(source).toMatch(/getClientCampaign\(env, session\.email, /);
    expect(source).toMatch(/status: 404/);
    expect(source).toMatch(/"Cache-Control": "private, no-store"/);
  });
});

describe("client page guards", () => {
  it("finds the client files", () => {
    expect(Object.keys(clientPages).length).toBeGreaterThanOrEqual(3);
    expect(Object.keys(clientActions)).toHaveLength(1);
    expect(Object.keys(approveActions)).toHaveLength(1);
  });

  it.each(Object.entries(clientPages))("%s calls requireClient()", (_path, source) => {
    expect(source).toMatch(/await requireClient\(\)/);
    expect(source).not.toMatch(/requireAccount/);
  });

  const bodiesOf = (source: string) => source.split(/\nexport async function /).slice(1);

  it("every client action checks the origin, and every member action the client session", () => {
    const source = Object.values(clientActions)[0]!;
    expect(source.startsWith('"use server"')).toBe(true);
    expect(source).toMatch(/await assertSameOrigin\(\);\s*return await fn\(\)/);
    for (const body of bodiesOf(source)) {
      const name = body.slice(0, body.indexOf("("));
      if (name === "clientSignOutAction") expect(body).toMatch(/await assertSameOrigin\(\)/);
      else expect(body, name).toMatch(/guard(<[^>]+>)?\(async \(\)/);
      if (/Preview|Decide/.test(name)) expect(body, name).toMatch(/await requireClient\(\)/);
    }
  });

  it("every approval-page action checks the origin and goes through the link's token", () => {
    const source = Object.values(approveActions)[0]!;
    expect(source.startsWith('"use server"')).toBe(true);
    expect(source).toMatch(/await assertSameOrigin\(\);\s*return await fn\(\)/);
    for (const body of bodiesOf(source)) {
      expect(body).toMatch(/guard(<[^>]+>)?\(async \(\)/);
      expect(body).toMatch(/form\.get\("token"\)/);
    }
  });
});

/** Joining a team (added Dec 11): the token in the form is the only key. */
const joinActions = import.meta.glob("../app/join/actions.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

describe("join page guards", () => {
  it("checks the origin and goes through the invitation's token", () => {
    const source = Object.values(joinActions)[0]!;
    expect(source.startsWith('"use server"')).toBe(true);
    expect(source).toMatch(/await assertSameOrigin\(\);\s*return await fn\(\)/);
    const bodies = source.split(/\nexport async function /).slice(1);
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatch(/joinTeam\(env, form\.get\("token"\)\)/);
  });
});
