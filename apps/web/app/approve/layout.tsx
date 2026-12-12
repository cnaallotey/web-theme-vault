import "@fontsource-variable/fraunces/full.css";
import "@fontsource-variable/figtree";
import "@fontsource-variable/shantell-sans";
import "../stickers-base.css";
import "../app.css";
import "../app-lists.css";
import "../app-parts.css";
import "../app-clients.css";
import "../app-help.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";

// The link is a key: no search engine should keep it, and no page here links elsewhere with it.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/** The approval page (Dec 7): no sign-in, no dashboard navigation. The header is in [token]/layout.tsx, in the agency's brand (Dec 12). */
export default function ApproveLayout({ children }: { children: ReactNode }) {
  return children;
}
