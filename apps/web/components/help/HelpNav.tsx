"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { HelpSection } from "../../lib/help/types";

const TABS: { section: HelpSection | null; href: string; label: string }[] = [
  { section: null, href: "/help", label: "Help centre" },
  { section: "using", href: "/help/getting-started", label: "Using themejs" },
  { section: "clients", href: "/help/client-guide", label: "For clients" },
  { section: "developers", href: "/help/script-tag", label: "For developers" },
];

/** The help centre's folder tabs; an article's tab is its section's. */
export function HelpNav({ sections }: { sections: Record<string, HelpSection> }) {
  const path = usePathname() ?? "";
  const slug = path.startsWith("/help/") ? path.slice(6) : null;
  const current = slug ? (sections[slug] ?? null) : null;
  return (
    <nav aria-label="Help" className="a-tabs">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} className="a-tab" aria-current={(t.section === null ? path === "/help" : current === t.section) ? "page" : undefined}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
