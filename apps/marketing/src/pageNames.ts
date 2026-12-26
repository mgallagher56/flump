import type { PageName } from "./pageSet";

/** Every page name, once (the type checker keeps it complete). Only the weight check reads it, so no page loads it. */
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
