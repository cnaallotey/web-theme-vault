import { isValidSiteId } from "@theme/shared";

/**
 * Finds the site ID on the script tag:
 * <script async src=".../theme.js" data-site="SITE_ID"></script>
 * `document.currentScript` is set for async classic scripts while they run.
 */
export function readSiteId(script: Element | null): string | null {
  const id = script?.getAttribute("data-site");
  return isValidSiteId(id) ? id : null;
}

/**
 * Entry point. Phase 1 only locates the site ID; rendering arrives in Phase 2.
 * Rule from the spec: on any error the script does nothing and never throws
 * into the host page.
 */
export function boot(doc: Document = document): void {
  try {
    const siteId = readSiteId(doc.currentScript);
    if (!siteId) return;
    // Phase 2: fetch config, check dates, render.
  } catch {
    // Swallow everything: the host site must keep working.
  }
}
