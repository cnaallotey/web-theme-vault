import { checkTheme, isObject, type ThemeDocument } from "@theme/shared";

/**
 * Themes saved to and read from a file, so an agency can reuse a theme across
 * accounts or keep a copy. A file holds only the theme document: no account,
 * site or campaign data. Reading runs the same validator as saving, so a file
 * can never carry anything a theme could not hold anyway.
 */

export const THEME_FILE_FORMAT = "themejs-theme";
export const THEME_FILE_VERSION = 1;
/** Far above any real theme; stops a stray large file from freezing the page. */
export const THEME_FILE_MAX_CHARS = 200_000;

export function themeFileText(name: string, document: ThemeDocument): string {
  return JSON.stringify({ format: THEME_FILE_FORMAT, version: THEME_FILE_VERSION, name, document }, null, 2) + "\n";
}

/** "My Christmas!" -> "my-christmas.themejs.json" */
export function themeFileName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${slug || "theme"}.themejs.json`;
}

export type ReadResult = { ok: true; name?: string; document: ThemeDocument } | { ok: false; errors: string[] };

/** Accepts a themejs theme file, or a bare theme document. */
export function readThemeFile(text: string): ReadResult {
  if (text.length > THEME_FILE_MAX_CHARS) return { ok: false, errors: ["The file is too large to be a theme."] };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, errors: ["The file is not a theme file: it could not be read as JSON."] };
  }
  if (!isObject(data)) return { ok: false, errors: ["The file is not a theme file."] };

  let doc: unknown = data;
  let name: string | undefined;
  if (data.format !== undefined) {
    if (data.format !== THEME_FILE_FORMAT) return { ok: false, errors: ["The file is not a themejs theme file."] };
    if (data.version !== THEME_FILE_VERSION) return { ok: false, errors: [`This theme file is version ${String(data.version)}; this builder reads version ${THEME_FILE_VERSION}.`] };
    doc = data.document;
    if (typeof data.name === "string" && data.name.trim()) name = data.name.trim().slice(0, 60);
  }
  const checked = checkTheme(doc, "theme");
  if (!checked.ok) return { ok: false, errors: checked.errors };
  return { ok: true, name, document: checked.value };
}
