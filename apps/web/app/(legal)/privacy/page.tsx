import { env } from "cloudflare:workers";
import type { Metadata } from "next";
import { HelpBody } from "../../../components/help/HelpBody";
import { PageHead } from "../../../components/ui";
import { PRIVACY } from "../../../lib/help/legal";

export const metadata: Metadata = { title: `${PRIVACY.title} · themejs`, description: PRIVACY.summary };

/** Public (Dec 13). Its text is data drawn by HelpBody, never HTML. */
export default function PrivacyPage() {
  return (
    <article className="h-article">
      <PageHead title={PRIVACY.title}>
        <p className="a-head-note">{PRIVACY.summary}</p>
      </PageHead>
      <div className="h-sheet">
        <HelpBody blocks={PRIVACY.body({ delivery: env.DELIVERY_ORIGIN, app: env.APP_ORIGIN })} />
      </div>
    </article>
  );
}
