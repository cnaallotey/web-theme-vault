import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { textOn, type Brand } from "../lib/server";
import { Flake } from "./stickers/Shapes";

/**
 * White label (Dec 12): the client-facing pages wear the agency's brand when
 * it has one. The colour is a checked six-digit hex colour, so it is safe as a
 * CSS value; the logo is a picture from the agency's own files.
 */

/** The page wrapper's class and colour variables for a brand. */
export function brandFrame(brand: Brand | null): { className: string; style?: CSSProperties } {
  if (!brand?.colour) return { className: brand ? "a-app a-branded" : "a-app" };
  return { className: "a-app a-branded a-branded-colour", style: { "--brand": brand.colour, "--brand-on": textOn(brand.colour) } as CSSProperties };
}

/** The logo spot in the header: the agency's logo and name, or the platform's own. */
export function BrandLogo({ brand, assetBase, href }: { brand: Brand | null; assetBase: string; href?: string }) {
  const inner: ReactNode = brand ? (
    <>
      {brand.logo && (
        <span className="a-brand-logo">
          {/* eslint-disable-next-line @next/next/no-img-element -- a file from the delivery host */}
          <img src={`${assetBase}/v1/assets/${brand.logo}`} alt="" />
        </span>
      )}
      {brand.name}
    </>
  ) : (
    <>
      <span className="a-logo-mark s-cut" aria-hidden>
        <Flake size={16} />
      </span>
      themejs
    </>
  );
  return href ? (
    <Link href={href} className="a-logo">
      {inner}
    </Link>
  ) : (
    <span className="a-logo">{inner}</span>
  );
}

/** The help link in the header: the agency's contact when it hides the platform, or the platform's guide for clients. */
export function BrandHelp({ brand }: { brand: Brand | null }) {
  if (brand?.hidePlatform) {
    return brand.contact ? (
      <a href={brand.contact.href} className="a-help-link" rel="noopener noreferrer">
        Contact {brand.name}
      </a>
    ) : null;
  }
  return (
    <Link href="/help/client-guide" className="a-help-link">
      Help
    </Link>
  );
}

/** The foot of a client-facing page: the agency's contact, and "made with themejs" unless hidden. */
export function BrandFoot({ brand }: { brand: Brand | null }) {
  if (!brand) return null;
  if (brand.hidePlatform && !brand.contact) return null;
  return (
    <footer className="a-brand-foot">
      {brand.contact && (
        <p>
          Questions about your campaigns? Contact {brand.name} at{" "}
          <a href={brand.contact.href} rel="noopener noreferrer">
            {brand.contact.label}
          </a>
          .
        </p>
      )}
      {!brand.hidePlatform && (
        <p>
          Made with <Link href="/">themejs</Link>
        </p>
      )}
    </footer>
  );
}
