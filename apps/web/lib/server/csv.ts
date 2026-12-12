/**
 * CSV files for report exports (Dec 12). Every cell is quoted, so commas,
 * quotes and line breaks in names stay inside their cell. A cell that a
 * spreadsheet would run as a formula (starting with =, +, -, @, a tab or a
 * carriage return) gets a leading apostrophe, so a site or theme name can
 * never run anything when the file is opened.
 */

export type Cell = string | number | null | undefined;

export function csvCell(v: Cell): string {
  if (v === null || v === undefined) return '""';
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : '""';
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** Rows joined with CRLF, as RFC 4180 has it, with a byte order mark so Excel reads UTF-8. */
export function toCsv(rows: Cell[][]): string {
  return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** A file name with only safe characters, for the download header. */
export function csvFileName(...parts: string[]): string {
  const name = parts
    .join("-")
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 100);
  return `${name || "report"}.csv`;
}
