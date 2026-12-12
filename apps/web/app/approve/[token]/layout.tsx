import { env } from "cloudflare:workers";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BrandFoot, BrandHelp, BrandLogo, brandFrame } from "../../../components/Brand";
import { brandForApprovalLink } from "../../../lib/server";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const brand = await brandForApprovalLink(env, (await params).token);
  return brand ? { title: `Approve a campaign · ${brand.name}` } : {};
}

/** The approval page's frame, in the agency's brand when the link works (white label, Dec 12). */
export default async function ApproveTokenLayout({ children, params }: { children: ReactNode; params: Promise<{ token: string }> }) {
  const brand = await brandForApprovalLink(env, (await params).token);
  const frame = brandFrame(brand);
  return (
    <div className={frame.className} style={frame.style}>
      <header className="a-bar a-bar-client">
        <div className="a-bar-row">
          <BrandLogo brand={brand} assetBase={env.DELIVERY_ORIGIN} />
          <div className="a-bar-end">
            <BrandHelp brand={brand} />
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
