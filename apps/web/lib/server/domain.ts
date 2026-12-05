const LABEL = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
const HOST = new RegExp(`^(?=.{1,253}$)${LABEL}(?:\\.${LABEL})+$`);

/**
 * Turns what an owner types ("https://Shop.Example.com/path", "shop.example.com")
 * into a bare lower-case host name. Returns null for anything that is not a
 * public host name. "localhost" is allowed for local testing.
 */
export function normalizeDomain(input: string): string | null {
  const raw = input.trim().toLowerCase();
  if (!raw || raw.length > 300) return null;
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  const host = url.hostname.replace(/\.$/, "");
  if (host === "localhost") return host;
  if (/^\d+(\.\d+){3}$/.test(host) || host.startsWith("[")) return null; // IP addresses
  return HOST.test(host) ? host : null;
}
