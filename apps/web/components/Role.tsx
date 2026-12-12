import type { ReactNode } from "react";
import { can, type Permission, type Role } from "../lib/server/roles";

const WHO: Record<Permission, string> = {
  edit: "the team",
  publish: "owners and publishers",
  team: "owners",
  billing: "owners",
};

/**
 * Shows its children to people whose role allows `need`, and a short note to
 * everyone else (Dec 11). The server refuses the action either way; this only
 * saves people from filling in a form they cannot send.
 */
export function OnlyFor({ role, need, what, children }: { role: Role; need: Permission; what: string; children: ReactNode }) {
  if (can(role, need)) return <>{children}</>;
  return (
    <p className="a-role-note">
      Only {WHO[need]} can {what}.
    </p>
  );
}
