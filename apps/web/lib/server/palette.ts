import { isColor } from "@theme/shared";
import { AppError } from "./errors";
import type { Bindings } from "./types";

/**
 * The account's brand colours, offered next to every colour picker in the
 * theme builder. Read and written only for the signed-in account.
 */

export const PALETTE_MAX = 8;

const parse = (raw: string | null | undefined): string[] => {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(list) ? list.filter(isColor).slice(0, PALETTE_MAX) : [];
  } catch {
    return [];
  }
};

export async function getPalette(env: Bindings, accountId: string): Promise<string[]> {
  const row = await env.DB.prepare("SELECT palette FROM accounts WHERE id = ?").bind(accountId).first<{ palette: string }>();
  return parse(row?.palette);
}

/** Replaces the account's palette. Colours are lower-cased and repeats removed. */
export async function savePalette(env: Bindings, accountId: string, colors: unknown): Promise<string[]> {
  if (!Array.isArray(colors) || colors.length > PALETTE_MAX || !colors.every(isColor)) {
    throw new AppError("invalid", `Brand colours must be up to ${PALETTE_MAX} hex colours like #c62828`);
  }
  const clean = [...new Set(colors.map((c) => c.toLowerCase()))];
  await env.DB.prepare("UPDATE accounts SET palette = ? WHERE id = ?").bind(JSON.stringify(clean), accountId).run();
  return clean;
}
