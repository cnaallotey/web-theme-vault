import type { Metadata } from "next";
import type { ReactNode } from "react";
import AuthLayout from "../(auth)/layout";

// The link is a key: no search engine should keep it, and no other site should be sent it.
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

/** Joining an agency's team (Dec 11) wears the sign-in pages' sheet on the cutting mat. */
export default function JoinLayout({ children }: { children: ReactNode }) {
  return <AuthLayout>{children}</AuthLayout>;
}
