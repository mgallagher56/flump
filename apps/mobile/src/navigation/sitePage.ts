/**
 * A page of the marketing site as the app opens it. The mark tells the site it was opened from the
 * app, so it leaves out its menus, which lead to prices: both stores refuse an app whose links lead
 * to another way to pay (`APP_VIEW_PARAM` in the site's `appView.ts`, whose test holds the two to
 * each other).
 */
const APP_VIEW_QUERY = "app=1";

export function sitePage(marketingOrigin: string, path: string): string {
  const [page = "", hash] = path.split("#");
  return `${marketingOrigin.replace(/\/+$/, "")}${page}?${APP_VIEW_QUERY}${hash ? `#${hash}` : ""}`;
}
