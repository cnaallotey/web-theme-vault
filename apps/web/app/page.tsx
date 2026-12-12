import "@fontsource-variable/fraunces/full.css";
import "@fontsource-variable/figtree";
import "@fontsource-variable/shantell-sans";
import "./stickers-base.css";
import "./stickers-hero.css";
import "./stickers-site.css";
import "./stickers-sheet.css";
import "./stickers-middle.css";
import "./stickers-lower.css";
import "./stickers-end.css";
import "./stickers-try.css";
import { env } from "cloudflare:workers";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FAQ, SITE } from "../components/landing/content";
import { Footer, Join } from "../components/stickers/Closing";
import { Hero } from "../components/stickers/Hero";
import { Agencies, Laptop, Tickets } from "../components/stickers/Lower";
import { Advent, Labels, PeelSection, Seals } from "../components/stickers/Middle";
import { Sheet, Tapes } from "../components/stickers/Sheet";
import { StickerMotion, WAIT_SCRIPT } from "../components/stickers/StickerMotion";
import { Tryout } from "../components/stickers/Tryout";
import { ensureTryout, listTryoutThemes } from "../lib/server";
import { currentAccount } from "../lib/next/session";

export async function generateMetadata(): Promise<Metadata> {
  const origin = env.APP_ORIGIN;
  return {
    metadataBase: new URL(origin),
    title: SITE.title,
    description: SITE.description,
    keywords: [...SITE.keywords],
    alternates: { canonical: "/" },
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      url: "/",
      siteName: SITE.name,
      title: SITE.title,
      description: SITE.description,
      locale: "en_US",
    },
    twitter: { card: "summary", title: SITE.title, description: SITE.description },
  };
}

/** Structured data for search results: the product, the site and the FAQ. */
function jsonLd(origin: string) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: SITE.name,
      url: `${origin}/`,
      applicationCategory: "WebApplication",
      operatingSystem: "Any website that allows a script tag",
      description: SITE.description,
      featureList: [
        "Christmas, Halloween, Eid, Valentine's, Black Friday and other holiday website themes",
        "Campaigns that come back every year",
        "Try any theme on the landing page itself",
        "Holiday banner with countdown timer",
        "Snow, confetti and sparkle effects",
        "Website ornaments such as snow on buttons and a Santa hat on the logo",
        "Restyle buttons, links, headings, header and footer",
        "Scheduled start and end dates with an off switch",
        "Private preview links",
      ],
    },
    { "@context": "https://schema.org", "@type": "WebSite", name: SITE.name, url: `${origin}/` },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    },
  ];
}

/** The sticker-table marketing page. Signed-in visitors go straight to their sites. */
export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (await currentAccount()) redirect("/sites");
  const artBase = env.DELIVERY_ORIGIN;
  // ?try=<theme>: this page wears a built-in theme through the real script (see lib/server/tryout.ts).
  const [themes, trySite] = await Promise.all([listTryoutThemes(env), ensureTryout(env, (await searchParams).try)]);
  const trying = trySite ? trySite.slice("tryout-".length) : null;
  // JSON.stringify output is safe in a script tag once "<" is escaped.
  const ld = JSON.stringify(jsonLd(env.APP_ORIGIN)).replace(/</g, "\\u003c");
  return (
    // The wait class is added before hydration, so the wrapper allows that one difference.
    <div className="s-page" suppressHydrationWarning>
      {/* Runs before the hero paints, so its entrance never flashes. */}
      <script dangerouslySetInnerHTML={{ __html: WAIT_SCRIPT }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />
      {trySite && <script async src={`${artBase}/theme.js`} data-site={trySite} />}
      <a href="#main" className="s-skip">
        Skip to content
      </a>
      <main id="main">
        <Hero artBase={artBase} />
        <Tapes />
        <Tryout themes={themes} active={trying} artBase={artBase} />
        <Sheet artBase={artBase} />
        <PeelSection artBase={artBase} />
        <Advent artBase={artBase} />
        <Labels />
        <Seals />
        <Laptop artBase={artBase} />
        <Agencies artBase={artBase} />
        <Tickets />
        <Join />
      </main>
      <Footer />
      <StickerMotion />
    </div>
  );
}
