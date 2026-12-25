import type { ComponentType } from "react";
import {
  AI_CONNECTION_LINK,
  FEATURES_INDEX_LINK,
  MOBILE_APP_LINK,
  MONEY_AREA_LINKS,
} from "./utils/featureLinks";
import type { MoneyAreaKey } from "./utils/featureLinks";
import { FIGURES_PAGE } from "./utils/figuresPage";
import { HELP_LINK, isHelpPath } from "./utils/helpLink";
import { isHelpOpen } from "./utils/openAreas";
import { openPages } from "./utils/switchedPages";

/**
 * Every page component, by name. The server renders from the eager set (`eagerPages.ts`); the
 * browser loads each page as its own chunk (`lazyPages.ts`), so a visit to one page never
 * downloads the others (ROLLOUT-PLAN section 3, M1 notes). Pure data and types: no page imports.
 */
export interface PageSet {
  HomePage: ComponentType;
  FeaturesIndexPage: ComponentType;
  // The routes pass only the area's key: the page brings its own words, so the entry script has none.
  AreaPage: ComponentType<{ area: MoneyAreaKey }>;
  AiConnectionPage: ComponentType;
  PricingPage: ComponentType;
  SecurityPage: ComponentType;
  FiguresPage: ComponentType;
  GroupExpensesPage: ComponentType;
  SelfEmployedPage: ComponentType;
  ForTwoPage: ComponentType;
  HelpPage: ComponentType;
  HelpArticlePage: ComponentType;
  MobileAppPage: ComponentType;
  ContactPage: ComponentType;
  PrivacyPage: ComponentType;
  TermsPage: ComponentType;
  CookiesPage: ComponentType;
  AccessibilityPage: ComponentType;
  NotFoundPage: ComponentType;
}

export type PageName = keyof PageSet;

/** Every page name, once (the type checker keeps it complete). */
const EVERY_PAGE: Record<PageName, true> = {
  HomePage: true,
  FeaturesIndexPage: true,
  AreaPage: true,
  AiConnectionPage: true,
  PricingPage: true,
  SecurityPage: true,
  FiguresPage: true,
  GroupExpensesPage: true,
  SelfEmployedPage: true,
  ForTwoPage: true,
  HelpPage: true,
  HelpArticlePage: true,
  MobileAppPage: true,
  ContactPage: true,
  PrivacyPage: true,
  TermsPage: true,
  CookiesPage: true,
  AccessibilityPage: true,
  NotFoundPage: true,
};
const isPageName = (name: string): name is PageName => Object.hasOwn(EVERY_PAGE, name);
export const PAGE_NAMES = Object.keys(EVERY_PAGE).filter(isPageName);

/** Each page's module, relative to the app root: the key Vite's build manifest uses. */
export const pageSource = (name: PageName) => `src/pages/${name}/${name}.tsx`;

const FIXED: Record<string, PageName> = {
  "/": "HomePage",
  [FEATURES_INDEX_LINK.path]: "FeaturesIndexPage",
  [AI_CONNECTION_LINK.path]: "AiConnectionPage",
  "/pricing": "PricingPage",
  "/security": "SecurityPage",
  [FIGURES_PAGE.path]: "FiguresPage",
  [MOBILE_APP_LINK.path]: "MobileAppPage",
  "/contact": "ContactPage",
  "/privacy": "PrivacyPage",
  "/terms": "TermsPage",
  "/cookies": "CookiesPage",
  "/accessibility": "AccessibilityPage",
};

/**
 * The page a path renders, matching `App.tsx`'s routes (case-insensitive, trailing slash ignored,
 * like the router). Used to load the right chunk before hydrating and to preload it from the server.
 */
export function pageForPath(pathname: string): PageName {
  const raw = pathname.split(/[?#]/)[0] || "/";
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // A malformed escape: match it as written, as the router does not match it either.
  }
  const lower = decoded.toLowerCase();
  const path = lower.length > 1 ? lower.replace(/\/+$/, "") : lower;
  const fixed = FIXED[path];
  if (fixed) {
    return fixed;
  }
  if (Object.values(MONEY_AREA_LINKS).some((area) => area.path === path)) {
    return "AreaPage";
  }
  if (isHelpOpen() && isHelpPath(path)) {
    return path === HELP_LINK.path ? "HelpPage" : "HelpArticlePage";
  }
  return openPages().find((page) => page.path === path)?.page ?? "NotFoundPage";
}
