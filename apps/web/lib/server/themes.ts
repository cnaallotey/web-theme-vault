import type { ThemeDocument } from "@theme/shared";
import { notFound } from "./errors";
import type { Bindings, Theme } from "./types";

/** An account sees the built-in themes and its own. Never another account's. */

interface ThemeRow {
  id: string;
  account_id: string | null;
  name: string;
  visibility: Theme["visibility"];
  default_settings: string;
}

const toTheme = (r: ThemeRow): Theme => ({
  id: r.id,
  name: r.name,
  visibility: r.visibility,
  own: r.account_id !== null,
  document: JSON.parse(r.default_settings) as ThemeDocument,
});

const VISIBLE = "(account_id IS NULL AND visibility = 'builtin') OR account_id = ?";

export async function listThemes(env: Bindings, accountId: string): Promise<Theme[]> {
  const { results } = await env.DB.prepare(
    `SELECT id, account_id, name, visibility, default_settings FROM themes WHERE ${VISIBLE} ORDER BY account_id IS NOT NULL, name`,
  )
    .bind(accountId)
    .all<ThemeRow>();
  return results.map(toTheme);
}

export async function getTheme(env: Bindings, accountId: string, themeId: string): Promise<Theme> {
  const row = await env.DB.prepare(
    `SELECT id, account_id, name, visibility, default_settings FROM themes WHERE id = ? AND (${VISIBLE})`,
  )
    .bind(themeId, accountId)
    .first<ThemeRow>();
  if (!row) throw notFound("Theme");
  return toTheme(row);
}
