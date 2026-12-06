"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/sites", label: "Sites", also: "/campaigns" },
  { href: "/themes", label: "Themes" },
] as const;

/** Paper folder tabs rising out of the mat. The current section's tab joins the page below it. */
export function AppNav() {
  const path = usePathname() ?? "";
  return (
    <nav aria-label="Dashboard" className="a-tabs">
      {TABS.map((t) => {
        const here = path.startsWith(t.href) || ("also" in t && path.startsWith(t.also));
        return (
          <Link key={t.href} href={t.href} className="a-tab" aria-current={here ? "page" : undefined}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
