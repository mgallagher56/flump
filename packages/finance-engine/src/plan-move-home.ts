import type { BudgetMonth } from "./budget-dates.js";
import { BUDGET_INCOME_CATEGORY } from "./budget-entry-names.js";
import { calculateMonthlyMortgagePayment } from "./mortgage.js";
import type { PlanChange } from "./plan-change.js";
import { isPositive, isZeroOrMore, spendingLine } from "./plan-draft-parts.js";
import type { PickedLine } from "./plan-draft-parts.js";
import {
  calculatePropertyTransactionTax,
  PROPERTY_TAX_REGIME_META,
} from "./uk-property-transaction-tax.js";
import type {
  PropertyTransactionTaxResult,
  UkPropertyTaxJurisdiction,
} from "./uk-property-transaction-tax.js";

/** Whether a line is one a move can stop: the home itself and its bills. */
export const isHomeLine = (line: { isIncome: boolean; category: string }): boolean =>
  !line.isIncome && (line.category === "housing" || line.category === "bills");

export const MAX_MORTGAGE_YEARS = 50;
export const MAX_MORTGAGE_RATE = 30;

export interface MoveHomeDraft {
  starter: "moveHome";
  month: BudgetMonth | null;
  /** The lines that stop in the month of the move. */
  lines: ReadonlyArray<PickedLine>;
  /** Null until the person picks: neither is chosen for them. */
  way: "rent" | "buy" | null;
  rent: number | null;
  deposit: number | null;
  price: number | null;
  /** False outside the UK, where the tax is typed into `tax` and there is no council tax. */
  ukTax: boolean;
  place: UkPropertyTaxJurisdiction | null;
  /** Whether every buyer is a first-time buyer. Null until answered. */
  firstTime: boolean | null;
  tax: number | null;
  payBy: "payment" | "rate" | null;
  payment: number | null;
  rate: number | null;
  years: number | null;
  /** Removals, legal fees and anything else paid once. */
  costs: number | null;
  /** Money from selling a home. */
  sale: number | null;
  councilTax: number | null;
  energy: number | null;
}

export type MoveHomeField =
  | "from"
  | "homeWay"
  | "rent"
  | "deposit"
  | "price"
  | "place"
  | "firstTime"
  | "tax"
  | "payBy"
  | "payment"
  | "rate"
  | "years"
  | "costs"
  | "sale"
  | "councilTax"
  | "energy";

export interface MoveHomeWords {
  rent: string;
  deposit: string;
  mortgage: string;
  /** The tax's own name where the home is, or null when the tax was typed. */
  propertyTax: (place: UkPropertyTaxJurisdiction | null) => string;
  movingCosts: string;
  sale: string;
  councilTax: string;
  energy: string;
}

export const asksFirstTime = (draft: MoveHomeDraft): boolean =>
  draft.place !== null && PROPERTY_TAX_REGIME_META[draft.place].hasFirstTimeBuyerRelief;

/** The price less the deposit, or null until both are typed and the deposit fits the price. */
export const moveHomeLoan = ({ way, price, deposit }: MoveHomeDraft): number | null =>
  way === "buy" && isPositive(price) && isZeroOrMore(deposit) && deposit <= price
    ? Math.round((price - deposit) * 100) / 100
    : null;

/** The property tax for a main home, by the Mortgage page's own sums. */
export function moveHomeTax(draft: MoveHomeDraft): PropertyTransactionTaxResult | null {
  const { way, ukTax, price, place, firstTime } = draft;
  if (way !== "buy" || !ukTax || !isPositive(price) || place === null) {
    return null;
  }
  return asksFirstTime(draft) && firstTime === null
    ? null
    : calculatePropertyTransactionTax({
        propertyPriceGbp: price,
        jurisdiction: place,
        isFirstTimeBuyer: firstTime === true,
      });
}

const isRate = (rate: number | null): rate is number =>
  isZeroOrMore(rate) && rate <= MAX_MORTGAGE_RATE;
const isTerm = (years: number | null): years is number =>
  years !== null && Number.isInteger(years) && years >= 1 && years <= MAX_MORTGAGE_YEARS;

/** The mortgage payment a month: typed, or for a repayment mortgage at the rate typed. */
export function moveHomePayment(draft: MoveHomeDraft): number | null {
  const loan = moveHomeLoan(draft);
  if (loan === null || loan === 0) {
    return loan;
  }
  if (draft.payBy === "payment") {
    return isPositive(draft.payment) ? draft.payment : null;
  }
  return draft.payBy === "rate" && isRate(draft.rate) && isTerm(draft.years)
    ? calculateMonthlyMortgagePayment(loan, draft.rate, draft.years * 12)
    : null;
}

/** Everything paid once in the month of the move, or null until the home's own costs are in. */
export function moveHomeUpFront(draft: MoveHomeDraft): number | null {
  const { way, deposit, costs } = draft;
  const tax = way === "rent" ? 0 : draft.ukTax ? moveHomeTax(draft)?.taxGbp : (draft.tax ?? 0);
  return way === null || !isZeroOrMore(deposit) || tax === undefined
    ? null
    : Math.round((deposit + tax + (costs ?? 0)) * 100) / 100;
}

/** The fields still missing or wrong, in the form's order. The month is checked by the caller. */
export function moveHomeProblems(draft: MoveHomeDraft, monthFits: boolean): Array<MoveHomeField> {
  const { way, price, deposit, place, payBy } = draft;
  const wrong: Array<[MoveHomeField, boolean]> = [
    ["from", !monthFits],
    ["homeWay", way === null],
  ];
  if (way === "rent") {
    wrong.push(["rent", !isPositive(draft.rent)], ["deposit", !isZeroOrMore(deposit)]);
  }
  if (way === "buy") {
    wrong.push(
      ["price", !isPositive(price)],
      ["deposit", !isZeroOrMore(deposit) || (isPositive(price) && deposit > price)],
    );
    if (draft.ukTax) {
      wrong.push(
        ["place", place === null],
        ["firstTime", asksFirstTime(draft) && draft.firstTime === null],
      );
    } else {
      wrong.push(["tax", draft.tax !== null && !isZeroOrMore(draft.tax)]);
    }
    if (moveHomeLoan(draft) !== 0) {
      wrong.push(
        ["payBy", payBy === null],
        ["payment", payBy === "payment" && !isPositive(draft.payment)],
        ["rate", payBy === "rate" && !isRate(draft.rate)],
        ["years", payBy === "rate" && !isTerm(draft.years)],
      );
    }
  }
  for (const field of ["costs", "sale", "councilTax", "energy"] as const) {
    wrong.push([field, draft[field] !== null && !isZeroOrMore(draft[field])]);
  }
  return wrong.flatMap(([field, isWrong]) => (isWrong ? [field] : []));
}

/** The changes a finished form stands for: what stops, what is paid once and what starts. */
export function moveHomeChanges(
  draft: MoveHomeDraft & { month: BudgetMonth },
  newId: () => string,
  words: MoveHomeWords,
): Array<PlanChange> {
  const { month, way } = draft;
  const buying = way === "buy";
  const once = { startMonth: month, endMonth: month };
  const onwards = { startMonth: month, endMonth: null, isEssential: true };
  const housing = { ...onwards, category: "housing" };
  const bills = { ...onwards, category: "bills" };
  const income = { ...once, category: BUDGET_INCOME_CATEGORY, isIncome: true, isEssential: true };
  const tax = buying ? (moveHomeTax(draft)?.taxGbp ?? draft.tax) : null;
  const added = [
    { name: words.deposit, amount: draft.deposit, ...once },
    { name: words.propertyTax(draft.ukTax ? draft.place : null), amount: tax, ...once },
    { name: words.movingCosts, amount: draft.costs, ...once },
    { name: words.sale, amount: draft.sale, ...income },
    { name: words.rent, amount: buying ? null : draft.rent, ...housing },
    { name: words.mortgage, amount: buying ? moveHomePayment(draft) : null, ...housing },
    { name: words.councilTax, amount: draft.councilTax, ...bills },
    { name: words.energy, amount: draft.energy, ...bills },
  ];
  return [
    ...draft.lines.map((line) => ({
      id: newId(),
      kind: "stop" as const,
      line: line.ref,
      lineName: line.name,
      fromMonth: month,
      toMonth: null,
    })),
    ...added.flatMap(({ amount, ...line }) =>
      isPositive(amount) ? [spendingLine({ id: newId(), amount, ...line })] : [],
    ),
  ];
}
