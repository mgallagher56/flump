/**
 * The app's navigation, mirrored from web's `navConfig.ts` (E12 S4, plan 9.7): the tab bar is web's
 * `BOTTOM_BAR_TABS` plus More, and More is web's All features grid: `AUTH_NAV_ROUTES`' groups,
 * filtered by the pages the person has switched on (`pageSwitches.ts`, E12 S9), and
 * `MENU_FOOTER_ROUTES`, with Profile and Settings, which web leaves to its profile menu.
 * Plain data with no imports, so web's Vitest suite reads it:
 * `apps/web/app/components/navigation/mobileNavParity.test.tsx` fails when the two drift. Labels
 * are web's English locale strings.
 */

/**
 * A stamp glyph the app draws, by its source file's name in `packages/icons/svg` (lucide's kebab
 * name). `Icon` draws it from `@flump/icons/native` (M3); web's `mobileNavParity.test.tsx` checks
 * each tab and More row names the same glyph web's navigation uses.
 */
export type StampIconName =
  | "house"
  | "scale"
  | "wallet"
  | "calculator"
  | "banknote"
  | "ellipsis"
  | "piggy-bank"
  | "coins"
  | "briefcase"
  | "trending-down"
  | "trending-up"
  | "building-2"
  | "settings"
  | "sliders-horizontal"
  | "user-plus"
  | "bot"
  | "log-out"
  | "menu"
  | "file-text"
  | "monitor"
  | "sun"
  | "moon"
  | "info"
  | "circle-dashed"
  | "credit-card"
  | "eye-off"
  | "chart-line"
  | "chart-pie"
  | "layout-grid"
  | "arrow-up-down"
  | "shield-check"
  | "hand-coins"
  | "users"
  | "landmark"
  | "history"
  | "zap"
  | "folder"
  | "clipboard-list"
  | "clipboard-copy"
  | "inbox"
  | "pause"
  | "play"
  | "layers"
  | "graduation-cap"
  | "pound-sterling"
  | "percent"
  | "circle-check"
  | "circle"
  | "plus"
  | "user-round"
  | "receipt"
  | "calendar"
  | "grip-vertical"
  | "move-horizontal"
  | "calendar-check"
  | "calendar-days"
  | "rotate-ccw"
  | "pencil"
  | "trash-2"
  | "lightbulb"
  | "list-checks"
  | "sprout"
  | "key-round"
  | "download"
  | "table-2"
  | "braces"
  | "laptop"
  | "copy"
  | "clock"
  | "wallet-cards";

/**
 * A direction glyph (spec 3.5) or the close mark: these stay lucide's line shapes, as on web
 * (`directionShapes.ts`).
 */
export type DirectionIconName =
  | "chevron-right"
  | "chevron-left"
  | "arrow-up"
  | "arrow-down"
  | "arrow-right"
  | "chevron-up"
  | "chevron-down"
  | "check"
  | "x"
  | "minus"
  | "search";

/** Any glyph the app draws. */
export type IconName = StampIconName | DirectionIconName;

export interface TabItem {
  /** Web's key. */
  readonly key: string;
  readonly label: string;
  readonly icon: IconName;
  /** The route file under `app/(app)/(tabs)/`. */
  readonly routeName: string;
  /** The same page on the website; More has none (web's More opens the drawer). */
  readonly webRoute?: string;
}

/**
 * The tabs a person can put between Home and More (owner decision, 9 Dec 2026), by phone tab key,
 * with web's short labels ("Income", "Tax", "Debt") and icons.
 */
export const PHONE_TAB_ITEMS = {
  accounts: {
    key: "accounts",
    label: "Accounts",
    icon: "scale",
    routeName: "accounts",
    webRoute: "/app/accounts",
  },
  budget: {
    key: "budget",
    label: "Budget",
    icon: "wallet",
    routeName: "budget",
    webRoute: "/app/budget",
  },
  takeHome: {
    key: "taxAndPay",
    label: "Income",
    // Not web's calculator: Calculators in More has that one (device check, 26 November 2026).
    // web's mobileNavParity test names this as its one icon exception.
    icon: "banknote",
    routeName: "pay",
    webRoute: "/app/take-home",
  },
  tax: {
    key: "tax",
    label: "Tax",
    icon: "file-text",
    routeName: "tax",
    webRoute: "/app/self-assessment",
  },
  savings: {
    key: "savings",
    label: "Savings",
    icon: "piggy-bank",
    routeName: "savings",
    webRoute: "/app/savings",
  },
  pension: {
    key: "pension",
    label: "Pension",
    icon: "coins",
    routeName: "pension",
    webRoute: "/app/pension",
  },
  retirement: {
    key: "retirement",
    label: "Retirement",
    icon: "briefcase",
    routeName: "retirement",
    webRoute: "/app/retirement",
  },
  debt: {
    key: "debt",
    label: "Debt",
    icon: "trending-down",
    routeName: "debt",
    webRoute: "/app/debt",
  },
  mortgage: {
    key: "mortgage",
    label: "Mortgage",
    icon: "building-2",
    routeName: "mortgage",
    webRoute: "/app/mortgage",
  },
  invoicing: {
    key: "invoicing",
    label: "Work log",
    icon: "clipboard-list",
    routeName: "invoicing",
    webRoute: "/app/invoicing",
  },
} as const satisfies Record<string, TabItem>;

export const HOME_TAB_ITEM: TabItem = {
  key: "home",
  label: "Home",
  icon: "house",
  routeName: "index",
  webRoute: "/",
};

export const MORE_TAB_ITEM: TabItem = {
  key: "more",
  label: "More",
  icon: "ellipsis",
  routeName: "more",
};

export const TABS = [
  HOME_TAB_ITEM,
  PHONE_TAB_ITEMS.budget,
  PHONE_TAB_ITEMS.takeHome,
  PHONE_TAB_ITEMS.savings,
  MORE_TAB_ITEM,
] as const satisfies ReadonlyArray<TabItem>;

export interface MorePage {
  /** Web's key, and the deep link `flump://page/<key>`. */
  readonly key: string;
  readonly label: string;
  readonly icon: IconName;
  readonly webRoute: string;
  /** Shown whatever the person has switched off (web's `alwaysOn`): Take-home pay. */
  readonly alwaysOn?: boolean;
  readonly switchKey?: string;
  /**
   * Left out of More until its area is known to be open to the person (web's `onlyOnceOpen`): an
   * area nobody chose. Unknown flags leave it out, where they list any other page.
   */
  readonly onlyOnceOpen?: boolean;
}

export interface MoreGroup {
  readonly key: string;
  readonly label: string;
  /** The group's icon, which a group left with one page keeps when `collapseTo` is "group". */
  readonly icon: IconName;
  /**
   * Web's `collapseTo`: a group left with one page becomes a row for that page under the group's
   * name ("group"), or under the page's own name (unset).
   */
  readonly collapseTo?: "group";
  readonly pages: ReadonlyArray<MorePage>;
}

/**
 * Web's areas (`AUTH_NAV_ROUTES`), every page included. Accounts is a row of its own, not an area.
 * `pageSwitches.ts` drops the pages the person has switched off.
 */
export const MORE_GROUPS = [
  {
    key: "budget",
    label: "Budget",
    icon: "wallet",
    pages: [
      { key: "budget", label: "Budget", icon: "wallet", webRoute: "/app/budget" },
      {
        key: "yearPlan",
        label: "Year plan",
        icon: "calendar-days",
        webRoute: "/app/year-plan",
        switchKey: "budget",
        onlyOnceOpen: true,
      },
      {
        key: "plans",
        label: "Plan a change",
        icon: "sliders-horizontal",
        webRoute: "/app/plan-a-change",
        switchKey: "budget",
        onlyOnceOpen: true,
      },
      {
        key: "splitCosts",
        label: "Group expenses",
        icon: "users",
        webRoute: "/app/split-costs",
        onlyOnceOpen: true,
      },
    ],
  },
  {
    key: "taxAndPay",
    label: "Income",
    icon: "banknote",
    collapseTo: "group",
    pages: [
      {
        key: "takeHome",
        label: "Income",
        icon: "banknote",
        webRoute: "/app/take-home",
        alwaysOn: true,
      },
      {
        key: "tax",
        label: "Self Assessment",
        icon: "file-text",
        webRoute: "/app/self-assessment",
      },
      {
        key: "invoicing",
        label: "Work log and invoicing",
        icon: "clipboard-list",
        webRoute: "/app/invoicing",
      },
      {
        key: "business",
        label: "Business",
        icon: "receipt",
        webRoute: "/app/business",
        onlyOnceOpen: true,
      },
    ],
  },
  {
    key: "savingsAndPension",
    label: "Savings and retirement",
    icon: "piggy-bank",
    pages: [
      { key: "savings", label: "Savings", icon: "piggy-bank", webRoute: "/app/savings" },
      { key: "pension", label: "Pension", icon: "coins", webRoute: "/app/pension" },
      { key: "retirement", label: "Retirement", icon: "briefcase", webRoute: "/app/retirement" },
    ],
  },
  {
    key: "borrowing",
    label: "Debt and borrowing",
    icon: "trending-down",
    collapseTo: "group",
    pages: [
      { key: "debt", label: "Cards and loans", icon: "trending-down", webRoute: "/app/debt" },
      { key: "mortgage", label: "Mortgage", icon: "building-2", webRoute: "/app/mortgage" },
    ],
  },
] as const satisfies ReadonlyArray<MoreGroup>;

/**
 * The rows under the groups: web's `MENU_FOOTER_ROUTES`. Sign out follows them. Accounts is the
 * first: the data every area reads, not an area of its own (owner decision, 12 Dec 2026).
 */
export const MORE_FOOTER = [
  { key: "accounts", label: "Accounts", icon: "scale", webRoute: "/app/accounts" },
  { key: "tools", label: "Calculators", icon: "calculator", webRoute: "/tools" },
  { key: "learn", label: "Money guides", icon: "lightbulb", webRoute: "/learn" },
  {
    key: "moneyHelp",
    label: "Where to get help with money",
    icon: "landmark",
    webRoute: "/learn/help",
  },
  { key: "settings", label: "Settings", icon: "settings", webRoute: "/app/profile" },
] as const satisfies ReadonlyArray<MorePage>;

/** The footer rows the sidebar folds together as "Tools and guides", as web's menu does. */
export const TOOLS_AND_GUIDES: {
  readonly key: string;
  readonly label: string;
  readonly icon: IconName;
  readonly pageKeys: ReadonlySet<string>;
} = {
  key: "toolsAndGuides",
  label: "Tools and guides",
  icon: "calculator",
  pageKeys: new Set(["tools", "learn", "moneyHelp"]),
};

/** More's own groups in its grid, beside the areas and the tools: web's locale strings. */
export const FEATURE_GROUP_LABELS = {
  everyday: { key: "everyday", label: "Everyday" },
  yourAccount: { key: "yourAccount", label: "Your account" },
} as const;

/** The person's own page, in More's grid. The tablet sidebar has a row for it with their name. */
export const PROFILE_PAGE = {
  key: "profile",
  label: "Profile",
  icon: "user-round",
  webRoute: "/app/profile",
} as const satisfies MorePage;

/**
 * Pages opened from Settings, with no row in a menu (owner, 23 Dec 2026: the menu was too busy).
 * Their `flump://page/<key>` links still open them.
 */
export const SETTINGS_PAGES = [
  {
    key: "whatYouUse",
    label: "Add or remove features",
    icon: "sliders-horizontal",
    webRoute: "/app/settings?tab=what-you-use",
  },
  {
    key: "connectAi",
    label: "Connect AI",
    icon: "bot",
    webRoute: "/app/profile?tab=ai_connections",
  },
] as const satisfies ReadonlyArray<MorePage>;

/**
 * The footer rows web's drawer does not have (E12 Imports PR 2b): the phone's own "Imports", the
 * list of what an AI connection staged, reviewed and saved here instead of on the website. Kept
 * out of `MORE_FOOTER`, which web's `mobileNavParity.test.tsx` pins to `MENU_FOOTER_ROUTES`;
 * `moreFooterEntries` lists it after them. Its page, `flump://page/imports`, opens `flump://imports`.
 */
export const MORE_APP_ONLY_FOOTER = [
  { key: "imports", label: "Imports", icon: "list-checks", webRoute: "/app/imports" },
] as const satisfies ReadonlyArray<MorePage>;

/**
 * Web's "Mortgage estimates" (E12 S22, ruling 7): the app's own at `flump://page/mortgage-estimates`.
 * More's grid lists it, as web's All features does; the tablet sidebar does not yet, and marks
 * Mortgage there. Mortgage's "Mortgage estimates" and Savings' "See mortgage estimates" open it too.
 */
export const MORTGAGE_ESTIMATES_KEY = "mortgage-estimates";

/** The same page in its area's row of pages (`areaPagesFor`), where web lists it after Mortgage. */
export const MORTGAGE_ESTIMATES_PAGE: MorePage = {
  key: MORTGAGE_ESTIMATES_KEY,
  label: "Mortgage estimates",
  icon: "hand-coins",
  webRoute: "/app/mortgage-estimates",
  alwaysOn: true,
};

/** A business's own bar, in place of the person's (owner, 24 Dec 2026): web's `BUSINESS_BAR_TABS`, then More. */
export const BUSINESS_TABS = [
  {
    key: "home",
    label: "Home",
    icon: "house",
    routeName: "index",
    webRoute: "/app/business",
  },
  {
    key: "costs",
    label: "Costs",
    icon: "briefcase",
    routeName: "costs",
    webRoute: "/app/business/costs",
  },
  {
    key: "payments",
    label: "Payments",
    icon: "receipt",
    routeName: "payments",
    webRoute: "/app/business/payments",
  },
  { key: "more", label: "More", icon: "ellipsis", routeName: "more" },
] as const satisfies ReadonlyArray<TabItem>;

export const BUSINESS_PAGES = [
  {
    key: "money-in",
    label: "Money in",
    icon: "coins",
    webRoute: "/app/business/money-in",
  },
  {
    key: "dates",
    label: "Dates",
    icon: "calendar-days",
    webRoute: "/app/business/dates",
  },
  {
    key: "people",
    label: "People",
    icon: "users",
    webRoute: "/app/business/people",
  },
] as const satisfies ReadonlyArray<MorePage>;

/** Every page the More grid and Settings open. */
const MORE_PAGES: ReadonlyArray<MorePage> = [
  ...MORE_GROUPS.flatMap((group): ReadonlyArray<MorePage> => group.pages),
  ...MORE_FOOTER,
  ...MORE_APP_ONLY_FOOTER,
  ...SETTINGS_PAGES,
];

export const findMorePage = (key: string): MorePage | undefined =>
  MORE_PAGES.find((page) => page.key === key);
