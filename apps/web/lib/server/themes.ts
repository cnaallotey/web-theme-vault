import { checkTheme, isText, type ThemeDocument } from "@theme/shared";
import { assertOwnUploads } from "./uploads";
import { AppError, notFound } from "./errors";
import { newId } from "./ids";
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

const cleanName = (input: unknown): string => {
  const name = typeof input === "string" ? input.trim().replace(/\s+/g, " ") : "";
  if (!isText(name, 60)) throw new AppError("invalid", "Give the theme a name of up to 60 characters");
  return name;
};

/** Theme builder: starts a private theme from any theme the account can see. */
export async function copyTheme(env: Bindings, accountId: string, sourceThemeId: string, name: unknown, now = new Date()): Promise<Theme> {
  const source = await getTheme(env, accountId, sourceThemeId);
  const id = newId("thm");
  const at = now.toISOString();
  await env.DB.prepare(
    "INSERT INTO themes (id, account_id, name, visibility, default_settings, created_at, updated_at) VALUES (?, ?, ?, 'private', ?, ?, ?)",
  )
    .bind(id, accountId, cleanName(name), JSON.stringify(source.document), at, at)
    .run();
  return getTheme(env, accountId, id);
}

/** Saves the account's own theme. Built-in themes and other accounts' themes cannot be changed. */
export async function updateTheme(
  env: Bindings,
  accountId: string,
  themeId: string,
  patch: { name?: unknown; document?: unknown },
  now = new Date(),
): Promise<Theme> {
  const theme = await getTheme(env, accountId, themeId);
  if (!theme.own) throw new AppError("invalid", "Built-in themes cannot be changed. Make a copy to edit it.");
  const name = patch.name === undefined ? theme.name : cleanName(patch.name);
  let document = theme.document;
  if (patch.document !== undefined) {
    const checked = checkTheme(patch.document);
    if (!checked.ok) throw new AppError("invalid", "The theme could not be saved", checked.errors);
    await assertOwnUploads(env, accountId, checked.value, "This theme");
    document = checked.value;
  }
  await env.DB.prepare("UPDATE themes SET name = ?, default_settings = ?, updated_at = ? WHERE id = ? AND account_id = ?")
    .bind(name, JSON.stringify(document), now.toISOString(), themeId, accountId)
    .run();
  return getTheme(env, accountId, themeId);
}
