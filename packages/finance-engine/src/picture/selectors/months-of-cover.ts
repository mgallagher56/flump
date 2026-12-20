import { countsTowardBreathingRoom } from "../../account-category.js";
import type { BudgetEntryItem } from "../../ai-context-pack.js";
import {
  breathingRoomPhrase,
  breathingRoomValue,
  describeBreathingRoom,
} from "../../breathing-room-wording.js";
import { formatWorkingPounds, withPenceRounding } from "../../figure-working.js";
import type { FigureWorking, FigureWorkingPart } from "../../figure-working.js";
import { FIGURE_WORKINGS_BUILT, OMITTED_FIGURE_WORKING } from "../../figure-workings-switch.js";
import type { PortfolioSnapshot } from "../../portfolio.js";
import { figureKnown, figureUnknown, isFigureKnown } from "../figure.js";
import type { Figure } from "../figure.js";
import { selectBudgetTotals } from "./budget-totals.js";
import { essentialCommitments } from "./commitments.js";
import type { EssentialCommitments } from "./commitments.js";
import { ESTIMATED_MINIMUMS_NOTE } from "./safe-to-spend.js";

export interface MonthsOfCoverWorkings {
  months: FigureWorking;
  liquidCash: FigureWorking;
  monthlyEssentials: FigureWorking;
}

const OMITTED_MONTHS_OF_COVER_WORKINGS: MonthsOfCoverWorkings = {
  months: OMITTED_FIGURE_WORKING,
  liquidCash: OMITTED_FIGURE_WORKING,
  monthlyEssentials: OMITTED_FIGURE_WORKING,
};

export interface MonthsOfCover {
  /** Liquid cash over monthly essential commitments, to one decimal place. */
  months: number;
  /**
   * Current, savings and investment balances (`countsTowardBreathingRoom`), each at least 0 (an
   * overdraft is debt, not netted here).
   */
  liquidCash: number;
  /**
   * Monthly essential commitments (the ones safe to spend uses) plus essential savings rows
   * (owner item 28).
   */
  monthlyEssentials: number;
  commitments: EssentialCommitments;
  workings: MonthsOfCoverWorkings;
}

const LIQUID_CASH_NOTE =
  "Current, savings and investment accounts count at your share. Pensions and overdrawn accounts are left out.";

/**
 * The one place the ratio is worked out and rounded (one decimal place). The saved figure and any
 * what-if illustration of it both call this, so an untouched illustration cannot drift from the
 * saved figure. Returns null when there is nothing to pay each month: never infinity.
 */
export function monthsOfCoverFor(moneyToDrawOn: number, monthlyEssentials: number): number | null {
  if (!(monthlyEssentials > 0)) {
    return null;
  }
  return Math.round((Math.max(0, moneyToDrawOn) / monthlyEssentials) * 10) / 10;
}

/**
 * Breathing room on screen ("months of cover" and "emergency runway" internally): how long current, savings and investment balances would cover essential
 * commitments if income stopped. Current, savings and investment accounts count; pensions do not. Saved data only: no account preference, no scenario inputs.
 */
export function selectMonthsOfCover(
  budget: ReadonlyArray<BudgetEntryItem>,
  snapshot: PortfolioSnapshot,
): Figure<MonthsOfCover> {
  // Income plays no part in months of cover, so a take-home line that is Not set does not make it
  // unknown. A Not set housing line still does: housing is an essential.
  const totals = selectBudgetTotals(budget.filter((row) => !(row.notSet && row.isIncome)));
  if (!isFigureKnown(totals)) {
    return figureUnknown(["budget"], "not-set");
  }
  // No essential spending entered (or only £0 suggestions): unknown, never "infinite". The same
  // rule as safe to spend, so the two figures are known or unknown together.
  if (!totals.value.hasEssentials) {
    return figureUnknown(["budgetEssentials"], "not-set");
  }
  const commitments = essentialCommitments(budget, snapshot);
  const liquidCash = snapshot.getBreathingRoomFunds();
  // An essential savings row is a saving the person would keep paying, so it is covered too.
  const monthlyEssentials =
    Math.round((commitments.total + commitments.essentialSavings) * 100) / 100;
  const months = monthsOfCoverFor(liquidCash, monthlyEssentials) ?? 0;

  return figureKnown<MonthsOfCover>({
    months,
    liquidCash,
    monthlyEssentials,
    commitments,
    workings: FIGURE_WORKINGS_BUILT
      ? monthsOfCoverWorkings(snapshot, commitments, { months, liquidCash, monthlyEssentials })
      : OMITTED_MONTHS_OF_COVER_WORKINGS,
  });
}

/**
 * How the shown figure is rounded under a year, so the division need not land on it exactly. From
 * a year it says nothing: "Shown in whole months, rounded down" was taken out (owner, 20 Dec 2026).
 */
function breathingRoomRoundingNote(months: number): Array<string> {
  if (describeBreathingRoom(months)?.leadIn !== "About") {
    return [];
  }
  // 11.75 to 11.9 round up to "About 1 year": that is still the nearest half month.
  return Math.round(Math.max(0, months) * 10) / 10 < 12 ? ["Shown to the nearest half month."] : [];
}

/** The three breathing-room workings, from the figures `selectMonthsOfCover` has worked out. */
function monthsOfCoverWorkings(
  snapshot: PortfolioSnapshot,
  commitments: EssentialCommitments,
  {
    months,
    liquidCash,
    monthlyEssentials,
  }: Pick<MonthsOfCover, "months" | "liquidCash" | "monthlyEssentials">,
): MonthsOfCoverWorkings {
  const liquidParts: Array<FigureWorkingPart> = snapshot
    .getResolvedAccounts()
    .filter((a) => countsTowardBreathingRoom(a.category) && a.nominalBalance > 0)
    .map((a) => ({
      labelKey: a.id,
      label: a.name,
      sign: "+",
      amount: a.nominalBalance,
    }));

  const essParts: Array<FigureWorkingPart> = [];
  if (commitments.essentialsExcludingDebt > 0) {
    essParts.push({
      labelKey: "essentials",
      label: "essential bills",
      sign: "+",
      amount: commitments.essentialsExcludingDebt,
    });
  }
  if (commitments.debtCommitment > 0) {
    essParts.push({
      labelKey: "debt",
      label: "debt minimum payments",
      sign: "+",
      amount: commitments.debtCommitment,
    });
  }
  if (commitments.essentialSavings > 0) {
    essParts.push({
      labelKey: "essentialSavings",
      label: "essential savings",
      sign: "+",
      amount: commitments.essentialSavings,
    });
  }

  const essSum = withPenceRounding(essParts, monthlyEssentials);
  const essNotes: Array<string> = [];
  if (commitments.minimumsEstimated && commitments.debtCommitment === commitments.accountMinimums) {
    essNotes.push(ESTIMATED_MINIMUMS_NOTE);
  }
  if (
    commitments.debtCommitment > 0 &&
    commitments.debtCommitment === commitments.accountMinimums &&
    commitments.budgetDebtPayments > 0
  ) {
    essNotes.push("Debt minimums count once between your budget and debt accounts.");
  }
  if (essSum.note) {
    essNotes.push(essSum.note);
  }

  return {
    months: {
      kind: "formula",
      figureLabel: "breathing room",
      // With nothing to draw on there is no division to show, so none is written (F5).
      sentence:
        liquidCash > 0
          ? `${formatWorkingPounds(liquidCash)} money to draw on divided by ${formatWorkingPounds(monthlyEssentials)} essential spending a month = ${breathingRoomPhrase(months)}.`
          : `With no money to draw on, 0 months of ${formatWorkingPounds(monthlyEssentials)} essential spending a month are covered.`,
      total: months,
      notes: [LIQUID_CASH_NOTE],
      // With nothing to draw on, the sentence alone reads best, so no lines are laid out.
      lines:
        liquidCash > 0
          ? [
              { label: "Money to draw on", amount: formatWorkingPounds(liquidCash) },
              {
                op: "\u00f7",
                label: "Essential spending a month",
                amount: formatWorkingPounds(monthlyEssentials),
              },
            ]
          : undefined,
      result:
        liquidCash > 0
          ? { label: "Breathing room", amount: breathingRoomValue(months) }
          : undefined,
      layoutNotes: [...breathingRoomRoundingNote(months), LIQUID_CASH_NOTE],
    },
    liquidCash: {
      kind: "sum",
      figureLabel: "money to draw on",
      parts: liquidParts,
      total: liquidCash,
      resultLabel: "to draw on",
      notes: [LIQUID_CASH_NOTE],
    },
    monthlyEssentials: {
      kind: "sum",
      figureLabel: "essential spending each month",
      parts: essSum.parts,
      total: monthlyEssentials,
      resultLabel: "in essential spending each month",
      notes: essNotes.length > 0 ? essNotes : undefined,
    },
  };
}
