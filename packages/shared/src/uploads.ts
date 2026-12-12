/**
 * Files owners upload: pictures (banner and popup icons, their own ornaments,
 * holiday logos) and fonts (changed Dec 7). Stored in R2 under u/, one random
 * name per file, and served by the Delivery Worker like the built-in artwork.
 */

export const UPLOAD_LIMITS = {
  /** Bytes per picture. */
  imageBytes: 1024 * 1024,
  /** Bytes per font file. */
  fontBytes: 1024 * 1024,
  /** Files per account. */
  perAccount: 40,
  /** Bytes per account, all files together. */
  accountBytes: 20 * 1024 * 1024,
  /** Characters in a file's display name. */
  name: 60,
} as const;

export type UploadKind = "image" | "font";

const IMAGE_KEY = /^u\/[a-z0-9]{8,40}\.(?:png|jpg|webp|gif|svg)$/;
/** An uploaded picture's key, like u/k3j2h5g4f6d7s8a9.png. Fonts: see isFontKey. */
export const isUploadImageKey = (x: unknown): x is string => typeof x === "string" && IMAGE_KEY.test(x);
/** Any key in the upload area, picture or font. */
export const isUploadKey = (x: unknown): x is string => typeof x === "string" && x.startsWith("u/");

export interface Sniffed {
  kind: UploadKind;
  /** The extension the file is stored under, from its contents, never its name. */
  ext: "png" | "jpg" | "webp" | "gif" | "svg" | "woff2" | "woff" | "ttf" | "otf";
  contentType: string;
}

const starts = (b: Uint8Array, sig: (number | null)[], at = 0) => sig.every((v, i) => v === null || b[at + i] === v);
const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0));

/**
 * What a file really is, from its first bytes. Anything not on the list is
 * refused, whatever its name or the type the browser claims.
 */
export function sniffUpload(b: Uint8Array): Sniffed | null {
  if (starts(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { kind: "image", ext: "png", contentType: "image/png" };
  if (starts(b, [0xff, 0xd8, 0xff])) return { kind: "image", ext: "jpg", contentType: "image/jpeg" };
  if (starts(b, ascii("GIF87a")) || starts(b, ascii("GIF89a"))) return { kind: "image", ext: "gif", contentType: "image/gif" };
  if (starts(b, ascii("RIFF")) && starts(b, ascii("WEBP"), 8)) return { kind: "image", ext: "webp", contentType: "image/webp" };
  if (starts(b, ascii("wOF2"))) return { kind: "font", ext: "woff2", contentType: "font/woff2" };
  if (starts(b, ascii("wOFF"))) return { kind: "font", ext: "woff", contentType: "font/woff" };
  if (starts(b, [0x00, 0x01, 0x00, 0x00]) || starts(b, ascii("true"))) return { kind: "font", ext: "ttf", contentType: "font/ttf" };
  if (starts(b, ascii("OTTO"))) return { kind: "font", ext: "otf", contentType: "font/otf" };
  if (isSvg(b)) return { kind: "image", ext: "svg", contentType: "image/svg+xml" };
  return null;
}

/**
 * An SVG: UTF-8 text whose first element is <svg>. It is only ever shown as a
 * picture (<img> or a CSS background), and the Delivery Worker serves it with a
 * sandboxing Content-Security-Policy, so script inside it never runs.
 */
function isSvg(b: Uint8Array): boolean {
  let text: string;
  try {
    // stream: a character cut at the 2048-byte mark is not an error.
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(b.subarray(0, 2048), { stream: true });
  } catch {
    return false;
  }
  const rest = text
    .replace(/^﻿/, "")
    .replace(/^\s*<\?xml[^>]*\?>/, "")
    .replace(/^(\s*<!--[\s\S]*?-->|\s*<!DOCTYPE[^>]*>)*/i, "")
    .trimStart();
  return /^<svg[\s/>]/i.test(rest);
}

/** A display name from the uploaded file's name: printable, without its extension, trimmed. */
export function uploadName(fileName: string): string {
  const base = fileName.replace(/\.[A-Za-z0-9]{1,5}$/, "").replace(/[^\p{L}\p{N} ._()-]+/gu, " ").replace(/\s+/g, " ").trim();
  return (base || "Untitled").slice(0, UPLOAD_LIMITS.name);
}
