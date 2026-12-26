import { PRODUCT } from "@flump/product";
import { SOURCE_LABEL } from "~/features/tax/tax-labels";
import { APP_PAGES } from "~/utils/pageConfig";

/**
 * What the owner's inbox calls each web page, by its source key without `app.`. Record pages carry
 * `id` (`accounts.id`); a page that is not here shows its own words (`feedbackPageName`).
 */
const WEB_PAGE_NAME: ReadonlyMap<string, string> = new Map(
  Object.entries({
    "": "Home",
    accounts: APP_PAGES.accounts.label,
    "accounts.id": "Account details",
    "accounts.history": "Net worth history",
    budget: APP_PAGES.budget.label,
    debt: APP_PAGES.debt.label,
    features: "Rollout",
    feedback: "Feedback",
    imports: "Imports",
    "imports.id": "Review import",
    invites: "Invites",
    invoicing: "Work log and invoicing",
    mortgage: APP_PAGES.mortgage.label,
    "mortgage-estimates": "Mortgage estimates",
    onboarding: "Set up",
    pension: APP_PAGES.pension.label,
    "plan-a-change": "Plan a change",
    "plan-a-change.id": "Plan a change: one plan",
    "plan-a-change.new": "Plan a change: new plan",
    plus: PRODUCT.paidPlan.name,
    "plus.return": `${PRODUCT.paidPlan.name} payment`,
    profile: "Profile",
    retirement: APP_PAGES.retirement.label,
    savings: APP_PAGES.savings.label,
    "self-assessment": APP_PAGES.tax.label,
    "self-assessment.paye": SOURCE_LABEL.paye,
    "self-assessment.rental": SOURCE_LABEL.rental,
    "self-assessment.savings": SOURCE_LABEL.savings,
    "self-assessment.self-employed": SOURCE_LABEL["self-employed"],
    settings: "Settings",
    "split-costs": "Split costs",
    "split-costs.id": "Split costs group",
    "take-home": "Income",
    welcome: "Welcome",
  }),
);

/** The phone's sources: the menu a note was opened from (`feedbackSource` in the mobile app). */
const PHONE_PAGE_NAME: ReadonlyMap<string, string> = new Map(
  Object.entries({
    "": "Phone app",
    more: "More menu",
    sidebar: "Side menu",
  }),
);

/** `split-costs.new` to "Split costs new": a page without a name still reads as words. */
function wordsOf(key: string): string {
  const words = key.replaceAll(/[._-]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The page a note was sent from, as a person names it, from its source key (`app.pension`). */
export function feedbackPageName(source: string): string {
  const [app, ...rest] = source.split(".");
  const page = rest.join(".");
  if (app === "app") {
    return WEB_PAGE_NAME.get(page) ?? wordsOf(page);
  }
  if (app === "mobile") {
    return PHONE_PAGE_NAME.get(page) ?? wordsOf(page);
  }
  return wordsOf(source);
}
