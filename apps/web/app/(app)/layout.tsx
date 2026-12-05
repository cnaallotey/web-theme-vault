import Link from "next/link";
import type { ReactNode } from "react";
import { requireAccount } from "../../lib/next/session";
import { signOutAction } from "../(auth)/actions";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireAccount();
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-3">
          <div className="flex items-center gap-6">
            <Link href="/sites" className="font-semibold">
              PRODUCT_NAME
            </Link>
            <nav className="flex gap-4 text-sm text-slate-600">
              <Link className="hover:text-slate-900" href="/sites">
                Sites
              </Link>
              <Link className="hover:text-slate-900" href="/themes">
                Themes
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <span>{session.accountName}</span>
            <form action={signOutAction}>
              <button className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-6 px-6 py-8">{children}</main>
    </div>
  );
}
