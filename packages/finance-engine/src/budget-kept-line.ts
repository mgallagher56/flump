/**
 * Keeping a saved figure in the budget when the person adds an entry of their own.
 *
 * Flump adds a take-home or housing line from the saved figure only until the first of the person's
 * own rows of that kind starts (`withLinkedBudgetRows`). So adding one that counts now ("Child
 * benefit") would drop the figure they were looking at: the line is first saved as a row linked to
 * the saved figure, and stays.
 */
import { budgetLineTiming } from "./budget-dates.js";
import type { BudgetLineDates, BudgetMonth } from "./budget-dates.js";
import { BUDGET_HOUSING_CATEGORY, BUDGET_INCOME_CATEGORY } from "./budget-entry-names.js";
import type { Figure } from "./picture/figure.js";
import type { HousingPayment } from "./picture/selectors/housing-cost.js";
import { HOUSING_ROW_NAME } from "./picture/selectors/linked-budget-rows.js";
import type { TakeHome } from "./picture/selectors/take-home.js";

/** A new saved row that reads a saved figure. Its stored amount is £0 and never read. */
export interface LinkedBudgetEntry {
  category: string;
  name: string;
  amount: 0;
  frequency: "monthly";
  isIncome: boolean;
  isEssential: true;
  ownership: "sole";
  sharePercent: null;
  linkKind: "take_home" | "housing";
  /** Set where one of their own rows already starts later: the line counts up to the month before. */
  endMonth?: BudgetMonth;
}

export function linkedBudgetEntry(
  link: LinkedBudgetEntry["linkKind"],
  kind: HousingPayment["kind"] | null,
  endMonth?: BudgetMonth | null,
): LinkedBudgetEntry {
  const isIncome = link === "take_home";
  const entry: LinkedBudgetEntry = {
    category: isIncome ? BUDGET_INCOME_CATEGORY : BUDGET_HOUSING_CATEGORY,
    name: isIncome ? "Take-home pay" : HOUSING_ROW_NAME[kind ?? "rent"],
    amount: 0,
    frequency: "monthly",
    isIncome,
    isEssential: true,
    ownership: "sole",
    sharePercent: null,
    linkKind: link,
  };
  return endMonth ? { ...entry, endMonth } : entry;
}

interface OwnEntry extends BudgetLineDates {
  category: string;
  isIncome: boolean;
  linkKind?: string | null;
  oneOff?: boolean | null;
}

/** A saved line with a change put in, when it stops being a one-off; null for any other change. */
export function lineNowRepeating<E extends OwnEntry>(
  saved: E | undefined,
  update: Partial<OwnEntry>,
): OwnEntry | null {
  return saved?.oneOff && update.oneOff === false
    ? { ...saved, startMonth: null, endMonth: null, ...update }
    : null;
}

/**
 * The linked row to save before `entry`, or null when none is needed: the entry is itself linked,
 * is not income or housing, starts later (the line then counts up to the month before it by
 * itself), the budget is empty, or Flump adds no line of that kind. `saved` is the rows as of the
 * last write; `lines` the figures as last worked out.
 */
export function linkedLineToKeep(
  entry: OwnEntry,
  saved: ReadonlyArray<OwnEntry>,
  lines: {
    takeHome: Figure<TakeHome>;
    housingPayment: HousingPayment | null;
    everyMonth: ReadonlyArray<{
      linked?: string | null;
      linkedRowId?: string | null;
      endMonth?: BudgetMonth | null;
    }>;
  },
  month: BudgetMonth,
): LinkedBudgetEntry | null {
  if (
    entry.linkKind ||
    entry.oneOff ||
    saved.length === 0 ||
    budgetLineTiming(entry, month) === "upcoming"
  ) {
    return null;
  }
  // The engine's own rule for adding the line: every saved row of the kind has yet to start.
  const lineShows = (ofKind: (row: OwnEntry) => boolean) =>
    saved.every(
      (row) =>
        row.oneOff ||
        !ofKind(row) ||
        (!row.linkKind && budgetLineTiming(row, month) === "upcoming"),
    );
  const keep = (link: LinkedBudgetEntry["linkKind"], kind: HousingPayment["kind"] | null) =>
    linkedBudgetEntry(
      link,
      kind,
      lines.everyMonth.find((line) => line.linked === link && !line.linkedRowId)?.endMonth,
    );
  if (entry.isIncome) {
    return lines.takeHome.status === "known" && lineShows((row) => row.isIncome)
      ? keep("take_home", null)
      : null;
  }
  const isHousing = (row: OwnEntry) => !row.isIncome && row.category === BUDGET_HOUSING_CATEGORY;
  return isHousing(entry) && lines.housingPayment && lineShows(isHousing)
    ? keep("housing", lines.housingPayment.kind)
    : null;
}
