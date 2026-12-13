import "@fontsource-variable/fraunces/full.css";
import "@fontsource-variable/figtree";
import "@fontsource-variable/shantell-sans";
import "../stickers-base.css";
import "../app.css";
import "../app-help.css";
import Link from "next/link";
import type { ReactNode } from "react";
import { Flake } from "../../components/stickers/Shapes";

/** The privacy policy and terms (Dec 13): public, no sign-in, in the help centre's look. */
export default function LegalLayout({ children }: { children: ReactNode }) {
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
          <nav className="a-bar-end" aria-label="Legal">
            <Link href="/privacy" className="a-help-link">
              Privacy
            </Link>
            <Link href="/terms" className="a-help-link">
              Terms
            </Link>
            <Link href="/help" className="a-help-link">
              Help
            </Link>
          </nav>
        </div>
      </header>
      <main id="main" className="a-main">
        {children}
      </main>
    </div>
  );
}
