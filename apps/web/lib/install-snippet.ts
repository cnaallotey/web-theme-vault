/** The one line a site adds to load the script (the site page and the developer docs use the same one, Dec 12). */
export function installSnippet(deliveryOrigin: string, siteId: string): string {
  return `<script async src="${deliveryOrigin}/theme.js" data-site="${siteId}"></script>`;
}
