import "@fontsource-variable/fraunces/full.css";
import "@fontsource-variable/figtree";
import "@fontsource-variable/shantell-sans";
import "../stickers-base.css";
import "../app.css";
import "../app-auth.css";
import { env } from "cloudflare:workers";
import Link from "next/link";
import type { ReactNode } from "react";
import { AuthMotion, AUTH_WAIT_SCRIPT } from "../../components/AuthMotion";
import { Art } from "../../components/landing/Art";
import { Mat } from "../../components/stickers/Mat";
import { Flake } from "../../components/stickers/Shapes";

/** Loose stickers on the mat around the sheet. Positions are percentages of the mat; they can be dragged anywhere. */
const LOOSE = [
  { art: "santa-hat", x: 13, y: 24, rot: -14, w: 104 },
  { art: "star", x: 84, y: 20, rot: 12, w: 78 },
  { art: "party-hat", x: 88, y: 66, rot: -8, w: 84 },
  { art: "holly", x: 10, y: 72, rot: 10, w: 96 },
  { art: "sale-tag", x: 22, y: 50, rot: 18, w: 74 },
  { art: "firework", x: 77, y: 44, rot: 0, w: 86 },
] as const;

export default function AuthLayout({ children }: { children: ReactNode }) {
  const artBase = env.DELIVERY_ORIGIN;
  return (
    // The wait class is added before hydration, so the wrapper allows that one difference.
    <div className="a-app a-auth" suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: AUTH_WAIT_SCRIPT }} />
      <Mat print="themejs cutting mat. Sign in, then stick a season on." className="a-auth-mat">
        <header className="a-auth-top">
          <Link href="/" className="a-logo">
            <span className="a-logo-mark s-cut" aria-hidden>
              <Flake size={16} />
            </span>
            themejs
          </Link>
          <Link href="/" className="a-auth-home">
            Back to the home page
          </Link>
        </header>
        <div className="a-auth-stage" data-auth-stage>
          <ul className="a-auth-loose" aria-hidden>
            {LOOSE.map((s) => (
              <li key={s.art} className="a-auth-slot" style={{ left: `${s.x}%`, top: `${s.y}%` }}>
                <span className="a-auth-sticker s-cut" data-auth-sticker style={{ width: s.w, rotate: `${s.rot}deg` }}>
                  <Art art={s.art} base={artBase} className="a-auth-art" />
                </span>
              </li>
            ))}
          </ul>
          <main className="a-auth-sheet" data-auth-sheet>
            <span className="a-auth-crops" aria-hidden>
              <i />
              <i />
              <i />
              <i />
            </span>
            {children}
          </main>
        </div>
      </Mat>
      <AuthMotion />
    </div>
  );
}
