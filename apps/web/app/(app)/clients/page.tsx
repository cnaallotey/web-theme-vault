import { env } from "cloudflare:workers";
import Link from "next/link";
import { ActionForm } from "../../../components/forms";
import { OnlyFor } from "../../../components/Role";
import { Card, Empty, Field, PageHead, inputClass } from "../../../components/ui";
import { requireAccount } from "../../../lib/next/session";
import { CLIENT_LIMITS, getBrandSettings, listClients, listUploads } from "../../../lib/server";
import { BrandForm } from "../../../components/BrandForm";
import { createClientAction } from "../actions";
import { saveBrandingAction } from "../brand-actions";
import { Tip } from "../../../components/Tip";
import { TIPS } from "../../../lib/help/tips";

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The agency's clients (Dec 7): each groups some sites, and the people invited to see them. */
export default async function ClientsPage() {
  const session = await requireAccount();
  const [clients, brand, uploads] = await Promise.all([listClients(env, session.accountId), getBrandSettings(env, session.accountId), listUploads(env, session.accountId)]);
  const images = uploads.filter((u) => u.kind === "image").map((u) => ({ key: u.key, name: u.name }));
  return (
    <>
      <PageHead title="Clients">
        <p className="a-head-note">Group your sites by client, then invite the client&apos;s people. They see only their own sites, preview each campaign and approve it. They cannot change anything.</p>
      </PageHead>
      <Tip tip={TIPS.clients} />
      <Card title="Your clients">
        {clients.length === 0 ? (
          <Empty>No clients yet. Add one below, then choose which of your sites belong to it.</Empty>
        ) : (
          <ul className="a-clients">
            {clients.map((c) => (
              <li key={c.id}>
                <Link href={`/clients/${c.id}`} className="a-client">
                  <span className="a-client-name">{c.name}</span>
                  <span className="a-muted">
                    {count(c.siteCount, "site", "sites")}, {count(c.memberCount, "person invited", "people invited")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <OnlyFor role={session.role} need="publish" what="add clients">
          <ActionForm action={createClientAction} submit="Add client" className="a-inline-form">
            <Field label="Client name">
              <input name="name" required maxLength={CLIENT_LIMITS.name} className={inputClass} placeholder="Kofi's Bakery" />
            </Field>
          </ActionForm>
        </OnlyFor>
      </Card>

      <Card title="How your clients see you" id="branding">
        <p className="a-card-help">
          Your name, logo and colour on the client pages, approval links and the emails clients get. Your sites&apos; visitors never see any of this.{" "}
          <Link href="/help/white-label">About white label</Link>
        </p>
        <OnlyFor role={session.role} need="publish" what="change how clients see you">
          <BrandForm
            action={saveBrandingAction}
            accountName={brand.accountName}
            initial={brand}
            images={images}
            assetBase={env.DELIVERY_ORIGIN}
          />
        </OnlyFor>
      </Card>
    </>
  );
}
