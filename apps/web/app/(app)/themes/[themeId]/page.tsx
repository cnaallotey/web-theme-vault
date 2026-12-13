import { env } from "cloudflare:workers";
import { ActionForm, PreviewPanel } from "../../../../components/forms";
import { ThemeEditor } from "../../../../components/ThemeEditor";
import { Card, Field, PageHead, inputClass } from "../../../../components/ui";
import { orNotFound } from "../../../../lib/next/load";
import { requireAccount } from "../../../../lib/next/session";
import { getPalette, getTheme, listSites, listUploads, suggestInfo } from "../../../../lib/server";
import { saveThemeAction, themePreviewAction } from "../../actions";

export default async function ThemePage({ params }: { params: Promise<{ themeId: string }> }) {
  const session = await requireAccount();
  const { themeId } = await params;
  const theme = await orNotFound(getTheme(env, session.accountId, themeId));
  const sites = await listSites(env, session.accountId);
  const palette = await getPalette(env, session.accountId);
  const uploads = theme.own ? await listUploads(env, session.accountId) : [];
  const suggest = theme.own ? await suggestInfo(env, session.accountId) : undefined;

  return (
    <>
      <PageHead back={{ href: "/themes", label: "Themes" }} title={theme.name}>
        {!theme.own && <p className="a-head-note">Built-in themes cannot be changed. Make a copy from the Themes page to edit one.</p>}
      </PageHead>

      {theme.own && (
        <Card title="Design">
          <ActionForm action={saveThemeAction} hidden={{ themeId: theme.id }} submit="Save theme" keepValues>
            <Field label="Name">
              <input name="name" required maxLength={60} defaultValue={theme.name} className={inputClass} />
            </Field>
            <ThemeEditor
              initial={theme.document}
              artBase={env.DELIVERY_ORIGIN}
              palette={palette}
              fileName={theme.name}
              pick={{ themeId: theme.id, sites: sites.map((s) => ({ id: s.id, domain: s.domain })) }}
              uploads={uploads}
              suggest={suggest}
            />
          </ActionForm>
        </Card>
      )}

      <Card title="Preview">
        <PreviewPanel action={themePreviewAction} hidden={{ themeId: theme.id }}>
          <Field label="Preview on">
            <select name="siteId" className={inputClass}>
              <option value="">Sample page only</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.domain}
                </option>
              ))}
            </select>
          </Field>
        </PreviewPanel>
      </Card>
    </>
  );
}
