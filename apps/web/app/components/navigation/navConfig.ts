import {
  areaOfKey,
  DEFAULT_PHONE_TABS,
  featureAllowedInCountry,
  isEnabledKey,
  isPageEnabled,
  resolvePhoneTabs,
  usesUkRules,
} from "@flump/api-contract";
import type { EnabledKey, FeatureKey, PhoneTabKey } from "@flump/api-contract";
import {
  Banknote,
  Bot,
  Briefcase,
  Building2,
  Calculator,
  CalendarDays,
  ClipboardList,
  Coins,
  FileText,
  HandCoins,
  House,
  Landmark,
  Lightbulb,
  PiggyBank,
  Receipt,
  Scale,
  Settings,
  SlidersHorizontal,
  TrendingDown,
  Users,
  Wallet,
} from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import { isFeatureOn } from "~/utils/rollout";
import type { RolloutFeatures } from "~/utils/rollout";

export interface NavRouteItem {
  key: string;
  route?: string;
  icon?: IconComponent;
  /** Not a switchable module: always shown (e.g. Take-home pay), while its `feature` is on. */
  alwaysOn?: boolean;
  switchKey?: EnabledKey;
  /**
   * The rollout flag of an item that is not a page or a switch (those are in the contract's list,
   * `areaOfKey`). While the area is off for the person, the item is left out.
   */
  feature?: FeatureKey;
  /**
   * Left out of the menus until its area is open to the person, never marked "Coming soon": for an
   * area nobody chose, so there is nothing of theirs to keep in place. Unknown flags leave it out.
   */
  onlyOnceOpen?: boolean;
  /** Translation key for the visible label when it differs from `key` (which stays the module key). */
  label?: string;
  /** When a group collapses to one link: keep the group's label ("group") or the page's ("child"). */
  collapseTo?: "group" | "child";
  /**
   * Set by `filterNavRoutes`: the person chose this page but its area is not open to them yet
   * (rollout flags), so menus list it marked "Coming soon" and its page says so (owner choice,
   * 16 December 2026).
   */
  comingSoon?: boolean;
  /** Marked "Flump Plus": only in an example, while Plus is open to everyone. */
  plusTag?: boolean;
  children?: Array<NavRouteItem>;
}

/** The Profile page: your details, age and pay and tax basis. */
export const PROFILE_ROUTE = "/app/profile";

/** The Settings page: General, What you use, Security, Connect AI, Data and Household tabs. */
export const SETTINGS_ROUTE = "/app/settings";

/** Where "Connect AI" lands: the Connect AI tab of the settings page. */
export const CONNECT_AI_ROUTE = "/app/settings?tab=connect-ai";

/** Connect AI in an example, where Settings is closed. */
const EXAMPLE_CONNECT_AI_ROUTE = "/app/connect-ai";

/** An example's own row in the menus, in place of Settings and Profile. */
export function exampleAccountRows(features: RolloutFeatures): Array<NavRouteItem> {
  return features?.includes("connectAi")
    ? [
        {
          key: "connectAi",
          route: EXAMPLE_CONNECT_AI_ROUTE,
          icon: Bot,
          plusTag: features.includes("plus"),
        },
      ]
    : [];
}

/** The changes an AI app prepared, each waiting for a review. */
export const IMPORTS_ROUTE = "/app/imports";

/** Your accounts: the balances every area draws on, reached from Home, the header and the drawer. */
export const ACCOUNTS_ROUTE = "/app/accounts";
/** The accounts list's action, which saves every account form: for areas that add in place. */
export const ACCOUNTS_ACTION = `${ACCOUNTS_ROUTE}?index`;

/**
 * The rows under the pages in the app's menu, signed in: Your accounts (shared data, not an area,
 * owner decision 12 December 2026); Calculators, Money guides and Where to get help with money,
 * together as "Tools and guides"; and Settings, which holds Add or remove features and Connect AI
 * (owner, 23 December 2026: the menu was too busy). The key names the row for `currentMenuRow`; the
 * label is the locale key. The mobile app's `MORE_FOOTER` mirrors these (mobileNavParity.test.tsx).
 */
export const MENU_FOOTER_ROUTES = [
  { key: "accounts", route: ACCOUNTS_ROUTE, icon: Scale, feature: "accountsList" },
  { key: "tools", label: "calculators", route: "/tools", icon: Calculator, feature: "calculators" },
  { key: "learn", label: "moneyGuides", route: "/learn", icon: Lightbulb },
  { key: "moneyHelp", label: "moneyHelp", route: "/learn/help", icon: Landmark },
  { key: "settings", route: SETTINGS_ROUTE, icon: Settings },
] as const satisfies ReadonlyArray<NavRouteItem & { route: string; icon: IconComponent }>;

export type MenuFooterKey = (typeof MENU_FOOTER_ROUTES)[number]["key"];

/** The footer rows that make up the menu's "Tools and guides" group. */
const TOOLS_AND_GUIDES: ReadonlySet<MenuFooterKey> = new Set(["tools", "learn", "moneyHelp"]);

/**
 * Whether a row under the pages (the drawer's rows) is for this person's country.
 * Calculators work from UK rules. Money guides and Where to get help with money have no
 * rollout flag; they too are written for the UK.
 */
export function isMenuRowInCountry(
  row: { readonly key: string; readonly feature?: FeatureKey },
  country: string | null | undefined,
): boolean {
  if (row.key === "learn" || row.key === "moneyHelp") {
    return usesUkRules(country);
  }
  return row.feature === undefined || featureAllowedInCountry(row.feature, country);
}

export const menuFooterRows = (
  features: RolloutFeatures,
  country: string | null | undefined,
): Array<NavRouteItem> =>
  MENU_FOOTER_ROUTES.flatMap((row) =>
    isMenuRowInCountry(row, country)
      ? [{ ...row, comingSoon: "feature" in row && !isFeatureOn(features, row.feature) }]
      : [],
  );

export const isToolOrGuide = (row: NavRouteItem): boolean =>
  (TOOLS_AND_GUIDES as ReadonlySet<string>).has(row.key);

export const HOME_NAV_ROUTE: NavRouteItem = { key: "home", route: "/", icon: House };

/**
 * The whole menu for somebody with no account, in the header and the drawer: Home and the pages
 * that need no sign-in, so a visitor to any of them, or to a shared expense group, can look round
 * (owner, 23 Dec 2026).
 */
export const SIGNED_OUT_NAV_ROUTES: Array<NavRouteItem> = [
  HOME_NAV_ROUTE,
  { key: "tools", label: "calculators", route: "/tools", icon: Calculator },
  { key: "learn", label: "moneyGuides", route: "/learn", icon: Lightbulb },
];

/**
 * Signed-in navigation: the single source for the desktop header and the mobile drawer (IA review
 * T-IA-5). Order: Budget, Income, Savings and retirement, Debt and borrowing. Accounts is not listed: it
 * is the data every area reads and writes, so it is reached from Home, the header's Accounts link
 * and the drawer's footer rows (owner decision, 12 December 2026). Forecast is not
 * listed (it redirects to Savings) and Self Assessment is opt-in, so it only appears when enabled.
 * A group left with one visible page collapses to a direct link (see `filterNavRoutes`). Debt and
 * borrowing never collapses: Mortgage estimates is always on.
 */
export const AUTH_NAV_ROUTES: Array<NavRouteItem> = [
  {
    key: "budget",
    icon: Wallet,
    children: [
      { key: "budget", route: "/app/budget", icon: Wallet },
      {
        key: "yearPlan",
        route: "/app/year-plan",
        icon: CalendarDays,
        switchKey: "budget",
        feature: "yearPlan",
        onlyOnceOpen: true,
      },
      {
        key: "plans",
        route: "/app/plan-a-change",
        icon: SlidersHorizontal,
        feature: "plans",
        switchKey: "budget",
        onlyOnceOpen: true,
      },
      {
        key: "splitCosts",
        route: "/app/split-costs",
        icon: Users,
        onlyOnceOpen: true,
      },
    ],
  },
  {
    key: "taxAndPay",
    icon: Banknote,
    collapseTo: "group",
    children: [
      {
        key: "takeHome",
        route: "/app/take-home",
        icon: Banknote,
        alwaysOn: true,
        feature: "pay",
      },
      {
        key: "tax",
        label: "selfAssessment",
        route: "/app/self-assessment",
        icon: FileText,
      },
      {
        key: "invoicing",
        route: "/app/invoicing",
        icon: ClipboardList,
      },
      {
        // The way to set one up. From then on the switch leads to it (`hasBusiness`).
        key: "business",
        route: "/app/business",
        icon: Receipt,
        onlyOnceOpen: true,
      },
    ],
  },
  {
    key: "savingsAndPension",
    icon: PiggyBank,
    children: [
      {
        key: "savings",
        route: "/app/savings",
        icon: PiggyBank,
      },
      {
        key: "pension",
        route: "/app/pension",
        icon: Coins,
      },
      {
        key: "retirement",
        route: "/app/retirement",
        // The same icon as Retirement's dashboard and page tiles.
        icon: Briefcase,
      },
    ],
  },
  {
    key: "borrowing",
    icon: TrendingDown,
    // "Debt and borrowing" for everyone (one nav label, RESCORE R2-4). Mortgage estimates is always
    // on, so the group always has a page; it collapses to one link only if that ever changes.
    collapseTo: "group",
    children: [
      {
        key: "debt",
        route: "/app/debt",
        icon: TrendingDown,
      },
      {
        key: "mortgage",
        route: "/app/mortgage",
        icon: Building2,
      },
      {
        // Not a switchable page: the estimates work from your figures with or without a mortgage.
        key: "mortgageEstimates",
        route: "/app/mortgage-estimates",
        icon: HandCoins,
        alwaysOn: true,
        feature: "mortgageEstimates",
      },
    ],
  },
];

/** The business's own first page. Every page under it is the business's. */
export const BUSINESS_ROUTE = "/app/business";
export const BUSINESS_COSTS_ROUTE = `${BUSINESS_ROUTE}/costs`;
export const BUSINESS_PAYMENTS_ROUTE = `${BUSINESS_ROUTE}/payments`;
export const BUSINESS_MONEY_ROUTE = `${BUSINESS_ROUTE}/money-in`;
export const BUSINESS_DATES_ROUTE = `${BUSINESS_ROUTE}/dates`;
const BUSINESS_PEOPLE_ROUTE = `${BUSINESS_ROUTE}/people`;

/** The business's whole menu, in place of the person's own (owner, 24 December 2026). */
export const BUSINESS_NAV_ROUTES = [
  { key: "home", route: BUSINESS_ROUTE, icon: House },
  { key: "costs", route: BUSINESS_COSTS_ROUTE, icon: Briefcase },
  { key: "payments", route: BUSINESS_PAYMENTS_ROUTE, icon: Receipt },
  { key: "moneyIn", route: BUSINESS_MONEY_ROUTE, icon: Coins },
  { key: "dates", route: BUSINESS_DATES_ROUTE, icon: CalendarDays },
  { key: "people", route: BUSINESS_PEOPLE_ROUTE, icon: Users },
] as const satisfies ReadonlyArray<NavRouteItem & { route: string; icon: IconComponent }>;

export interface NavRouteFacts {
  /** The areas on for this person (rollout flags); absent or null shows every area. */
  features?: RolloutFeatures;
  /** The person's country: an area it does not have is left out, never marked "Coming soon". */
  country?: string | null;
  /** The person has set up a business, so the switch leads to it and their own menu leaves it out. */
  hasBusiness?: boolean;
}

/** An item's area: its own `feature`, else its page's flag when it is a page. */
const areaOfNavItem = (item: NavRouteItem): FeatureKey | undefined =>
  item.feature ?? areaOfKey(item.key);

/** Whether an item's area is on for this person. */
function isNavItemAreaOn(item: NavRouteItem, features: RolloutFeatures = null): boolean {
  const area = areaOfNavItem(item);
  return area === undefined || isFeatureOn(features, area);
}

/**
 * Drops pages the person has switched off and groups left with no pages. A page the person chose
 * whose area is not open yet stays, marked `comingSoon`; one their country does not have goes. A
 * group with exactly one page left becomes a direct link to it (labelled by the group when
 * `collapseTo` is "group").
 */
export function filterNavRoutes(
  routes: Array<NavRouteItem>,
  enabled: Array<string>,
  facts: NavRouteFacts = {},
): Array<NavRouteItem> {
  const features = facts.features ?? null;
  const isChosen = (item: NavRouteItem) => {
    const key = item.switchKey ?? item.key;
    return Boolean(item.alwaysOn) || (isEnabledKey(key) && isPageEnabled(enabled, key));
  };
  const inCountry = (item: NavRouteItem) => {
    const area = areaOfNavItem(item);
    return area === undefined || featureAllowedInCountry(area, facts.country);
  };
  const marked = (item: NavRouteItem): Array<NavRouteItem> => {
    const behindSwitch = item.key === "business" && facts.hasBusiness;
    if (behindSwitch || !isChosen(item) || !inCountry(item)) {
      return [];
    }
    if (item.onlyOnceOpen) {
      return features !== null && isNavItemAreaOn(item, features) ? [item] : [];
    }
    return isNavItemAreaOn(item, features) ? [item] : [{ ...item, comingSoon: true }];
  };

  return routes
    .flatMap((item) =>
      item.children ? [{ ...item, children: item.children.flatMap(marked) }] : marked(item),
    )
    .filter((item) => !item.children || item.children.length > 0)
    .map((item) => {
      if (item.children?.length !== 1) {
        return item;
      }
      const [only] = item.children;
      return item.collapseTo === "group"
        ? { ...only, key: item.key, icon: item.icon ?? only.icon }
        : { ...only, icon: only.icon ?? item.icon };
    });
}

export interface BottomBarTab {
  /** The bar item's key (its test id is `nav-<key>`). Pay keeps "taxAndPay", the mobile app's key. */
  key: string;
  /** Locale key of the short label shown under the icon. */
  labelKey: string;
  to: string;
  icon: IconComponent;
}

/** Home: always the first tab. */
const HOME_TAB: BottomBarTab = { key: "home", labelKey: "home", to: "/", icon: House };

/**
 * The tabs a person can put between Home and More (owner decision, 9 Dec 2026), by phone tab key,
 * with the same icons as `AUTH_NAV_ROUTES`. Labels are short so three fit beside Home and More.
 */
export const PHONE_TABS: Readonly<Record<PhoneTabKey, BottomBarTab>> = {
  accounts: { key: "accounts", labelKey: "accounts", to: ACCOUNTS_ROUTE, icon: Scale },
  budget: { key: "budget", labelKey: "budget", to: "/app/budget", icon: Wallet },
  takeHome: { key: "taxAndPay", labelKey: "taxAndPay", to: "/app/take-home", icon: Banknote },
  tax: { key: "tax", labelKey: "phoneTabTax", to: "/app/self-assessment", icon: FileText },
  savings: { key: "savings", labelKey: "savings", to: "/app/savings", icon: PiggyBank },
  pension: { key: "pension", labelKey: "pension", to: "/app/pension", icon: Coins },
  retirement: { key: "retirement", labelKey: "retirement", to: "/app/retirement", icon: Briefcase },
  debt: { key: "debt", labelKey: "phoneTabDebt", to: "/app/debt", icon: TrendingDown },
  mortgage: { key: "mortgage", labelKey: "mortgage", to: "/app/mortgage", icon: Building2 },
  invoicing: {
    key: "invoicing",
    labelKey: "phoneTabWorkLog",
    to: "/app/invoicing",
    icon: ClipboardList,
  },
};

/** Whether a phone tab's area is on (rollout flags). */
export const isPhoneTabAreaOn = (key: PhoneTabKey, features: RolloutFeatures): boolean => {
  const area = key === "takeHome" ? "pay" : areaOfKey(key);
  return area === undefined || isFeatureOn(features, area);
};

/**
 * Whether a phone tab's page is on for this person. Take-home pay is always on. A tab whose
 * area is off (rollout flags) is never on.
 */
export const isPhoneTabEnabled = (
  enabledPages: Array<string> | null | undefined,
  key: PhoneTabKey,
  facts: NavRouteFacts = {},
): boolean => {
  const features = facts.features ?? null;
  if (!isPhoneTabAreaOn(key, features)) {
    return false;
  }
  return key === "takeHome" || isPageEnabled(enabledPages, key);
};

/** The profile fields the phone bar reads. */
export interface PhoneBarProfile {
  phoneTabs?: ReadonlyArray<string> | null;
  enabledPages?: Array<string> | null;
}

/**
 * The phone bottom bar's tabs: Home, then the three the person picked in Settings
 * (`resolvePhoneTabs` skips switched-off pages, and pages whose area is off, and fills gaps from
 * the defaults). With no profile
 * (signed out) it is Home and the default three: Budget, Income and Savings.
 */
export function bottomBarTabs(
  profile?: PhoneBarProfile | null,
  features: RolloutFeatures = null,
): Array<BottomBarTab> {
  const middle = profile
    ? resolvePhoneTabs(profile.phoneTabs, (key) =>
        isPhoneTabEnabled(profile.enabledPages, key, { features }),
      )
    : DEFAULT_PHONE_TABS;
  // `resolvePhoneTabs` tops the bar up to three with switched-off pages when too few are on; a page
  // whose area is off is never offered, so in early access the bar can hold fewer.
  return [
    HOME_TAB,
    ...middle.filter((key) => isPhoneTabAreaOn(key, features)).map((key) => PHONE_TABS[key]),
  ];
}

/** The phone bar inside the business. The rest is under More, and Home shows the next dates. */
export const BUSINESS_BAR_TABS: ReadonlyArray<BottomBarTab> = BUSINESS_NAV_ROUTES.slice(0, 3).map(
  ({ key, route, icon }) => ({ key, labelKey: key, to: route, icon }),
);

/** The default bar (Home, Budget, Income, Savings): signed out and the mobile app. */
export const DEFAULT_BOTTOM_BAR_TABS: ReadonlyArray<BottomBarTab> = bottomBarTabs(null);
