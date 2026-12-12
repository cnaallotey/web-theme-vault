import "@fontsource-variable/fraunces/full.css";
import "@fontsource-variable/figtree";
import "@fontsource-variable/shantell-sans";
import "../../stickers-base.css";
import "../../app.css";
import "../../app-lists.css";
import "../../app-parts.css";
import "../../app-clients.css";
import "../../app-help.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { env } from "cloudflare:workers";
import { BrandFoot, BrandHelp, BrandLogo, brandFrame } from "../../../components/Brand";
import { currentClient, requireClient } from "../../../lib/next/session";
import { brandForClientEmail } from "../../../lib/server";
import { clientSignOutAction } from "../actions";


/** The client pages (Dec 7): the dashboard's workbench, read only, for invited client members. */
export async function generateMetadata(): Promise<Metadata> {
  const session = await currentClient();
  const brand = session ? await brandForClientEmail(env, session.email) : null;
  return { robots: { index: false, follow: false }, ...(brand ? { title: brand.name } : {}) };
}

/**
 * The client pages (Dec 7): the dashboard's workbench, read only, for invited
 * client members. In the agency's brand when everyone who invited this person
 * is the same agency (white label, Dec 12).
 */
export default async function ClientLayout({ children }: { children: ReactNode }) {
  const session = await requireClient();
  const brand = await brandForClientEmail(env, session.email);
  const frame = brandFrame(brand);
  return (
    <div className={frame.className} style={frame.style}>
      <a href="#main" className="s-skip">
        Skip to content
      </a>
      <header className="a-bar a-bar-client">
        <div className="a-bar-row">
          <BrandLogo brand={brand} assetBase={env.DELIVERY_ORIGIN} href="/client" />
          <div className="a-bar-end">
            <p className="a-nametag s-cut">
              <span className="a-nametag-top">
                Hello <small>signed in as</small>
              </span>
              <span className="a-nametag-name">{session.email}</span>
            </p>
            <BrandHelp brand={brand} />
            <form action={clientSignOutAction}>
              <button className="a-signout">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <main id="main" className="a-main">
        {children}
      </main>
      <BrandFoot brand={brand} />
    </div>
  );
}
