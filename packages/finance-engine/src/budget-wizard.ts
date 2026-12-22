/**
 * Shared BudgetSetupWizard helpers (E12 S15): common budget items, synonym deduplication,
 * linked housing item creation, wizard summary totals, and linkable account choices.
 */
import { budgetLinesInMonth } from "./budget-dates.js";
import type { BudgetMonth } from "./budget-dates.js";
import {
  BUDGET_CHILDREN_CATEGORY,
  BUDGET_HOUSING_CATEGORY,
  BUDGET_INCOME_CATEGORY,
  BUDGET_SYNONYM_GROUPS,
  normaliseEntryName,
} from "./budget-entry-names.js";
import { budgetEntryFromRow } from "./picture/budget-rows.js";
import type { BudgetRowLike } from "./picture/budget-rows.js";
import { figureKnown, figureUnknown } from "./picture/figure.js";
import { budgetRowMonthly } from "./picture/selectors/budget-totals.js";
import type { HousingPayment } from "./picture/selectors/housing-cost.js";
import {
  accountFitsBudgetLink,
  budgetLinkAccountMonthly,
  HOUSING_ROW_NAME,
  withLinkedBudgetRows,
} from "./picture/selectors/linked-budget-rows.js";
import type { BudgetAccountLink } from "./picture/selectors/linked-budget-rows.js";
import type { PortfolioSnapshot } from "./portfolio.js";

/*
 * Synonym groups and the name normaliser live in budget-entry-names (PR 779's groups), so the
 * wizard's "Add common entries", the page's, and the engine's linked take-home and housing rows
 * read one list and never add a second copy of an entry the budget already has under another name.
 */

/** The fields two entries are matched on. `isIncome` puts an entry under income, whatever its category. */
export interface CommonEntryKey {
  name: string;
  category: string;
  isIncome?: boolean;
}

const categoryOf = (entry: CommonEntryKey): string =>
  entry.isIncome ? BUDGET_INCOME_CATEGORY : entry.category.trim().toLowerCase();

/** The name an entry is compared by: its synonym group when it has one, else its own name. */
const matchKey = (entry: CommonEntryKey): string => {
  const category = categoryOf(entry);
  const name = normaliseEntryName(entry.name);
  const group = BUDGET_SYNONYM_GROUPS.findIndex(
    (g) => g.category === category && g.names.includes(name),
  );
  return group >= 0 ? `group:${group}` : `name:${name}`;
};

/** Whether two entries are the same common entry: same category and the same or a synonym name. */
export const isSameCommonEntry = (a: CommonEntryKey, b: CommonEntryKey): boolean =>
  categoryOf(a) === categoryOf(b) && matchKey(a) === matchKey(b);

/** Whether `entries` already holds an entry that is the same common entry as `candidate`. */
export const hasCommonEntry = (
  entries: ReadonlyArray<CommonEntryKey>,
  candidate: CommonEntryKey,
): boolean => entries.some((entry) => isSameCommonEntry(entry, candidate));

/** The fields the wizard creates a common entry with. */
export interface WizardCommonEntryTemplate {
  name: string;
  amount: number;
  category: string;
  frequency: "monthly" | "annual";
  isIncome: boolean;
  isPrimaryIncome: false;
  isEssential: boolean;
  notes: null;
  isDefault: true;
  linkKind?: "housing";
}

const commonItem = (
  name: string,
  category: string,
  isEssential: boolean,
  frequency: WizardCommonEntryTemplate["frequency"] = "monthly",
): WizardCommonEntryTemplate => ({
  name,
  amount: 0,
  category,
  frequency,
  isIncome: false,
  isPrimaryIncome: false,
  isEssential,
  notes: null,
  isDefault: true,
});

/**
 * The wizard's common entries, each with the plain label shown on screen (the saved names are
 * kept as they were, so older budgets still match). Names only: the amount starts at 0 for the
 * person to fill in, so no invented figure reaches budget totals, safe to spend or breathing room
 * (E23).
 */
export const WIZARD_COMMON_ITEMS: ReadonlyArray<{
  label: string;
  entry: WizardCommonEntryTemplate;
  /** A bill only the UK has: left out for a person elsewhere (`wizardCommonItems`). */
  ukOnly?: true;
}> = [
  { label: "Rent or mortgage", entry: commonItem("Rent / Mortgage", "housing", true) },
  { label: "Council tax", entry: commonItem("Council Tax", "bills", true), ukOnly: true },
  { label: "Gas and electricity", entry: commonItem("Gas & Electricity", "bills", true) },
  { label: "Water", entry: commonItem("Water", "bills", true) },
  { label: "Broadband", entry: commonItem("Broadband", "bills", false) },
  { label: "Groceries", entry: commonItem("Groceries", "expenses", true) },
];

/** The common entries offered to a person: all of them under UK rules, else those not UK only. */
export const wizardCommonItems = (ukRules: boolean): typeof WIZARD_COMMON_ITEMS =>
  WIZARD_COMMON_ITEMS.filter((item) => ukRules || !item.ukOnly);

/** The offered entries as the wizard says them: "Rent or mortgage, water and groceries". */
export function wizardCommonItemsInWords(ukRules: boolean): string {
  const names = wizardCommonItems(ukRules).map((item, i) =>
    i === 0 ? item.label : item.label.toLowerCase(),
  );
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""}`;
}

/**
 * The common entries `entries` does not already have, by `hasCommonEntry` (same category and
 * the same or a synonym name), so adding them never
 * duplicates a saved row.
 */
export const missingWizardCommonItems = (
  entries: ReadonlyArray<CommonEntryKey>,
  ukRules = true,
): Array<{ label: string; entry: WizardCommonEntryTemplate }> =>
  wizardCommonItems(ukRules).filter((item) => !hasCommonEntry(entries, item.entry));

const childCost = (
  name: string,
  isEssential: boolean,
  frequency?: WizardCommonEntryTemplate["frequency"],
): { label: string; entry: WizardCommonEntryTemplate } => ({
  label: name,
  entry: commonItem(name, BUDGET_CHILDREN_CATEGORY, isEssential, frequency),
});

/** The line childcare goes in, whether picked from the list below or worked out by the calculator. */
const CHILDCARE_ITEM = childCost("Childcare or nursery", true);

/**
 * The costs for children a person can add, one at a time and never with the common entries: Flump
 * offers them to everyone and never asks who has children. Each starts at 0, as the common entries
 * do. None belongs to one country. Uniform is bought once or twice a year, so it starts yearly.
 */
export const CHILD_COST_ITEMS: ReadonlyArray<{ label: string; entry: WizardCommonEntryTemplate }> =
  [
    CHILDCARE_ITEM,
    childCost("After-school club", false),
    childCost("School meals", true),
    childCost("School uniform", false, "annual"),
    childCost("Children's activities", false),
    childCost("Pocket money", false),
    childCost("Child maintenance", true),
  ];

/**
 * The costs for children `entries` does not already have. A spending entry counts whatever its
 * category, as nursery fees may already sit under Expenses. An income entry never does: child
 * maintenance coming in is not child maintenance paid.
 */
export const missingChildCostItems = (
  entries: ReadonlyArray<CommonEntryKey>,
): typeof CHILD_COST_ITEMS => {
  const spending = entries.flatMap((entry) =>
    categoryOf(entry) === BUDGET_INCOME_CATEGORY
      ? []
      : [{ name: entry.name, category: BUDGET_CHILDREN_CATEGORY }],
  );
  return CHILD_COST_ITEMS.filter((item) => !hasCommonEntry(spending, item.entry));
};

/** Where a childcare estimate goes in a budget, for a form the person checks and saves. */
export interface ChildcareBudgetPlan<Row> {
  /** The person's own childcare line with no amount yet, which the estimate fills. Null to add one. */
  fill: Row | null;
  /** The line to add when there is none to fill. */
  entry: WizardCommonEntryTemplate;
  /** Childcare a month already in the budget when a line is added beside it, else 0. */
  alreadyMonthly: number;
}

/**
 * Where a calculator's childcare estimate goes among the saved rows. "Costs for children" adds the
 * line at 0, so a line like that is filled in rather than doubled. A line with an amount is never
 * written over: the calculator works out one child at a time, so it may be another child's.
 * Nor is a joint line filled, as only a share of what is typed there counts, or one with a start,
 * an end or later amounts: the form shows neither. `month` is the month the page counts.
 */
export function childcareBudgetPlan<Row extends BudgetRowLike>(
  rows: ReadonlyArray<Row>,
  month: BudgetMonth,
): ChildcareBudgetPlan<Row> {
  const childcare = rows.flatMap((row) => {
    const entry = budgetEntryFromRow(row);
    // A linked line reads its amount from somewhere else, and money coming in is not a cost.
    return entry.linkKind === undefined &&
      categoryOf(entry) !== BUDGET_INCOME_CATEGORY &&
      isSameCommonEntry(
        { name: entry.name, category: BUDGET_CHILDREN_CATEGORY },
        CHILDCARE_ITEM.entry,
      )
      ? [{ row, entry }]
      : [];
  });
  const fill =
    childcare.find(
      ({ entry }) =>
        entry.amount === 0 &&
        entry.ownership === "sole" &&
        !entry.startMonth &&
        !entry.endMonth &&
        !entry.amountChanges,
    )?.row ?? null;
  return {
    fill,
    entry: CHILDCARE_ITEM.entry,
    alreadyMonthly: fill
      ? 0
      : budgetLinesInMonth(
          childcare.map(({ entry }) => entry),
          month,
        ).reduce((sum, entry) => sum + budgetRowMonthly(entry), 0),
  };
}

/**
 * Builds the entry payload for adding a common item in the wizard, linking the housing item to
 * saved housing payment when one is known and no linked housing entry exists yet.
 */
export function buildWizardCommonEntryPayload(
  item: { entry: WizardCommonEntryTemplate },
  housingPayment: HousingPayment | null,
  existingEntries: ReadonlyArray<{ linkKind?: string | null }>,
): WizardCommonEntryTemplate {
  // With a housing payment saved, the housing item is linked to it (audit slice 5): it reads the
  // rent or mortgage payment, so there is nothing to retype and nothing to go stale. The budget
  // allows one linked housing line, so only when none is there yet.
  const linkHousing =
    item.entry.category === BUDGET_HOUSING_CATEGORY &&
    housingPayment !== null &&
    !existingEntries.some((e) => e.linkKind === "housing");
  return linkHousing && housingPayment
    ? {
        ...item.entry,
        name: HOUSING_ROW_NAME[housingPayment.kind],
        isEssential: true,
        linkKind: "housing",
      }
    : item.entry;
}

export interface WizardTotals {
  resolvedRows: ReturnType<typeof withLinkedBudgetRows>["rows"];
  linkNotSet: boolean;
  takeHomeLinked: boolean;
  takeHomeInBudget: boolean;
  totalIncome: number | null;
  totalExpenses: number | null;
  surplus: number | null;
}

/** Summary totals and resolved rows for `BudgetSetupWizard`. */
export function selectBudgetWizardTotals(
  entries: ReadonlyArray<BudgetRowLike>,
  opts: {
    monthlyTakeHome: number | null;
    housingPayment: HousingPayment | null;
    accounts: Pick<PortfolioSnapshot, "getResolvedAccounts"> | null;
    /** The month the totals are for (`getUkMonth`), as on the page. */
    month: BudgetMonth;
  },
): WizardTotals {
  // The totals count what the page counts: the entries as they stand, resolved by the engine's
  // linked-lines selector (owner items 7 and 33b), so a take-home or housing line the engine adds,
  // or a line linked to a saved figure, is in them. A linked line whose figure is not set makes
  // them unknown, never short by it (decision 1).
  const resolvedRows = withLinkedBudgetRows(
    entries.map((e, i) => budgetEntryFromRow(e, i)),
    {
      takeHome: opts.monthlyTakeHome
        ? figureKnown({ monthly: opts.monthlyTakeHome })
        : figureUnknown(["annualSalary"], "not-set"),
      housing: opts.housingPayment,
      accounts: opts.accounts,
      month: opts.month,
    },
  ).rows;
  const linkNotSet = resolvedRows.some((r) => r.notSet);
  // A take-home line standing in for an entry the person linked (not one the engine added).
  const takeHomeLinked = resolvedRows.some(
    (r) => r.linked === "take_home" && r.linkedRowId !== undefined && !r.notSet,
  );
  // The take-home is in the budget through its line in the rows, or (with no income entries yet) it
  // is added as soon as the budget has an entry. Otherwise it is left out until the person chooses.
  const takeHomeInBudget =
    resolvedRows.some((r) => r.linked === "take_home" && !r.notSet) ||
    !entries.some((e) => e.isIncome);
  let totalIncome: number | null = null;
  let totalExpenses: number | null = null;
  if (!linkNotSet) {
    let incomeSum = 0;
    let expenseSum = 0;
    for (const r of resolvedRows) {
      const monthly = budgetRowMonthly(r);
      if (r.isIncome) {
        incomeSum += monthly;
      } else {
        expenseSum += monthly;
      }
    }
    totalIncome = incomeSum;
    totalExpenses = expenseSum;
  }
  const surplus =
    totalIncome === null || totalExpenses === null ? null : totalIncome - totalExpenses;

  return {
    resolvedRows,
    linkNotSet,
    takeHomeLinked,
    takeHomeInBudget,
    totalIncome,
    totalExpenses,
    surplus,
  };
}

export interface WizardAccountChoice {
  id: string;
  name: string;
  monthly: number;
}

/** Accounts with a saved monthly amount that no budget entry is linked to yet. */
export function selectWizardAccountChoices(
  link: BudgetAccountLink,
  accounts: Pick<PortfolioSnapshot, "getResolvedAccounts"> | null,
  entries: ReadonlyArray<{ linkAccountId?: string | null }>,
): Array<WizardAccountChoice> {
  const linkedAccountIds = new Set<string>();
  for (const e of entries) {
    if (e.linkAccountId) {
      linkedAccountIds.add(e.linkAccountId);
    }
  }
  return (accounts?.getResolvedAccounts() ?? []).flatMap((account) => {
    const monthly = budgetLinkAccountMonthly(account);
    return accountFitsBudgetLink(link, account.rawType) &&
      !linkedAccountIds.has(account.id) &&
      monthly !== null &&
      monthly > 0
      ? [{ id: account.id, name: account.name, monthly }]
      : [];
  });
}
