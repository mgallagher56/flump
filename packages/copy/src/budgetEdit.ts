/**
 * The words of editing a budget beyond one entry's own fields: linked lines, joint entries and the
 * person's own categories. Read by web's editor (`BudgetEditor`, `AddCategoryModal`) and the phone's
 * Budget sheets, so one edit here changes both. Their own file, as web fetches its editor late and
 * the Budget page need not carry them (`budget.ts` holds that page's).
 */
import type { BudgetAccountLink, BudgetLinkOffer } from "@flump/finance-engine/budget";
import { accountAmountName, categoryLabel } from "./budget.js";

/** The form for a category of the person's own. */
export const ADD_CATEGORY = {
  title: "Add budget category",
  name: "Category name",
  example: "For example, holidays or pets",
  suggestedHeading: "Suggested categories",
  suggested: [
    "Holidays",
    "Children",
    "Transport",
    "Pets",
    "Subscriptions",
    "Health and fitness",
    "Education",
    "Entertainment",
  ],
  missing: "Enter a category name",
  exists: "This category already exists",
  add: "Add category",
} as const;

/** The button on an empty category of the person's own: "Remove pets". */
export const removeCategory = (category: string) =>
  `Remove ${categoryLabel(category).toLowerCase()}`;

/** Turns a linked line back into the person's own entry. */
export const TYPE_OWN_FIGURE = "Type my own figure";

/** What the saved housing figure is called in a button, by how the person pays for housing. */
const HOUSING_FIGURE: Record<NonNullable<BudgetLinkOffer["kind"]>, string> = {
  rent: "saved rent",
  mortgage: "saved mortgage payment",
  household: "saved household contribution",
};

/**
 * The button that puts a saved figure in an entry's place: "Use your saved rent of £950 (£475 at
 * your share)". The mortgage accounts' estimate is not a saved figure, so it reads "about".
 */
export function usesSavedFigure(
  offer: Pick<BudgetLinkOffer, "kind" | "link" | "paymentEstimated">,
  figure: string,
  atShare: string | null,
): string {
  const what =
    offer.link === "take_home"
      ? "take-home pay"
      : offer.paymentEstimated
        ? "mortgage payment"
        : HOUSING_FIGURE[offer.kind ?? "rent"];
  const share = atShare === null ? "" : ` (${atShare} at your share)`;
  return `Use your ${what} of ${offer.paymentEstimated ? "about " : ""}${figure}${share}`;
}

/** Such a button's full name, with the entry it replaces. */
export const inPlaceOf = (button: string, entry: string) => `${button} in place of ${entry}`;

/** "Link Savings to Easy access ISA". */
export const linkEntryTo = (entry: string, account: string) => `Link ${entry} to ${account}`;

/** Where a linked line's figure comes from, as its editor says it; `page` is a link where it can be. */
export interface LinkedLineSource {
  before: string;
  page?: string;
  after?: string;
}

/** A savings or debt line: `account` is null once it was removed or changed type. */
export function accountLineSource(
  link: BudgetAccountLink,
  account: string | null,
  notSet: boolean,
  page: string,
): LinkedLineSource {
  if (account === null) {
    return {
      before:
        "The account this line used was removed or changed. Type your own figure or delete it.",
    };
  }
  const amount = accountAmountName(link);
  return notSet
    ? { before: `Linked to ${account}, which has no ${amount} saved.` }
    : {
        before: `The ${amount} on ${account} comes from the `,
        page,
        after: " page and is your share if the account is joint. Change it there.",
      };
}

/** The take-home pay line. `page` is where the pay is kept: web's Profile, the phone's Income. */
export function takeHomeLineSource(
  notSet: boolean,
  page: string,
  ukRules: boolean,
): LinkedLineSource {
  if (notSet) {
    return {
      before: ukRules
        ? `Linked to your take-home pay, which needs your salary in ${page}.`
        : `Linked to your take-home pay, which is not saved in ${page} yet.`,
    };
  }
  return {
    before: ukRules ? "From your salary in " : "From your take-home pay in ",
    page,
    after: ". A figure you type here is used instead.",
  };
}

/** Phone: the way to the page a linked figure is kept on, such as "Open Income". */
export const openFigurePage = (page: string) => `Open ${page}`;

/** Phone. A read-only linked figure's label. */
export const AMOUNT_A_MONTH = "Amount a month";

/** Phone. A line's figure was saved and its share or dates were not, or the other way round. */
export const PARTLY_SAVED =
  "Part of this was saved and part was not. Check what is shown, then try again.";

/** The mortgage payment line. */
export function mortgageLineSource(notSet: boolean): LinkedLineSource {
  return notSet
    ? { before: "Linked to your mortgage payment, which is not saved yet." }
    : { before: "Your own cost comes from your ", page: "mortgage details", after: "." };
}

/** What a rent or household line's typed figure saves, by what its housing details hold. */
export type HousingLineState = "notSet" | "household" | "shared" | "rent";

/** The rent or household contribution line. */
export function housingLineSource(state: HousingLineState, shared = false): string {
  switch (state) {
    case "notSet":
      return `Linked to your housing details, which have no payment saved. A figure you type here saves there${shared ? " as the whole rent" : ""}.`;
    case "household":
      return "Your household contribution comes from your housing details. A change here updates them across Flump.";
    case "shared":
      return "Your share of the whole rent in your housing details. To change the rent, finish editing and use Edit your rent under Housing.";
    case "rent":
      return "The whole rent comes from your housing details. A change here updates them across Flump.";
  }
}
