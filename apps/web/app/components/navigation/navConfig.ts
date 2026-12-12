import { DEFAULT_PHONE_TABS, resolvePhoneTabs } from "@flump/api-contract";
import type { PhoneTabKey } from "@flump/api-contract";
import {
  Bot,
  Briefcase,
  Building2,
  Calculator,
  ClipboardList,
  Coins,
  FileText,
  HandCoins,
  House,
  PiggyBank,
  Scale,
  Settings,
  TrendingDown,
  Wallet,
} from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import { isPageEnabled } from "~/utils/pageConfig";
import type { AppPageKey } from "~/utils/pageConfig";

export interface NavRouteItem {
  key: string;
  route?: string;
  icon?: IconComponent;
  description?: string;
  /** Not a switchable module: always shown (e.g. Take-home pay). */
  alwaysOn?: boolean;
  /**
   * Shown to people who work for themselves (`isSelfEmployedWorkVisible`) rather than by a switch
   * of its own.
   */
  showWhen?: "selfEmployedWork";
  /** Translation key for the visible label when it differs from `key` (which stays the module key). */
  label?: string;
  /** When a group collapses to one link: keep the group's label ("group") or the page's ("child"). */
  collapseTo?: "group" | "child";
  children?: Array<NavRouteItem>;
}

/** The Profile page: your details, age and pay, tax basis and Partner mode. */
export const PROFILE_ROUTE = "/app/profile";

/** The Settings page: General, Security, Connect AI, Data and Household tabs. */
export const SETTINGS_ROUTE = "/app/settings";

/** Where "Connect AI" lands: the Connect AI tab of the settings page. */
export const CONNECT_AI_ROUTE = "/app/settings?tab=connect-ai";

/** Your accounts: the balances every area draws on, reached from Home, the header and the drawer. */
export const ACCOUNTS_ROUTE = "/app/accounts";
/** The accounts list's action, which saves every account form: for areas that add in place. */
export const ACCOUNTS_ACTION = `${ACCOUNTS_ROUTE}?index`;

/**
 * The rows under the pages in the phone drawer, signed in: Your accounts (shared data, not an area,
 * owner decision 12 December 2026), Settings, Connect AI (the same icon as the account menu's, P68)
 * and Calculators. The key names the row for `currentFooterRow`; the
 * label is the locale key. The mobile app's More list mirrors these (mobileNavParity.test.ts).
 */
export const DRAWER_FOOTER_ROUTES = [
  { key: "accounts", route: ACCOUNTS_ROUTE, icon: Scale },
  { key: "settings", route: SETTINGS_ROUTE, icon: Settings },
  { key: "connectAi", route: CONNECT_AI_ROUTE, icon: Bot },
  { key: "tools", label: "calculators", route: "/tools", icon: Calculator },
] as const satisfies ReadonlyArray<NavRouteItem & { route: string; icon: IconComponent }>;

export const HOME_NAV_ROUTE: NavRouteItem = { key: "home", route: "/", icon: House };

/**
 * Signed-in navigation: the single source for the desktop header and the mobile drawer (IA review
 * T-IA-5). Order: Budget, Pay, Savings and pension, Debt and borrowing. Accounts is not listed: it
 * is the data every area reads and writes, so it is reached from Home, the header's Accounts link
 * and the drawer's footer rows (owner decision, 12 December 2026). Forecast is not
 * listed (it redirects to Savings) and Self Assessment is opt-in, so it only appears when enabled.
 * A group left with one visible page collapses to a direct link (see `filterNavRoutes`). Debt and
 * borrowing never collapses: Mortgage estimates is always on.
 */
export const AUTH_NAV_ROUTES: Array<NavRouteItem> = [
  { key: "budget", route: "/app/budget", icon: Wallet },
  {
    key: "taxAndPay",
    icon: Calculator,
    collapseTo: "group",
    children: [
      {
        key: "takeHome",
        route: "/app/take-home",
        description: "navTakeHomeDesc",
        icon: Calculator,
        alwaysOn: true,
      },
      {
        key: "tax",
        label: "selfAssessment",
        route: "/app/self-assessment",
        description: "navTaxDesc",
        icon: FileText,
      },
      {
        key: "invoicing",
        route: "/app/invoicing",
        description: "navInvoicingDesc",
        icon: ClipboardList,
        showWhen: "selfEmployedWork",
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
        description: "navSavingsDesc",
        icon: PiggyBank,
      },
      {
        key: "pension",
        route: "/app/pension",
        description: "navPensionDesc",
        icon: Coins,
      },
      {
        key: "retirement",
        route: "/app/retirement",
        description: "navRetirementDesc",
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
        description: "navDebtDesc",
        icon: TrendingDown,
      },
      {
        key: "mortgage",
        route: "/app/mortgage",
        description: "navMortgageDesc",
        icon: Building2,
      },
      {
        // Not a switchable page: the estimates work from your figures with or without a mortgage.
        key: "mortgageEstimates",
        route: "/app/mortgage-estimates",
        description: "navMortgageEstimatesDesc",
        icon: HandCoins,
        alwaysOn: true,
      },
    ],
  },
];

export interface NavRouteFacts {
  /** The profile's main work (`employmentType`) is self-employed. */
  selfEmployed?: boolean;
}

/**
 * Whether self-employed work pages (Work log and invoicing) show: for anyone whose main work is
 * self-employed, and for anyone with Self Assessment on, which is where self-employed income is
 * recorded. A salary plus self-employed work on the side counts too, so `employmentType` alone is
 * not the test. The mobile app's `moreEntries` applies the same rule (mobileNavParity.test.tsx).
 */
export function isSelfEmployedWorkVisible(
  enabled: Array<string>,
  isEnabled: (enabled: Array<string>, key: AppPageKey) => boolean,
  facts: NavRouteFacts,
): boolean {
  return Boolean(facts.selfEmployed) || isEnabled(enabled, "tax");
}

/**
 * Drops pages the person has switched off and groups left with no pages. A group with exactly one
 * visible page becomes a direct link to it (labelled by the group when `collapseTo` is "group").
 */
export function filterNavRoutes(
  routes: Array<NavRouteItem>,
  enabled: Array<string>,
  isEnabled: (enabled: Array<string>, key: AppPageKey) => boolean,
  facts: NavRouteFacts = {},
): Array<NavRouteItem> {
  const isItemVisible = (item: NavRouteItem) =>
    item.showWhen === "selfEmployedWork"
      ? isSelfEmployedWorkVisible(enabled, isEnabled, facts)
      : Boolean(item.alwaysOn) || isEnabled(enabled, item.key as AppPageKey);

  return routes
    .map((item) =>
      item.children
        ? {
            ...item,
            children: item.children.filter((c) => isItemVisible(c)),
          }
        : item,
    )
    .filter((item) => (item.children ? item.children.length > 0 : isItemVisible(item)))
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
  takeHome: { key: "taxAndPay", labelKey: "taxAndPay", to: "/app/take-home", icon: Calculator },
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

/**
 * Whether a phone tab's page is on for this person. Take-home pay is always on; Work log and
 * invoicing follows `isSelfEmployedWorkVisible`, as in the menus.
 */
export const isPhoneTabEnabled = (
  enabledPages: Array<string> | null | undefined,
  key: PhoneTabKey,
  facts: NavRouteFacts = {},
): boolean =>
  key === "takeHome" ||
  (key === "invoicing"
    ? isSelfEmployedWorkVisible(enabledPages ?? [], isPageEnabled, facts)
    : isPageEnabled(enabledPages, key));

/** The profile fields the phone bar reads. */
export interface PhoneBarProfile {
  phoneTabs?: ReadonlyArray<string> | null;
  enabledPages?: Array<string> | null;
  employmentType?: string | null;
}

/**
 * The phone bottom bar's tabs: Home, then the three the person picked in Settings
 * (`resolvePhoneTabs` skips switched-off pages and fills gaps from the defaults). With no profile
 * (signed out) it is Home and the default three: Budget, Pay and Savings.
 */
export function bottomBarTabs(profile?: PhoneBarProfile | null): Array<BottomBarTab> {
  const middle = profile
    ? resolvePhoneTabs(profile.phoneTabs, (key) =>
        isPhoneTabEnabled(profile.enabledPages, key, {
          selfEmployed: profile.employmentType === "self-employed",
        }),
      )
    : DEFAULT_PHONE_TABS;
  return [HOME_TAB, ...middle.map((key) => PHONE_TABS[key])];
}

/** The default bar (Home, Budget, Pay, Savings): signed out and the mobile app. */
export const DEFAULT_BOTTOM_BAR_TABS: ReadonlyArray<BottomBarTab> = bottomBarTabs(null);
