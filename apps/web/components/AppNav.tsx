"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const TABS = [
  { href: "/sites", label: "Sites", also: ["/campaigns", "/groups"] },
  { href: "/planner", label: "Planner" },
  { href: "/themes", label: "Themes" },
  { href: "/clients", label: "Clients" },
  { href: "/reports", label: "Reports" },
  { href: "/files", label: "Files" },
  { href: "/team", label: "Team" },
  { href: "/activity", label: "Activity" },
  { href: "/billing", label: "Billing" },
] as const;

/** Paper folder tabs rising out of the mat. The current section's tab joins the page below it. */
export function AppNav() {
  const path = usePathname() ?? "";
  const nav = useRef<HTMLElement>(null);
  // On a phone the row scrolls: keep the current tab in view.
  useEffect(() => {
    nav.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [path]);
  return (
    <nav aria-label="Dashboard" className="a-tabs" ref={nav}>
      {TABS.map((t) => {
        const here = path.startsWith(t.href) || ("also" in t && t.also.some((p) => path.startsWith(p)));
        return (
          <Link key={t.href} href={t.href} className="a-tab" aria-current={here ? "page" : undefined}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
