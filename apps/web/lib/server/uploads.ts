import {
  UPLOAD_LIMITS,
  isFontKey,
  isUploadKey,
  sniffUpload,
  uploadName,
  type ThemeDocument,
  type UploadKind,
} from "@theme/shared";
import { AppError, notFound } from "./errors";
import type { Bindings } from "./types";

/**
 * The account's files: pictures and fonts the owner uploads (Dec 7). Stored
 * in the artwork bucket under u/, one random name per file, and listed in D1
 * so every read and change is scoped to the account that uploaded it.
 */

export interface Upload {
  id: string;
  kind: UploadKind;
  name: string;
  /** The key a theme uses, e.g. u/k3j2h5g4f6d7s8a9b0c1.png. */
  key: string;
  bytes: number;
  createdAt: string;
}

interface UploadRow {
  id: string;
  kind: UploadKind;
  name: string;
  key: string;
  bytes: number;
  created_at: string;
}

const toUpload = (r: UploadRow): Upload => ({ id: r.id, kind: r.kind, name: r.name, key: r.key, bytes: r.bytes, createdAt: r.created_at });

/** Lower-case letters and digits only, because keys are lower case (see isAssetKey). */
function lowerId(length = 20): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  while (out.length < length) {
    for (const b of crypto.getRandomValues(new Uint8Array(length))) {
      // 36 * 7 = 252: higher bytes are skipped so every character is equally likely.
      if (b < 252 && out.length < length) out += alphabet[b % 36];
    }
  }
  return out;
}

export async function listUploads(env: Bindings, accountId: string): Promise<Upload[]> {
  const { results } = await env.DB.prepare("SELECT id, kind, name, key, bytes, created_at FROM uploads WHERE account_id = ? ORDER BY created_at DESC, id")
    .bind(accountId)
    .all<UploadRow>();
  return results.map(toUpload);
}

const mb = (n: number) => `${Math.round((n / (1024 * 1024)) * 10) / 10} MB`;

/**
 * Stores one file. What it is comes from its contents: a picture (PNG, JPEG,
 * WebP, GIF, SVG) or a font (WOFF2, WOFF, TTF, OTF), never from its name.
 */
export async function createUpload(env: Bindings, accountId: string, file: { name: string; bytes: Uint8Array }, now = new Date()): Promise<Upload> {
  if (!file.bytes.length) throw new AppError("invalid", "That file is empty.");
  const sniffed = sniffUpload(file.bytes);
  if (!sniffed) throw new AppError("invalid", "Upload a PNG, JPEG, WebP, GIF or SVG picture, or a WOFF2, WOFF, TTF or OTF font.");
  const max = sniffed.kind === "image" ? UPLOAD_LIMITS.imageBytes : UPLOAD_LIMITS.fontBytes;
  if (file.bytes.length > max) throw new AppError("invalid", `That file is ${mb(file.bytes.length)}. Files can be up to ${mb(max)}.`);

  const id = lowerId();
  const upload: Upload = { id, kind: sniffed.kind, name: uploadName(file.name), key: `u/${id}.${sniffed.ext}`, bytes: file.bytes.length, createdAt: now.toISOString() };
  await env.ARTWORK.put(upload.key, file.bytes, { httpMetadata: { contentType: sniffed.contentType } });
  // The limits are checked in the same statement that adds the row, so two uploads at once cannot pass them together.
  const added = await env.DB.prepare(
    `INSERT INTO uploads (id, account_id, kind, name, key, content_type, bytes, created_at)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8
     WHERE (SELECT COUNT(*) FROM uploads WHERE account_id = ?2) < ?9
       AND (SELECT COALESCE(SUM(bytes), 0) FROM uploads WHERE account_id = ?2) + ?7 <= ?10`,
  )
    .bind(id, accountId, upload.kind, upload.name, upload.key, sniffed.contentType, upload.bytes, upload.createdAt, UPLOAD_LIMITS.perAccount, UPLOAD_LIMITS.accountBytes)
    .run();
  if (!added.meta.changes) {
    await env.ARTWORK.delete(upload.key);
    throw new AppError(
      "invalid",
      `Your files are full: up to ${UPLOAD_LIMITS.perAccount} files and ${mb(UPLOAD_LIMITS.accountBytes)} in all. Delete one you no longer use, then try again.`,
    );
  }
  return upload;
}

/** Every uploaded file a theme document uses: icons, pictures, the logo and fonts. */
export function uploadKeysIn(doc: ThemeDocument): string[] {
  const keys = [
    doc.banner?.icon,
    doc.popup?.icon,
    doc.logo?.image,
    doc.banner?.font,
    doc.popup?.font,
    ...(doc.ornaments ?? []).map((o) => o.image),
    ...(doc.elements ?? []).map((r) => r.style.font),
  ];
  return [...new Set(keys.filter(isUploadKey))];
}

/**
 * Refuses a theme that uses a file this account did not upload, so one
 * account's design never depends on another account's files.
 */
export async function assertOwnUploads(env: Bindings, accountId: string, doc: ThemeDocument, what = "This design"): Promise<void> {
  const keys = uploadKeysIn(doc);
  if (!keys.length) return;
  const { results } = await env.DB.prepare(`SELECT key FROM uploads WHERE account_id = ? AND key IN (${keys.map(() => "?").join(",")})`)
    .bind(accountId, ...keys)
    .all<{ key: string }>();
  const own = new Set(results.map((r) => r.key));
  const missing = keys.filter((k) => !own.has(k));
  if (missing.length) {
    throw new AppError("invalid", `${what} uses a file that is not in your files. Upload it again, or choose another.`, missing.map((k) => `missing file: ${k}`));
  }
}

/**
 * Deletes a file the account no longer uses. A file used by any of the
 * account's themes or campaigns is kept, so nothing published loses a picture.
 */
/** Returns the deleted file's name. */
export async function deleteUpload(env: Bindings, accountId: string, uploadId: string): Promise<string> {
  const row = await env.DB.prepare("SELECT key, name FROM uploads WHERE id = ? AND account_id = ?").bind(uploadId, accountId).first<{ key: string; name: string }>();
  if (!row) throw notFound("File");
  // Keys are only lower-case letters, digits, "/" and ".", so a plain LIKE finds them in the stored JSON.
  const pattern = `%"${row.key}"%`;
  const used = await env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM themes WHERE account_id = ?1 AND default_settings LIKE ?2)
          + (SELECT COUNT(*) FROM campaigns WHERE site_id IN (SELECT id FROM sites WHERE account_id = ?1) AND settings LIKE ?2)
          + (SELECT COUNT(*) FROM accounts WHERE id = ?1 AND brand_logo = ?3) AS n`,
  )
    .bind(accountId, pattern, row.key)
    .first<{ n: number }>();
  if (used && used.n > 0) {
    throw new AppError("conflict", `This ${isFontKey(row.key) ? "font" : "picture"} is used by ${used.n === 1 ? "a theme, a campaign or your logo for clients" : `${used.n} themes, campaigns or your logo`}. Remove it from them first.`);
  }
  await env.DB.prepare("DELETE FROM uploads WHERE id = ? AND account_id = ?").bind(uploadId, accountId).run();
  await env.ARTWORK.delete(row.key);
  return row.name;
}
