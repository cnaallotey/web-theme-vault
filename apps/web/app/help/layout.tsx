import "@fontsource-variable/fraunces/full.css";
import "@fontsource-variable/figtree";
import "@fontsource-variable/shantell-sans";
import "../stickers-base.css";
import "../app.css";
import "../app-help.css";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { HelpNav } from "../../components/help/HelpNav";
import { Flake } from "../../components/stickers/Shapes";
import { ARTICLES } from "../../lib/help";

export const metadata: Metadata = { title: { default: "Help · themejs", template: "%s · themejs help" } };

/** The help centre (Dec 12): public, no sign-in, in the dashboard's look. */
export default function HelpLayout({ children }: { children: ReactNode }) {
  const sections = Object.fromEntries(ARTICLES.map((a) => [a.slug, a.section]));
  return (
    <div className="a-app">
      <a href="#main" className="s-skip">
        Skip to content
      </a>
      <header className="a-bar">
        <div className="a-bar-row">
          <Link href="/" className="a-logo">
            <span className="a-logo-mark s-cut" aria-hidden>
              <Flake size={16} />
            </span>
            themejs
          </Link>
          <div className="a-bar-end">
            <Link href="/sites" className="a-signout">
              Open the dashboard
            </Link>
          </div>
        </div>
        <HelpNav sections={sections} />
      </header>
      <main id="main" className="a-main">
        {children}
      </main>
    </div>
  );
}
