/**
 * Navigation words (E12 S4, plan 9.7). Page names come from `src/navigation/navItems.ts`, which
 * mirrors web's locale strings; these are the words only the app needs. Plain en-GB per
 * docs/copy/COPY-GUIDE.md: say what is here today and where the rest is, never a promise or a date.
 */

/** The tab bar's name for screen readers, as web's bottom bar `nav` label (`AppBottomBar`). */
export const TAB_BAR_LABEL = "Main navigation";

/** Read after a tab's name: its place in the bar. */
export const tabPosition = (position: number, count: number) => `${position} of ${count}`;

/** The header's menu button: it opens the More tab, so it says so (web's opens a drawer). */
export const OPEN_MENU = "Open More";

/** A stacked page's header button. */
export const BACK = "Back";

/**
 * A page whose own slice is not built yet. The header names the page, so the sentence does not,
 * and reads the same for "Pension" and "Cards and loans".
 */
export const COMING_SOON_BODY =
  "This page is not in the app yet. You can use it on the Flump website.";

export const comingSoonAction = (page: string) => `Open ${page} on the website`;

/** The tag on a page the person chose whose area is not open to them yet (web's "comingSoon"). */
export const COMING_SOON_TAG = "Coming soon";

/** Heading of a page whose area is not open yet, as web's not-found state says it. */
export const areaComingSoonHeading = (area: string) => `${area} is coming soon`;

/** Web's `comingSoonCopy` body, word for word. */
export const AREA_COMING_SOON_BODY =
  "We are opening Flump one area at a time, so each one is checked properly before it opens. This one is not open to you yet. Your other pages work as normal.";

/** Web's `UK_ONLY_COPY`: a page in an area that works from UK rules, for a person elsewhere. */
export const UK_ONLY_PAGE = {
  heading: "This page is only for the UK",
  body: "It works from UK rules, so it is not open in your country. Your other pages work as normal.",
} as const;

/** Any website button when this build has no web app address: where it really goes. */
export const OPEN_FLUMP_WEBSITE = "Open the Flump website";

/**
 * Such a button's accessible name: where it really goes, then what it was for, so a screen reader
 * hears both ("Open the Flump website. See your mortgage on the website."). The name, not a hint:
 * Android exposes no hint on these (device re-check, 27 Nov 2026). Nothing when the button opens
 * the page itself, which keeps its own words as its name.
 */
export const websiteButtonName = (link: { exact: boolean }, intended: string): string | undefined =>
  link.exact ? undefined : `${OPEN_FLUMP_WEBSITE}. ${intended}.`;

/**
 * More's last group: Accounts, Settings, Connect AI, Calculators and Sign out (web's drawer has no
 * heading). Accounts joined it on 12 Dec 2026 (owner): the data every area reads, not an area.
 */
export const MORE_SETTINGS_HEADING = "Accounts, settings and tools";

/** A link to a page the app does not know (an old or mistyped `flump://` link). */
export const PAGE_NOT_FOUND_HEADING = "We could not find that page";
/** A `flump://page/...` link whose page is not in the More list. */
export const PAGE_NOT_FOUND_BODY = "The link may be old. Go to More to find what you need.";
export const GO_TO_MORE = "Go to More";
/** Any other link the app does not know. */
export const LINK_NOT_FOUND_BODY = "The link may be old or mistyped.";
export const GO_TO_HOME = "Go to Home";
/** An unknown signed-out calculator slug (E12 S17). */
export const CALCULATOR_NOT_FOUND_BODY =
  "The link may be old. Go to calculators to find what you need.";
export const GO_TO_CALCULATORS = "Go to calculators";

/** More's row that opens the Send feedback form, as web's avatar menu and footer say it. */
export const SEND_FEEDBACK = "Send feedback";

/** The line under Sign out naming this build, so feedback and support can say which one. */
export const appVersionLine = (version: string) => `Version ${version}`;

/** The plus above the tab bar and its menu (Marc, 10 Dec 2026 build spec): web's words. */
export const QUICK_ACTIONS_MENU = {
  button: "Quick actions",
  title: "Quick actions",
  onThisPage: "On this page",
  yours: "Your quick actions",
  choose: "Choose quick actions",
  close: "Close",
} as const;

/** The tablet sidebar (tablet plan, piece 2): its Add opens the plus's menu (`QUICK_ACTIONS_MENU`). */
export const SIDEBAR = { add: "Add" } as const;
