const pad = (n: number) => String(n).padStart(2, "0");

/** "12d 04h 05m 09s", or "04h 05m 09s" in the last day. Never negative. */
export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const time = `${pad(h)}h ${pad(m)}m ${pad(s)}s`;
  return d > 0 ? `${d}d ${time}` : time;
}
