import { env } from "cloudflare:workers";
import Link from "next/link";
import { ActionForm, PreviewPanel } from "../../../../components/forms";
import { ThemeEditor } from "../../../../components/ThemeEditor";
import { Card, Field, inputClass } from "../../../../components/ui";
import { orNotFound } from "../../../../lib/next/load";
import { requireAccount } from "../../../../lib/next/session";
import { getPalette, getTheme, listSites } from "../../../../lib/server";
import { saveThemeAction, themePreviewAction } from "../../actions";

export default async function ThemePage({ params }: { params: Promise<{ themeId: string }> }) {
  const session = await requireAccount();
  const { themeId } = await params;
  const theme = await orNotFound(getTheme(env, session.accountId, themeId));
  const sites = await listSites(env, session.accountId);
  const palette = await getPalette(env, session.accountId);

  return (
    <>
      <div>
        <Link href="/themes" className="text-sm text-slate-500 hover:underline">
          ← Themes
        </Link>
        <h1 className="mt-1 text-2xl font-semibold">{theme.name}</h1>
        {!theme.own && <p className="mt-1 text-sm text-slate-600">Built-in themes cannot be changed. Make a copy from the Themes page to edit one.</p>}
      </div>

      {theme.own && (
        <Card title="Design">
          <ActionForm action={saveThemeAction} hidden={{ themeId: theme.id }} submit="Save theme">
            <Field label="Name">
              <input name="name" required maxLength={60} defaultValue={theme.name} className={inputClass} />
            </Field>
            <ThemeEditor initial={theme.document} artBase={env.DELIVERY_ORIGIN} palette={palette} fileName={theme.name} />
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
