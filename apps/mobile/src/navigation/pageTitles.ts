import { ACCOUNTS } from "@flump/copy/accounts";
import { BUDGET } from "@flump/copy/budget";
import { BUSINESS_PAGE } from "@flump/copy/business";
import { CALCULATORS } from "@flump/copy/calculators";
import { APP_SEARCH } from "@flump/copy/help/appSearch";
import { HOME } from "@flump/copy/home";
import { INVOICING_PAGE } from "@flump/copy/invoicing";
import { MORTGAGE } from "@flump/copy/mortgage";
import { ESTIMATES } from "@flump/copy/mortgageEstimates";
import { PAY } from "@flump/copy/pay";
import { PENSION } from "@flump/copy/pension";
import { PLAN_A_CHANGE } from "@flump/copy/planAChange";
import { RETIREMENT_PAGE } from "@flump/copy/retirement";
import { SAVINGS } from "@flump/copy/savings";
import { WHAT_YOU_USE } from "@flump/copy/settings";
import { SPLIT_COSTS_PAGE } from "@flump/copy/splitCosts";
import { YEAR_PLAN } from "@flump/copy/yearPlan";
import { YOUR_YEAR } from "@flump/copy/yourYear";
import { findMorePage, MORTGAGE_ESTIMATES_KEY } from "./navItems";

/**
 * Web's own page titles where they differ from the page's short name: "Your accounts" over
 * Accounts, "Income" over Income, and so on. Keyed by both the More page key and the tab key
 * (Income's tab key is web's `taxAndPay`, its page key `takeHome`).
 */
const OWN_TITLES = new Map<string, string>([
  ["home", HOME.title],
  ["accounts", ACCOUNTS.pageTitle],
  ["budget", BUDGET.title],
  ["takeHome", PAY.title],
  ["taxAndPay", PAY.title],
  ["savings", SAVINGS.title],
  ["pension", PENSION.title],
  ["retirement", RETIREMENT_PAGE.heading],
  ["mortgage", MORTGAGE.title],
  [MORTGAGE_ESTIMATES_KEY, ESTIMATES.title],
  ["tools", CALCULATORS.title],
  ["invoicing", INVOICING_PAGE.title],
  ["whatYouUse", WHAT_YOU_USE.title],
  ["splitCosts", SPLIT_COSTS_PAGE.title],
  ["business", BUSINESS_PAGE.title],
  ["yourYear", YOUR_YEAR.title],
  ["yearPlan", YEAR_PLAN.title],
  ["plans", PLAN_A_CHANGE.title],
  ["search", APP_SEARCH.title],
]);

/**
 * The header title for a page, whether it shows as a tab or as `/page/<key>`: web's own title, else
 * the menu's label ("Cards and loans", "Self Assessment"), else undefined for a key that is no
 * page.
 */
export function pageTitleFor(key: string): string | undefined {
  return OWN_TITLES.get(key) ?? findMorePage(key)?.label;
}
