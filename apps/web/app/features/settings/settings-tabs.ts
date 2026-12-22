import { SETTINGS } from "@flump/copy/settings";
const SETTINGS_TABS = ["general", "security", "connect-ai", "data", "household"] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

const BASE_TAB_ITEMS: ReadonlyArray<{ value: SettingsTab; label: string }> = [
  { value: "general", label: "General" },
  { value: "security", label: SETTINGS.security },
  { value: "connect-ai", label: SETTINGS.connectAi },
  { value: "data", label: SETTINGS.data },
];

/**
 * The tabs to show. Household (E34 C3) is added only when the settings loader's GET /household
 * succeeded; the web holds no flag of its own, so a 404 or any failure means no tab.
 */
export const settingsTabItems = (
  householdAvailable: boolean,
): ReadonlyArray<{ value: SettingsTab; label: string }> =>
  householdAvailable
    ? [...BASE_TAB_ITEMS, { value: "household", label: "Household" }]
    : BASE_TAB_ITEMS;

/**
 * Every `?tab=` name that opens a Settings tab, old names included, so existing links and
 * bookmarks keep landing in the right place: `ai_connections` (the AI tab before it was named
 * Connect AI) and `profile_security` (the old "Profile and security" tab, whose sign-in part is
 * Security). `profile` is not here: it names the Profile page.
 */
const TAB_NAMES = {
  general: "general",
  security: "security",
  profile_security: "security",
  "connect-ai": "connect-ai",
  ai_connections: "connect-ai",
  data: "data",
  household: "household",
} as const satisfies Readonly<Record<string, SettingsTab>>;

const isTabName = (name: string): name is keyof typeof TAB_NAMES => Object.hasOwn(TAB_NAMES, name);

/** The Settings tab a `?tab=` name means, whether or not that tab is shown; null for any other. */
const settingsTabFromName = (name: string | null): SettingsTab | null =>
  name !== null && isTabName(name) ? TAB_NAMES[name] : null;

/**
 * The settings tab named by `?tab=`, or null for anything unknown. `household` is known only when
 * the tab is available; otherwise it is treated like any unknown name.
 */
export const parseSettingsTab = (
  search: string,
  options: { householdAvailable?: boolean } = {},
): SettingsTab | null => {
  const tab = settingsTabFromName(new URLSearchParams(search).get("tab"));
  if (tab === "household" && options.householdAvailable !== true) {
    return null;
  }
  return tab;
};

/**
 * Where an old `/app/profile?tab=...` link now lives (the Profile and Settings split, December
 * 2026): `/app/settings` with the tab's new name and every other query parameter kept. Null when
 * the link is the Profile page's own (no tab, `tab=profile` or an unknown name).
 */
export const settingsRedirectForProfileUrl = (url: URL): string | null => {
  const tab = settingsTabFromName(url.searchParams.get("tab"));
  if (tab === null) {
    return null;
  }
  const params = new URLSearchParams(url.searchParams);
  params.set("tab", tab);
  return `/app/settings?${params.toString()}`;
};
