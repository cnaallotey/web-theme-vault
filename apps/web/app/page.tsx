import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAccount } from "../lib/next/session";

export default async function Home() {
  if (await currentAccount()) redirect("/sites");
  return (
    <main className="min-h-screen bg-slate-50 px-6 py-16 text-slate-950">
      <section className="mx-auto max-w-2xl">
        <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">PRODUCT_NAME</p>
        <h1 className="mt-3 text-4xl font-semibold leading-tight">Seasonal themes for any website, with one script tag.</h1>
        <p className="mt-4 text-lg text-slate-700">
          Pick a theme, set the dates and publish. It removes itself when the campaign ends.
        </p>
        <div className="mt-8 flex gap-3">
          <Link href="/signup" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700">
            Create an account
          </Link>
          <Link href="/signin" className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50">
            Sign in
          </Link>
        </div>
      </section>
    </main>
  );
}
