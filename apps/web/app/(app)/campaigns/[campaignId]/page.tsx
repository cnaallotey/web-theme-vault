import { env } from "cloudflare:workers";
import Link from "next/link";
import { ActionForm, PreviewPanel } from "../../../../components/forms";
import { DateRange, ThemeEditor } from "../../../../components/ThemeEditor";
import { Card, StateBadge } from "../../../../components/ui";
import { orNotFound } from "../../../../lib/next/load";
import { requireAccount } from "../../../../lib/next/session";
import { getCampaign, getPalette, getSite, getTheme } from "../../../../lib/server";
import { campaignPreviewAction, publishAction, saveCampaignAction, switchOffAction } from "../../actions";

const STATE_HELP: Record<string, string> = {
  draft: "Not on the site. Preview it, then publish.",
  scheduled: "Published. It starts on its start date.",
  live: "On the site now.",
  ended: "Its end date has passed, so it has removed itself.",
  off: "Switched off. Publish again to bring it back.",
};

export default async function CampaignPage({ params }: { params: Promise<{ campaignId: string }> }) {
  const session = await requireAccount();
  const { campaignId } = await params;
  const campaign = await orNotFound(getCampaign(env, session.accountId, campaignId));
  const site = await getSite(env, session.accountId, campaign.siteId);
  const theme = await getTheme(env, session.accountId, campaign.themeId).catch(() => null);
  const palette = await getPalette(env, session.accountId);
  const hidden = { campaignId: campaign.id };

  return (
    <>
      <div>
        <Link href={`/sites/${site.id}`} className="text-sm text-slate-500 hover:underline">
          ← {site.domain}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{theme?.name ?? "Campaign"} campaign</h1>
          <StateBadge state={campaign.state} />
        </div>
        <p className="mt-1 text-sm text-slate-600">{STATE_HELP[campaign.state]}</p>
      </div>

      <Card title="Go live">
        <div className="flex flex-wrap gap-6">
          {campaign.status !== "published" ? (
            <ActionForm action={publishAction} hidden={hidden} submit="Publish" />
          ) : (
            <ActionForm action={switchOffAction} hidden={hidden} submit="Switch off now" variant="danger" />
          )}
        </div>
      </Card>

      <Card title="Dates and design">
        <ActionForm action={saveCampaignAction} hidden={hidden} submit="Save changes">
          <DateRange startsAt={campaign.startsAt} endsAt={campaign.endsAt} />
          <ThemeEditor initial={campaign.settings} artBase={env.DELIVERY_ORIGIN} palette={palette} fileName={`${theme?.name ?? "Campaign"} for ${site.domain}`} />
        </ActionForm>
      </Card>

      <Card title="Preview">
        <PreviewPanel action={campaignPreviewAction} hidden={hidden} />
      </Card>
    </>
  );
}
