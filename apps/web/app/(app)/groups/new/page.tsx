import { env } from "cloudflare:workers";
import Link from "next/link";
import { ActionForm } from "../../../../components/forms";
import { DateRange } from "../../../../components/DateRange";
import { Card, Empty, Field, PageHead, inputClass } from "../../../../components/ui";
import { installStatus } from "../../../../lib/install-status";
import { requireAccount } from "../../../../lib/next/session";
import { GROUP_LIMITS, listClients, listSites, listThemes } from "../../../../lib/server";
import { createGroupAction } from "../../group-actions";
import { Tip } from "../../../../components/Tip";
import { TIPS } from "../../../../lib/help/tips";

/** One theme on several sites at once (Dec 11): makes a draft on each, to publish together. */
export default async function NewGroupPage() {
  const session = await requireAccount();
  const [sites, themes, clients] = await Promise.all([listSites(env, session.accountId), listThemes(env, session.accountId), listClients(env, session.accountId)]);
  const clientName = new Map(clients.map((c) => [c.id, c.name]));

  return (
    <>
      <PageHead back={{ href: "/sites", label: "Sites" }} title="One theme on several sites" />
      <Tip tip={TIPS.groups} />
      <Card>
        {sites.length === 0 ? (
          <Empty>
            Add your sites first, on the <Link href="/sites">Sites</Link> page.
          </Empty>
        ) : (
          <ActionForm action={createGroupAction} submit="Make the drafts" keepValues>
            <p className="a-card-help">
              Nothing goes live yet. Each site you tick gets a draft campaign with this theme and these dates. Change any site&apos;s draft on its own if it
              needs something different, like its own promo code, then publish them all together.
            </p>
            <Field label="Theme">
              <select name="themeId" className={inputClass}>
                {themes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {t.own ? " (yours)" : ""}
                  </option>
                ))}
              </select>
            </Field>
            <fieldset className="a-pick-sites">
              <legend>Sites (up to {GROUP_LIMITS.sites})</legend>
              {sites.map((s) => {
                const seen = installStatus(s.lastSeenAt);
                return (
                  <label key={s.id}>
                    <input type="checkbox" name="siteId" value={s.id} defaultChecked />
                    <span>
                      {s.domain}
                      {s.clientId && clientName.has(s.clientId) && <small> for {clientName.get(s.clientId)}</small>}
                      {seen.kind !== "seen" && <small className="a-pick-warn">{seen.kind === "never" ? "Script not detected yet" : `Not seen for ${seen.days} days`}</small>}
                    </span>
                  </label>
                );
              })}
            </fieldset>
            <DateRange startsAt={null} endsAt={null} repeat={null} />
            <Field label="Group name" hint={`Optional. Left empty, it is named after the theme and the number of sites. Up to ${GROUP_LIMITS.name} characters.`}>
              <input name="name" maxLength={GROUP_LIMITS.name} className={inputClass} placeholder="Christmas for every client" />
            </Field>
          </ActionForm>
        )}
      </Card>
    </>
  );
}
