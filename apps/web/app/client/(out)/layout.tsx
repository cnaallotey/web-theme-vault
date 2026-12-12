import type { Metadata } from "next";
import type { ReactNode } from "react";
import AuthLayout from "../../(auth)/layout";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** The client sign-in pages wear the same sheet on the cutting mat as the dashboard's (Dec 7). */
export default function ClientOutLayout({ children }: { children: ReactNode }) {
  return <AuthLayout>{children}</AuthLayout>;
}
