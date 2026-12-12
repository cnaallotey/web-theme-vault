import { env } from "cloudflare:workers";
import Link from "next/link";
import { ActionForm } from "../../../components/forms";
import { Art } from "../../../components/landing/Art";
import { PageHead, inputClass } from "../../../components/ui";
import { requireAccount } from "../../../lib/next/session";
import { listThemes } from "../../../lib/server";
import { copyThemeAction } from "../actions";
import { Tip } from "../../../components/Tip";
import { TIPS } from "../../../lib/help/tips";

export default async function ThemesPage() {
  const session = await requireAccount();
  const themes = await listThemes(env, session.accountId);
  const artBase = env.DELIVERY_ORIGIN;
  return (
    <>
      <PageHead title="Themes">
        <p className="a-head-note">Start from a built-in theme, change it and save it as your own. Only your account can use it.</p>
      </PageHead>
      <Tip tip={TIPS.themes} />
      <ul className="a-themes">
        {themes.map((t) => {
          const d = t.document;
          // The theme's colours as paint chips, and its first few ornaments as stickers on the card.
          const chips = [d.accent, d.banner?.background, d.banner?.color].filter((c): c is string => !!c);
          const stickers = (d.ornaments ?? []).filter((o, i, all) => all.findIndex((x) => x.art === o.art) === i).slice(0, 3);
          return (
            <li key={t.id} className="a-theme">
              <div className="a-theme-face" style={{ background: d.banner?.background ?? d.accent ?? "var(--s-paper-2)" }}>
                {d.banner?.text && (
                  <p className="a-theme-banner" style={{ color: d.banner.color }}>
                    {d.banner.text}
                  </p>
                )}
                <div className="a-theme-stickers">
                  {stickers.map((o, i) => (
                    <span key={o.art} className="a-theme-sticker s-cut" data-i={i}>
                      <Art art={o.art} base={artBase} colors={o.colors} className="a-theme-art" />
                    </span>
                  ))}
                </div>
              </div>
              <div className="a-theme-body">
                <div className="a-theme-top">
                  <h2 className="a-theme-name">{t.name}</h2>
                  <span className="a-theme-tag" data-own={t.own || undefined}>
                    {t.own ? "Yours" : "Built-in"}
                  </span>
                </div>
                {chips.length > 0 && (
                  <ul className="a-theme-chips" aria-label="Colours">
                    {chips.map((c, i) => (
                      <li key={`${c}-${i}`} title={c}>
                        <span style={{ background: c }} aria-hidden />
                        {c}
                      </li>
                    ))}
                  </ul>
                )}
                {t.own && (
                  <Link href={`/themes/${t.id}`} className="a-btn a-btn-primary a-theme-edit">
                    Edit theme
                  </Link>
                )}
                <ActionForm action={copyThemeAction} hidden={{ sourceId: t.id }} submit="Make a copy" variant="secondary" className="a-inline-form a-theme-copy">
                  <input
                    name="name"
                    required
                    maxLength={60}
                    defaultValue={t.own ? `${t.name} copy` : `My ${t.name}`}
                    aria-label="Name for the copy"
                    className={inputClass}
                  />
                </ActionForm>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
