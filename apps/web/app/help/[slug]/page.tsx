import { env } from "cloudflare:workers";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HelpBody } from "../../../components/help/HelpBody";
import { PageHead } from "../../../components/ui";
import { ARTICLES, findArticle, nextInSection, SECTIONS } from "../../../lib/help";

export function generateStaticParams() {
  return ARTICLES.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const a = findArticle((await params).slug);
  return a ? { title: a.title, description: a.summary } : {};
}

/** One help article. Its text is data drawn by HelpBody, never HTML. */
export default async function HelpArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const article = findArticle((await params).slug);
  if (!article) notFound();
  const next = nextInSection(article);
  return (
    <article className="h-article">
      <PageHead back={{ href: `/help#${article.section}`, label: SECTIONS[article.section].title }} title={article.title}>
        <p className="a-head-note">{article.summary}</p>
      </PageHead>
      <div className="h-sheet">
        <HelpBody blocks={article.body({ delivery: env.DELIVERY_ORIGIN, app: env.APP_ORIGIN })} />
      </div>
      {next && (
        <p className="h-next">
          Next: <Link href={`/help/${next.slug}`}>{next.title}</Link>
        </p>
      )}
    </article>
  );
}
