import "@fontsource-variable/fraunces/full.css";
import "@fontsource-variable/figtree";
import "@fontsource-variable/shantell-sans";
import "../stickers-base.css";
import "../app.css";
import "../app-lists.css";
import "../app-parts.css";
import "../app-editor.css";
import "../app-clients.css";
import "../app-groups.css";
import "../app-planner.css";
import "../app-reports.css";
import "../app-help.css";
import { env } from "cloudflare:workers";
import Link from "next/link";
import type { ReactNode } from "react";
import { AppNav } from "../../components/AppNav";
import { Flake } from "../../components/stickers/Shapes";
import { requireAccount } from "../../lib/next/session";
import { accountPlan } from "../../lib/server";
import { signOutAction } from "../(auth)/actions";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireAccount();
  const plan = await accountPlan(env, session.accountId);
  return (
    <div className="a-app">
      <a href="#main" className="s-skip">
        Skip to content
      </a>
      <header className="a-bar">
        <div className="a-bar-row">
          <Link href="/sites" className="a-logo">
            <span className="a-logo-mark s-cut" aria-hidden>
              <Flake size={16} />
            </span>
            themejs
          </Link>
          <div className="a-bar-end">
            <p className="a-nametag s-cut">
              <span className="a-nametag-top">
                Hello <small>my name is</small>
              </span>
              <span className="a-nametag-name">{session.accountName}</span>
            </p>
            <Link href="/help" className="a-help-link">
              Help
            </Link>
            <form action={signOutAction}>
              <button className="a-signout">Sign out</button>
            </form>
          </div>
        </div>
        <AppNav />
      </header>
      <main id="main" className="a-main">
        {plan.themesOff && (
          // No plan in force (Dec 13): said on every page, since visitors no longer see any theme.
          <p className="a-billing-off" role="status">
            <strong>Themes are not showing on your sites.</strong> {plan.plan === "trial" ? "Your trial has ended." : "Your plan has ended."}{" "}
            <Link href="/billing">Choose a plan</Link> to show them again.
          </p>
        )}
        {children}
      </main>
    </div>
  );
}
