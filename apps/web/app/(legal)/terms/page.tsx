import { env } from "cloudflare:workers";
import type { Metadata } from "next";
import { HelpBody } from "../../../components/help/HelpBody";
import { PageHead } from "../../../components/ui";
import { TERMS } from "../../../lib/help/legal";

export const metadata: Metadata = { title: `${TERMS.title} · themejs`, description: TERMS.summary };

/** Public (Dec 13). Its text is data drawn by HelpBody, never HTML. */
export default function TermsPage() {
  return (
    <article className="h-article">
      <PageHead title={TERMS.title}>
        <p className="a-head-note">{TERMS.summary}</p>
      </PageHead>
      <div className="h-sheet">
        <HelpBody blocks={TERMS.body({ delivery: env.DELIVERY_ORIGIN, app: env.APP_ORIGIN })} />
      </div>
    </article>
  );
}
