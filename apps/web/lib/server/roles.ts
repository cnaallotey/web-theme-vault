import { AppError } from "./errors";

/**
 * Team roles (Dec 11). Every dashboard action names the permission it needs,
 * and run() in app/(app)/actions.ts refuses it for roles without it.
 * - edit: themes, draft campaigns, previews, files, approval links
 * - publish: anything visitors see (publishing, switching off, editing a
 *   published campaign, sites and excluded paths) and the agency's clients
 * - team: inviting people, changing roles, removing people
 * - billing: choosing and paying for a plan (Dec 12)
 */

export type Role = "owner" | "publisher" | "editor";
export type Permission = "edit" | "publish" | "team" | "billing";

export const ROLES: readonly Role[] = ["owner", "publisher", "editor"];

const GRANTS: Record<Role, readonly Permission[]> = {
  owner: ["edit", "publish", "team", "billing"],
  publisher: ["edit", "publish"],
  editor: ["edit"],
};

export const ROLE_LABELS: Record<Role, string> = { owner: "Owner", publisher: "Publisher", editor: "Editor" };

export const ROLE_HELP: Record<Role, string> = {
  owner: "Everything, including who is on the team and billing.",
  publisher: "Everything except the team: publishes, switches off, and looks after sites and clients.",
  editor: "Edits themes and draft campaigns, previews them and sends approval links. Cannot change what visitors see.",
};

export const isRole = (v: unknown): v is Role => typeof v === "string" && (ROLES as readonly string[]).includes(v);

export const can = (role: Role, permission: Permission) => GRANTS[role].includes(permission);

const REFUSALS: Record<Permission, string> = {
  edit: "Your role cannot do this.",
  publish: "Only owners and publishers can do this. Ask one of them, or ask an owner to change your role.",
  team: "Only owners can change the team.",
  billing: "Only owners can change the plan.",
};

export function assertCan(role: Role, permission: Permission): void {
  if (!can(role, permission)) throw new AppError("forbidden", REFUSALS[permission]);
}
