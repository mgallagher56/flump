import { PAGE_HELP_KEYS } from "@flump/api-contract";
import type { PageHelpKey } from "@flump/api-contract";

/**
 * The tabs' route files (navItems `routeName`) with a page help: Home is `index`. A Map, so a
 * route named like an object's own property (`constructor`) finds nothing.
 */
const TAB_HELP: ReadonlyMap<string, PageHelpKey> = new Map<string, PageHelpKey>([
  ["index", "home"],
  ["accounts", "accounts"],
  ["budget", "budget"],
  ["pay", "pay"],
  ["tax", "tax"],
  ["savings", "savings"],
  ["pension", "pension"],
  ["retirement", "retirement"],
  ["debt", "debt"],
  ["mortgage", "mortgage"],
  ["invoicing", "invoicing"],
]);

/** More's page keys (`page/[key]`) whose key is not the help's: Take-home pay is Pay's page. */
const PAGE_KEY_HELP: ReadonlyMap<string, PageHelpKey> = new Map<string, PageHelpKey>([
  ["takeHome", "pay"],
]);

const isPageHelpKey = (key: string): key is PageHelpKey =>
  (PAGE_HELP_KEYS as ReadonlyArray<string>).includes(key);

/**
 * The "How this page works" a signed-in route shows in its header (web's `PageHelp` on every
 * main page with help copy): `name` is the route's name in its navigator (a tab's file, or
 * `page/[key]` stacked over the tabs), `key` a More page's key. None on any other route (Settings,
 * an account, Mortgage estimates, set-up).
 */
export function pageHelpFor(name: string, key?: string): PageHelpKey | undefined {
  const tab = TAB_HELP.get(name);
  if (tab !== undefined) {
    return tab;
  }
  if (name === "page/[key]" && key !== undefined) {
    return PAGE_KEY_HELP.get(key) ?? (isPageHelpKey(key) ? key : undefined);
  }
  return undefined;
}
