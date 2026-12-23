import { isUnder } from "./buildNavManifest";
import { ACCOUNTS_ROUTE, PROFILE_ROUTE, SETTINGS_ROUTE } from "./navConfig";
import type { DRAWER_FOOTER_ROUTES } from "./navConfig";

export type FooterRowKey = (typeof DRAWER_FOOTER_ROUTES)[number]["key"];

/** `?tab=` names that open the Connect AI tab of Settings (the old name still works). */
const CONNECT_AI_TABS: ReadonlySet<string | null> = new Set(["connect-ai", "ai_connections"]);

/**
 * Which footer row is the current page: Accounts on any accounts page (the list, an account,
 * net worth history), Calculators under /tools and Money guides under /learn, but for its help page,
 * which has a row of its own. Settings, What you use and Connect AI share `/app/settings`, so the
 * tab decides between them; a plain NavLink would mark them all.
 * Profile has no row of its own: it is reached through Settings, so it marks Settings.
 */
export function currentFooterRow(pathname: string, search: string): FooterRowKey | undefined {
  if (isUnder(pathname, ACCOUNTS_ROUTE)) {
    return "accounts";
  }
  if (isUnder(pathname, "/tools")) {
    return "tools";
  }
  if (isUnder(pathname, "/learn/help")) {
    return "moneyHelp";
  }
  if (isUnder(pathname, "/learn")) {
    return "learn";
  }
  if (isUnder(pathname, PROFILE_ROUTE)) {
    return "settings";
  }
  if (!isUnder(pathname, SETTINGS_ROUTE)) {
    return undefined;
  }
  const tab = new URLSearchParams(search).get("tab");
  if (tab === "what-you-use") {
    return "whatYouUse";
  }
  return CONNECT_AI_TABS.has(tab) ? "connectAi" : "settings";
}
