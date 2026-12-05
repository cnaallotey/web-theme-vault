import { env } from "cloudflare:workers";
import Link from "next/link";
import { ActionForm } from "../../../components/forms";
import { Card, inputClass } from "../../../components/ui";
import { requireAccount } from "../../../lib/next/session";
import { listThemes } from "../../../lib/server";
import { copyThemeAction } from "../actions";

export default async function ThemesPage() {
  const session = await requireAccount();
  const themes = await listThemes(env, session.accountId);
  return (
    <>
      <h1 className="text-2xl font-semibold">Themes</h1>
      <p className="text-sm text-slate-600">Start from a built-in theme, change it and save it as your own. Only your account can use it.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {themes.map((t) => (
          <Card
            key={t.id}
            title={t.name}
            aside={<span className="text-xs text-slate-500">{t.own ? "Yours" : "Built-in"}</span>}
          >
            <div className="space-y-3">
              <div className="flex gap-2">
                {t.document.accent && <span className="h-6 w-6 rounded-full border" style={{ background: t.document.accent }} />}
                {t.document.banner && <span className="h-6 w-6 rounded-full border" style={{ background: t.document.banner.background }} />}
              </div>
              {t.own && (
                <Link href={`/themes/${t.id}`} className="inline-block text-sm font-medium underline">
                  Edit
                </Link>
              )}
              <ActionForm action={copyThemeAction} hidden={{ sourceId: t.id }} submit="Make a copy" variant="secondary" className="flex flex-wrap items-center gap-2">
                <input name="name" required maxLength={60} defaultValue={t.own ? `${t.name} copy` : `My ${t.name}`} aria-label="Name for the copy" className={`${inputClass} max-w-[14rem]`} />
              </ActionForm>
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
