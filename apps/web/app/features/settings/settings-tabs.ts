import { SETTINGS } from "@flump/copy/settings";
import { SECURITY_SECTION_ID } from "./securityPath";

const SETTINGS_TABS = [
  "general",
  "what-you-use",
  "plan",
  "connect-ai",
  "data",
  "household",
] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

/** The tabs that are there for some people only. */
export interface OptionalSettingsTabs {
  /**
   * The settings loader's GET /household succeeded (E34 C3). The web holds no flag of its own, so a
   * 404 or any failure means no tab.
   */
  householdAvailable?: boolean;
  /** The `plus` area is on for this person, so there is a plan to show. */
  planAvailable?: boolean;
}

/** The tabs to show, in order. */
export const settingsTabItems = ({
  householdAvailable = false,
  planAvailable = false,
}: OptionalSettingsTabs = {}): ReadonlyArray<{ value: SettingsTab; label: string }> => [
  { value: "general", label: "General" },
  { value: "what-you-use", label: SETTINGS.whatYouUse },
  ...(planAvailable ? [{ value: "plan" as const, label: SETTINGS.plan }] : []),
  { value: "connect-ai", label: SETTINGS.connectAi },
  { value: "data", label: SETTINGS.data },
  ...(householdAvailable ? [{ value: "household" as const, label: "Household" }] : []),
];

/**
 * Every `?tab=` name that opens a Settings tab, old names included, so existing links and
 * bookmarks keep landing in the right place: `ai_connections` is the AI tab before it was named
 * Connect AI. `profile` and `security` are not here: both are on the Profile page.
 */
const TAB_NAMES = {
  general: "general",
  "what-you-use": "what-you-use",
  plan: "plan",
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
 * The settings tab named by `?tab=`, or null for anything unknown. `household` and `plan` are
 * known only when the tab is available; otherwise they are treated like any unknown name.
 */
export const parseSettingsTab = (
  search: string,
  options: OptionalSettingsTabs = {},
): SettingsTab | null => {
  const tab = settingsTabFromName(new URLSearchParams(search).get("tab"));
  if (tab === "household" && options.householdAvailable !== true) {
    return null;
  }
  if (tab === "plan" && options.planAvailable !== true) {
    return null;
  }
  return tab;
};

/** The tab names Security had on Settings, and before that on Profile. */
const SECURITY_TAB_NAMES: ReadonlySet<string | null> = new Set(["security", "profile_security"]);

/**
 * Where an old link to the Security tab now lives: the section on Profile (the owner, 25 December
 * 2026), with every other query parameter kept. Null for any other link.
 */
export const securityRedirect = (url: URL): string | null => {
  if (!SECURITY_TAB_NAMES.has(url.searchParams.get("tab"))) {
    return null;
  }
  const params = new URLSearchParams(url.searchParams);
  params.delete("tab");
  const search = params.toString();
  return `/app/profile${search ? `?${search}` : ""}#${SECURITY_SECTION_ID}`;
};

/**
 * Where an old `/app/profile?tab=...` link now lives (the Profile and Settings split, December
 * 2026): Security's section, or `/app/settings` with the tab's new name and every other query
 * parameter kept. Null when the link is the Profile page's own (no tab, `tab=profile` or an unknown
 * name).
 */
export const settingsRedirectForProfileUrl = (url: URL): string | null => {
  const security = securityRedirect(url);
  if (security) {
    return security;
  }
  const tab = settingsTabFromName(url.searchParams.get("tab"));
  if (tab === null) {
    return null;
  }
  const params = new URLSearchParams(url.searchParams);
  params.set("tab", tab);
  return `/app/settings?${params.toString()}`;
};
