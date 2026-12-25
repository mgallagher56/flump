import type { BudgetEntryItem } from "../../ai-context-pack.js";
import { budgetLineAt, budgetLineTiming, budgetOneOffMonths } from "../../budget-dates.js";
import type { BudgetMonth } from "../../budget-dates.js";
import { applyBudgetEntryShare } from "../../budget-entry-share.js";
import { withPenceRounding } from "../../figure-working.js";
import type { FigureWorking, FigureWorkingPart } from "../../figure-working.js";
import { FIGURE_WORKINGS_BUILT, OMITTED_FIGURE_WORKING } from "../../figure-workings-switch.js";
import { figureKnown, figureUnknown } from "../figure.js";
import type { Figure } from "../figure.js";
import type { MissingKey } from "../input.js";

export interface BudgetWorkings {
  /** Signed left over; null without income. A short budget shows `shortfall` instead. */
  surplus: FigureWorking | null;
  /** Positive shortfall ("going out minus money in = £X short each month") when short. */
  shortfall: FigureWorking | null;
  income: FigureWorking | null;
  goingOut: FigureWorking;
  outgoings: FigureWorking;
  /** Saved each month: the savings rows. Null with no savings row above £0. */
  saved: FigureWorking | null;
}

const OMITTED_BUDGET_WORKINGS: BudgetWorkings = {
  surplus: OMITTED_FIGURE_WORKING,
  shortfall: OMITTED_FIGURE_WORKING,
  income: OMITTED_FIGURE_WORKING,
  goingOut: OMITTED_FIGURE_WORKING,
  outgoings: OMITTED_FIGURE_WORKING,
  saved: OMITTED_FIGURE_WORKING,
};

/** Monthly budget totals from saved budget rows. All amounts are pounds a month. */
export interface BudgetTotals {
  /** Budgeted income: the sum of income rows (not take-home from salary). */
  income: number;
  /** Non-income rows flagged essential, excluding savings rows. Includes debt-payment rows. */
  essentials: number;
  /** Non-income rows in the "savings" category, whatever their essential flag. */
  savings: number;
  /** Every other non-income row. */
  discretionary: number;
  /** Essentials plus discretionary. Savings is its own line. */
  outgoings: number;
  /** Income less outgoings less savings. Negative when spending is more than income. */
  surplus: number;
  /** Non-income rows in the "debt" category (already inside essentials or discretionary). */
  debtPayments: number;
  /** True when at least one income row exists. */
  hasIncome: boolean;
  /** True when at least one essential row has an amount above 0 (a £0 suggestion is not one). */
  hasEssentials: boolean;
  workings: BudgetWorkings;
}

export const BUDGET_CATEGORY_WORKING_LABELS = {
  housing: "housing",
  bills: "bills",
  expenses: "everyday spending",
  savings: "savings",
  debt: "debt",
} satisfies Readonly<Record<string, string>>;

export const SAVINGS_CATEGORY = "savings";
export const DEBT_CATEGORY = "debt";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Going out each month: spending only, bills and debt payments (essentials) and other spending.
 * Savings are their own figure, "Saved", and still count against left over (owner answer 3B,
 * 21 Dec 2026). It is `outgoings`, summed from the rows and rounded once, so Budget's "Going out"
 * card, its working and shares, Home's "Spending each month" and the AI pack's going_out are one
 * figure and never a penny apart.
 */
export function budgetGoingOut(totals: Pick<BudgetTotals, "outgoings">): number {
  return totals.outgoings;
}

/** What a line's share of a month or of a landing is worked out from. */
export type BudgetAmountRow = Pick<
  BudgetEntryItem,
  | "amount"
  | "frequency"
  | "ownership"
  | "sharePercent"
  | "startMonth"
  | "endMonth"
  | "dueMonths"
  | "oneOff"
>;

/**
 * A budget row as the user's pounds a month. Weekly is 52/12 weeks a month; an unreadable amount
 * is 0. A joint row counts at the user's share (E34 C1, 50% when none is saved), income included.
 */
export function budgetRowMonthly(entry: BudgetAmountRow): number {
  const amount = Number(entry.amount);
  const safe = Number.isFinite(amount) ? amount : 0;
  let monthly = safe;
  if (entry.frequency === "weekly") {
    monthly = (safe * 52) / 12;
  } else if (entry.frequency === "annual") {
    monthly = safe / (budgetOneOffMonths(entry) ?? 12);
  }
  return entry.ownership === "joint" ? applyBudgetEntryShare(monthly, entry) : monthly;
}

/** The whole of a row's amount, in pounds at the user's share. */
export function budgetRowWhole(entry: BudgetAmountRow): number {
  const amount = Number(entry.amount);
  const safe = Number.isFinite(amount) ? amount : 0;
  return entry.ownership === "joint" ? applyBudgetEntryShare(safe, entry) : safe;
}

/** What a row comes to in one calendar month, in pounds at the user's share. Check `notSet` first. */
export function budgetRowLanding(
  row: BudgetAmountRow & Pick<BudgetEntryItem, "amountChanges">,
  month: BudgetMonth,
): number {
  if (budgetLineTiming(row, month) !== "running") {
    return 0;
  }
  const line = budgetLineAt(row, month);
  if (budgetOneOffMonths(line) !== null) {
    return month === line.endMonth ? budgetRowWhole(line) : 0;
  }
  const due = line.dueMonths ?? [];
  if (line.frequency !== "annual" || due.length === 0) {
    return budgetRowMonthly(line);
  }
  return due.includes(Number(month.slice(5))) ? budgetRowWhole(line) / due.length : 0;
}

/**
 * What a linked line that cannot resolve is missing: the salary, the housing payment, or the
 * linked account's monthly amount (or the account itself, deleted or changed type).
 */
const NOT_SET_LINK_MISSING: Record<NonNullable<BudgetEntryItem["linked"]>, MissingKey> = {
  take_home: "annualSalary",
  housing: "monthlyHousingCost",
  savings: "linkedAccountMonthly",
  debt: "linkedAccountMonthly",
};

/** Left over's note. Its last sentence names Saved, so it shows only while savings are above £0. */
const BUDGET_SURPLUS_NOTE =
  "Money in is your income after tax. Going out is the bills and spending in your budget.";
const BUDGET_SURPLUS_SAVED_NOTE = "Saved is the savings in your budget.";
/** Going out's note, shown only while savings are above £0: with none there is no Saved figure. */
const GOING_OUT_SAVED_NOTE = "The savings in your budget are shown on their own, as Saved.";

const withNote = (notes: ReadonlyArray<string>, note: string | null): Array<string> =>
  note ? [...notes, note] : [...notes];

/**
 * The one budget-totals selector. No rows means unknown, never £0. A linked line whose saved fact
 * is not set (`notSet`) makes the totals unknown too, naming the missing fact: its stored £0 is
 * never counted as a real figure.
 *
 * `takeHomeLeavesOut` (takeHomeLeavesOut) names what the take-home leaves out, such as a student
 * loan plan with no published threshold. When the linked take-home line is counted, the totals
 * carry it as an assumption, so income and left over say what they leave out.
 */
export function selectBudgetTotals(
  budget: ReadonlyArray<BudgetEntryItem>,
  takeHomeLeavesOut: ReadonlyArray<string> = [],
): Figure<BudgetTotals> {
  if (budget.length === 0) {
    return figureUnknown(["budget"], "not-set");
  }
  const notSet = new Set<MissingKey>();
  for (const row of budget) {
    if (row.notSet && row.linked) {
      notSet.add(NOT_SET_LINK_MISSING[row.linked]);
    }
  }
  if (notSet.size > 0) {
    return figureUnknown([...notSet], "not-set");
  }

  let income = 0;
  let essentials = 0;
  let savings = 0;
  let discretionary = 0;
  let debtPayments = 0;
  let hasIncome = false;
  let hasEssentials = false;

  for (const row of budget) {
    const monthly = budgetRowMonthly(row);
    if (row.isIncome) {
      if (monthly > 0) {
        hasIncome = true;
      }
      income += monthly;
      continue;
    }
    if (row.category === DEBT_CATEGORY) {
      debtPayments += monthly;
    }
    if (row.category === SAVINGS_CATEGORY) {
      savings += monthly;
    } else if (row.isEssential) {
      if (monthly > 0) {
        hasEssentials = true;
      }
      essentials += monthly;
    } else {
      discretionary += monthly;
    }
  }

  const roundedIncome = round2(income);
  const roundedEssentials = round2(essentials);
  const roundedSavings = round2(savings);
  const roundedDiscretionary = round2(discretionary);
  const outgoings = round2(essentials + discretionary);
  const surplus = round2(income - essentials - discretionary - savings);

  const takeHomeCounted = budget.some(
    (row) => row.linked === "take_home" && !row.notSet && budgetRowMonthly(row) > 0,
  );
  const assumptionNotes = takeHomeCounted ? [...takeHomeLeavesOut] : [];

  const totals: BudgetTotals = {
    income: roundedIncome,
    essentials: roundedEssentials,
    savings: roundedSavings,
    discretionary: roundedDiscretionary,
    outgoings,
    surplus,
    debtPayments: round2(debtPayments),
    hasIncome,
    hasEssentials,
    workings: FIGURE_WORKINGS_BUILT
      ? budgetWorkings({
          budget,
          assumptionNotes,
          roundedIncome,
          roundedEssentials,
          roundedDiscretionary,
          roundedSavings,
          outgoings,
          surplus,
          hasIncome,
        })
      : OMITTED_BUDGET_WORKINGS,
  };
  return takeHomeCounted && takeHomeLeavesOut.length > 0
    ? figureKnown<BudgetTotals>(totals, "assumption", [...takeHomeLeavesOut])
    : figureKnown<BudgetTotals>(totals);
}

interface BudgetWorkingsInput {
  budget: ReadonlyArray<BudgetEntryItem>;
  /** The take-home's assumptions, when a counted take-home line carries them. */
  assumptionNotes: ReadonlyArray<string>;
  roundedIncome: number;
  roundedEssentials: number;
  roundedDiscretionary: number;
  roundedSavings: number;
  outgoings: number;
  surplus: number;
  hasIncome: boolean;
}

/** The budget's workings, from the totals `selectBudgetTotals` has worked out. */
function budgetWorkings({
  budget,
  assumptionNotes,
  roundedIncome,
  roundedEssentials,
  roundedDiscretionary,
  roundedSavings,
  outgoings,
  surplus,
  hasIncome,
}: BudgetWorkingsInput): BudgetWorkings {
  const goingOutTotal = budgetGoingOut({ outgoings });
  const incomeParts: Array<FigureWorkingPart> = [];
  let incomeHasJoint = false;
  let incomeConverted = false;
  for (const row of budget) {
    const monthly = budgetRowMonthly(row);
    // `amount` is signed in the API, so an income row can be negative. Money in counts it, so
    // the working lists it as a part taken away: a gap left by a missing row is never rounding.
    if (!row.isIncome || monthly === 0) {
      continue;
    }
    incomeParts.push({
      labelKey: row.id,
      label: row.name,
      sign: monthly > 0 ? "+" : "-",
      amount: Math.abs(monthly),
    });
    if (row.ownership === "joint") {
      incomeHasJoint = true;
    }
    if (row.frequency === "weekly" || (row.frequency === "annual" && !row.oneOff)) {
      incomeConverted = true;
    }
  }
  const goingOutParts: Array<FigureWorkingPart> = [];
  if (roundedEssentials > 0) {
    goingOutParts.push({
      labelKey: "essentials",
      label: "essential bills and debt",
      sign: "+",
      amount: roundedEssentials,
    });
  }
  if (roundedDiscretionary > 0) {
    goingOutParts.push({
      labelKey: "discretionary",
      label: "other spending",
      sign: "+",
      amount: roundedDiscretionary,
    });
  }
  // Saved: each savings row by name, as money in lists each income row.
  const savedParts: Array<FigureWorkingPart> = [];
  for (const row of budget) {
    const monthly = budgetRowMonthly(row);
    if (row.isIncome || row.category !== SAVINGS_CATEGORY || monthly === 0) {
      continue;
    }
    savedParts.push({
      labelKey: row.id,
      label: row.name,
      sign: monthly > 0 ? "+" : "-",
      amount: Math.abs(monthly),
    });
  }

  const isShort = hasIncome && surplus < 0;
  const hasSaved = roundedSavings > 0;
  const surplusNote = hasSaved
    ? `${BUDGET_SURPLUS_NOTE} ${BUDGET_SURPLUS_SAVED_NOTE}`
    : BUDGET_SURPLUS_NOTE;
  // Saved is its own line beside going out (owner answer 3B): left over is money in less going
  // out less saved, so it is the figure it always was.
  const savedOut: Array<FigureWorkingPart> =
    roundedSavings === 0
      ? []
      : [
          {
            labelKey: "saved",
            label: "saved",
            sign: roundedSavings > 0 ? "-" : "+",
            amount: Math.abs(roundedSavings),
          },
        ];
  // Each part is rounded to the penny on its own, but left over and spending are rounded once
  // from the rows, so the parts can miss by a penny or two: that gap is its own stated part.
  // Left over and short: money in, going out (summed from the rows, rounded once), saved and the
  // total are 4 roundings, so at most 2p (withPenceRounding).
  const SURPLUS_ROUNDINGS = 4;
  const surplusSum = withPenceRounding(
    [
      { labelKey: "moneyIn", label: "money in", sign: "+", amount: roundedIncome },
      { labelKey: "goingOut", label: "going out", sign: "-", amount: goingOutTotal },
      ...savedOut,
    ],
    surplus,
    SURPLUS_ROUNDINGS,
  );
  const surplusWorking: FigureWorking | null = hasIncome
    ? {
        kind: "sum",
        figureLabel: isShort ? "short each month" : "left over each month",
        parts: surplusSum.parts,
        total: surplus,
        resultLabel: isShort ? "each month" : "left over each month",
        // A short budget's left over is below £0: "Left over each month −£80", never "Short −£80".
        resultName: "left over each month",
        notes: withNote([surplusNote, ...assumptionNotes], surplusSum.note),
      }
    : null;
  const shortfallSum = withPenceRounding(
    [
      { labelKey: "goingOut", label: "going out", sign: "+", amount: goingOutTotal },
      ...savedOut.map((p): FigureWorkingPart => ({ ...p, sign: p.sign === "-" ? "+" : "-" })),
      { labelKey: "moneyIn", label: "money in", sign: "-", amount: roundedIncome },
    ],
    Math.abs(surplus),
    SURPLUS_ROUNDINGS,
  );
  const shortfallWorking: FigureWorking | null = isShort
    ? {
        kind: "sum",
        figureLabel: "short each month",
        parts: shortfallSum.parts,
        total: Math.abs(surplus),
        resultLabel: "short each month",
        notes: withNote([surplusNote, ...assumptionNotes], shortfallSum.note),
      }
    : null;
  const outgoingsSum = withPenceRounding(goingOutParts, outgoings);
  const goingOutNotes = withNote(hasSaved ? [GOING_OUT_SAVED_NOTE] : [], outgoingsSum.note);
  const savedSum = withPenceRounding(savedParts, roundedSavings);
  const incomeSum = withPenceRounding(incomeParts, roundedIncome);

  const incomeNotes: Array<string> = [];
  if (incomeConverted) {
    incomeNotes.push("Weekly and yearly entries are shown as a monthly amount.");
  }
  if (incomeHasJoint) {
    incomeNotes.push("Joint income counts your share only.");
  }
  incomeNotes.push(...assumptionNotes);
  if (incomeSum.note) {
    incomeNotes.push(incomeSum.note);
  }

  return {
    surplus: surplusWorking,
    shortfall: shortfallWorking,
    income: hasIncome
      ? {
          kind: "sum",
          figureLabel: "money in each month",
          parts: incomeSum.parts,
          total: roundedIncome,
          resultLabel: "money in each month",
          notes: incomeNotes.length > 0 ? incomeNotes : undefined,
        }
      : null,
    goingOut: {
      kind: "sum",
      figureLabel: "going out each month",
      // The same parts and rounding as spending: going out is that one figure.
      parts: outgoingsSum.parts,
      total: goingOutTotal,
      resultLabel: "going out each month",
      notes: goingOutNotes.length > 0 ? goingOutNotes : undefined,
    },
    outgoings: {
      kind: "sum",
      figureLabel: "spending each month",
      parts: outgoingsSum.parts,
      total: outgoings,
      resultLabel: "spending each month",
      notes: withNote(["Planned savings in your budget are not counted here."], outgoingsSum.note),
    },
    saved:
      savedParts.length > 0
        ? {
            kind: "sum",
            figureLabel: "saved each month",
            parts: savedSum.parts,
            total: roundedSavings,
            resultLabel: "saved each month",
            notes: withNote(
              ["The savings in your budget. They count against what is left over."],
              savedSum.note,
            ),
          }
        : null,
  };
}

/** Where a category sits in the list: the ring's slice order, then the person's own, then savings. */
const LIST_ORDER: ReadonlyArray<string> = ["housing", DEBT_CATEGORY, "bills", "expenses"];

export function budgetListPosition(category: string): number {
  if (category === SAVINGS_CATEGORY) {
    return LIST_ORDER.length + 1;
  }
  const at = LIST_ORDER.indexOf(category);
  return at < 0 ? LIST_ORDER.length : at;
}
