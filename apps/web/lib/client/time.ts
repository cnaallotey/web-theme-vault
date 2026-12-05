/** Converts between a UTC instant and the value of an <input type="datetime-local"> in the owner's time zone. */
const pad = (n: number) => String(n).padStart(2, "0");

export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "2026-12-01T00:00" typed in the owner's time zone -> "2026-11-30T23:00:00.000Z" (for UTC+1). */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value); // no zone suffix: parsed as local time
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function timeZoneName(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return "your time zone";
  }
}

export function formatLocal(iso: string | null): string {
  if (!iso) return "not set";
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}
