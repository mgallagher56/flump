import type { BudgetEntryItem } from "../../ai-context-pack.js";
import { formatWorkingPounds, withPenceRounding } from "../../figure-working.js";
import type { FigureWorking, FigureWorkingPart } from "../../figure-working.js";
import { FIGURE_WORKINGS_BUILT, OMITTED_FIGURE_WORKING } from "../../figure-workings-switch.js";
import type { PortfolioSnapshot } from "../../portfolio.js";
import { calculateSafeToSpend } from "../../safe-to-spend-allowance.js";
import { figureKnown, figureUnknown, isFigureKnown } from "../figure.js";
import type { Figure } from "../figure.js";
import type { MissingKey } from "../input.js";
import { selectBudgetTotals } from "./budget-totals.js";
import { essentialCommitments } from "./commitments.js";
import type { EssentialCommitments } from "./commitments.js";
import type { TakeHome } from "./take-home.js";

export interface SafeToSpend {
  weekly: number;
  daily: number;
  /** Monthly amount free to spend, never below 0. */
  monthly: number;
  /** How far commitments and planned savings go past income each month; 0 when they fit. */
  monthlyShortfall: number;
  /**
   * The income safe to spend starts from: the budget's income, the same figure "left over each
   * month" starts from (the linked take-home line when the person has it, or the income lines they
   * typed). Pounds a month.
   */
  incomeMonthly: number;
  plannedSavings: number;
  commitments: EssentialCommitments;
  working: FigureWorking;
}

export const ESTIMATED_MINIMUMS_NOTE =
  "Some debt minimum payments are estimates because none is saved.";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Safe to spend (owner decision D-6-A): income less essentials, debt minimums and planned savings,
 * per week. The income is the budget's income (system audit slice 5, link L34): the linked
 * take-home line when the person chose it (or the engine added it to a budget with no income
 * lines), or the income lines the person typed. So safe to spend and "left over each month" start
 * from the same figure, and a typed take-home stays the person's own. With no income in the
 * budget it is unknown: never a guessed share of salary.
 */
export function selectSafeToSpend(
  takeHome: Figure<TakeHome>,
  budget: ReadonlyArray<BudgetEntryItem>,
  snapshot: PortfolioSnapshot,
): Figure<SafeToSpend> {
  const totals = selectBudgetTotals(budget);
  if (!isFigureKnown(totals) || !totals.value.hasIncome) {
    // The budget has no income to start from. Without a salary the take-home line cannot fill it.
    // A take-home the engine cannot work out for the year (unsupported, or refused because the
    // year's rates are not published) passes through with its reason and notice.
    if (
      !isFigureKnown(takeHome) &&
      (takeHome.reason === "unsupported-year" || takeHome.reason === "rates-not-published")
    ) {
      return figureUnknown([], takeHome.reason, takeHome.notice);
    }
    const missing = new Set<MissingKey>(isFigureKnown(takeHome) ? [] : takeHome.missing);
    if (!isFigureKnown(totals)) {
      for (const key of totals.missing) {
        missing.add(key);
      }
    } else {
      missing.add("budgetIncome");
      if (!totals.value.hasEssentials) {
        missing.add("budgetEssentials");
      }
    }
    return figureUnknown([...missing], "not-set");
  }
  if (!totals.value.hasEssentials) {
    return figureUnknown(["budgetEssentials"], "not-set");
  }

  const commitments = essentialCommitments(budget, snapshot);
  const plannedSavings = totals.value.savings;
  const incomeMonthly = totals.value.income;
  const result = calculateSafeToSpend(
    incomeMonthly,
    commitments.essentialsExcludingDebt + plannedSavings,
    commitments.debtCommitment,
    0,
  );
  const gap = incomeMonthly - commitments.total - plannedSavings;
  // The take-home's own assumptions apply only when its linked line is part of the income.
  const takeHomeCounted = budget.some((row) => row.linked === "take_home" && !row.notSet);
  const assumptions =
    takeHomeCounted && isFigureKnown(takeHome) ? [...(takeHome.assumptions ?? [])] : [];
  if (commitments.minimumsEstimated && commitments.debtCommitment === commitments.accountMinimums) {
    assumptions.push(ESTIMATED_MINIMUMS_NOTE);
  }

  return figureKnown<SafeToSpend>(
    {
      weekly: result.weeklyAllowance,
      daily: result.dailyAllowance,
      monthly: result.monthlyDiscretionary,
      monthlyShortfall: gap < 0 ? round2(-gap) : 0,
      incomeMonthly,
      plannedSavings,
      commitments,
      working: FIGURE_WORKINGS_BUILT
        ? safeToSpendWorking({
            commitments,
            assumptions,
            gap,
            incomeMonthly,
            plannedSavings,
            monthlyDiscretionary: result.monthlyDiscretionary,
          })
        : OMITTED_FIGURE_WORKING,
    },
    assumptions.length > 0 ? "assumption" : "derived",
    assumptions,
  );
}

interface SafeToSpendWorkingInput {
  commitments: EssentialCommitments;
  assumptions: ReadonlyArray<string>;
  gap: number;
  incomeMonthly: number;
  plannedSavings: number;
  monthlyDiscretionary: number;
}

/** The safe-to-spend working, from the figures `selectSafeToSpend` has worked out. */
function safeToSpendWorking({
  commitments,
  assumptions,
  gap,
  incomeMonthly,
  plannedSavings,
  monthlyDiscretionary,
}: SafeToSpendWorkingInput): FigureWorking {
  const deductionNotes = [...assumptions];
  if (
    commitments.debtCommitment > 0 &&
    commitments.debtCommitment === commitments.accountMinimums &&
    commitments.budgetDebtPayments > 0
  ) {
    deductionNotes.push("Debt minimums count once between your budget and debt accounts.");
  }

  let working: FigureWorking;
  if (gap >= 0) {
    const parts: Array<FigureWorkingPart> = [
      { labelKey: "moneyIn", label: "money in", sign: "+", amount: incomeMonthly },
    ];
    if (commitments.essentialsExcludingDebt > 0) {
      parts.push({
        labelKey: "essentials",
        label: "essential bills",
        sign: "-",
        amount: commitments.essentialsExcludingDebt,
      });
    }
    if (commitments.debtCommitment > 0) {
      parts.push({
        labelKey: "debt",
        label: "debt payments",
        sign: "-",
        amount: commitments.debtCommitment,
      });
    }
    if (plannedSavings > 0) {
      parts.push({
        labelKey: "savings",
        label: "planned savings",
        sign: "-",
        amount: plannedSavings,
      });
    }
    const sum = withPenceRounding(parts, monthlyDiscretionary);
    const sumNotes = sum.note ? [...deductionNotes, sum.note] : deductionNotes;
    working = {
      kind: "sum",
      figureLabel: "safe to spend",
      resultName: "safe to spend a month",
      parts: sum.parts,
      total: monthlyDiscretionary,
      resultLabel: "safe to spend a month",
      notes: sumNotes.length > 0 ? sumNotes : undefined,
    };
  } else {
    const totalCommitments = round2(commitments.total + plannedSavings);
    // Pence when whole pounds would read the same and hide which is larger.
    const floorShowsPence = Math.round(totalCommitments) <= Math.round(incomeMonthly);
    working = {
      kind: "formula",
      figureLabel: "safe to spend",
      // No subtraction is written: the engine floors the figure at £0, so the sentence says the
      // commitments are more than money in and that safe to spend stops at £0 (F4).
      sentence: `Essential bills, debt and savings of ${formatWorkingPounds(totalCommitments, { showPence: floorShowsPence })} are more than money in of ${formatWorkingPounds(incomeMonthly, { showPence: floorShowsPence })}, so safe to spend stops at ${formatWorkingPounds(0)} a month.`,
      // No subtraction here either: the lines are the two amounts, and the answer stops at £0.
      lines: [
        {
          label: "Money in",
          amount: formatWorkingPounds(incomeMonthly, { showPence: floorShowsPence }),
        },
        {
          label: "Essential bills, debt and savings",
          amount: formatWorkingPounds(totalCommitments, { showPence: floorShowsPence }),
        },
      ],
      result: { label: "Safe to spend a month", amount: formatWorkingPounds(0) },
      layoutNotes: [
        `Bills, debt and savings are more than money in, so this stops at ${formatWorkingPounds(0)}.`,
        ...deductionNotes,
      ],
      total: 0,
      notes: deductionNotes.length > 0 ? deductionNotes : undefined,
    };
  }
  return working;
}
