import "@fontsource-variable/bricolage-grotesque/opsz.css";
import "@fontsource-variable/figtree";
import "./landing.css";
import "./landing-demo.css";
import "./landing-sections.css";
import "./landing-planner.css";
import "./landing-bottom.css";
import "./landing-night.css";
import { env } from "cloudflare:workers";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Agencies, Closing, Faq, Guides, Ornaments } from "../components/landing/BottomSections";
import { FAQ, SITE } from "../components/landing/content";
import { Motion } from "../components/landing/Motion";
import { Changes, Planner, Steps } from "../components/landing/MidSections";
import { Hero, Nav, Platforms, Statement } from "../components/landing/TopSections";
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
        "Christmas, New Year and Black Friday website themes",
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

export default async function Home() {
  if (await currentAccount()) redirect("/sites");
  const artBase = env.DELIVERY_ORIGIN;
  // JSON.stringify output is safe in a script tag once "<" is escaped.
  const ld = JSON.stringify(jsonLd(env.APP_ORIGIN)).replace(/</g, "\\u003c");
  return (
    <div className="l-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />
      <a href="#main" className="l-skip">
        Skip to content
      </a>
      <Nav />
      <main id="main">
        <Hero artBase={artBase} />
        <Platforms />
        <Statement artBase={artBase} />
        <Changes artBase={artBase} />
        <Planner />
        <Steps />
        <Ornaments artBase={artBase} />
        <Agencies />
        <Guides />
        <Faq />
      </main>
      <Closing artBase={artBase} />
      <Motion />
    </div>
  );
}
