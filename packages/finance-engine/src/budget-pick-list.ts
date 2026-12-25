import {
  BUDGET_CHILDREN_CATEGORY,
  BUDGET_INCOME_CATEGORY,
  BUDGET_SAVINGS_CATEGORY,
  normaliseEntryName,
} from "./budget-entry-names.js";
import { CHILD_COST_ITEMS, commonItem, hasCommonEntry } from "./budget-wizard.js";
import type { CommonEntryKey, WizardCommonEntryTemplate } from "./budget-wizard.js";

/** A section of the tick list. "own" holds what the person typed. */
export type BudgetPickGroupKey =
  | "home"
  | "bills"
  | "everyday"
  | "travel"
  | "occasional"
  | "children"
  | "pets"
  | "own";

/** A cost to tick: `label` is what is shown, and is never used twice in the list. */
export interface BudgetPickItem {
  label: string;
  entry: WizardCommonEntryTemplate;
}

/** The items of one section, each saying whether the budget already has it. */
export interface BudgetPickGroup {
  key: BudgetPickGroupKey;
  items: ReadonlyArray<BudgetPickItem & { inBudget: boolean }>;
}

/** What the person has ticked, by label, and the costs they typed themselves. */
export interface BudgetPicks {
  ticked: ReadonlySet<string>;
  own: ReadonlyArray<string>;
  /** What is in the "Add something else" field, not on the list yet. */
  typing?: string;
}

/** Nothing ticked: how the list always starts. */
export const NO_BUDGET_PICKS: BudgetPicks = { ticked: new Set(), own: [] };

type ListedItem = BudgetPickItem & { only?: "uk" | "elsewhere" };

const pick = (
  name: string,
  category: "housing" | "bills" | "expenses",
  essential: "essential" | "flexible",
  frequency: WizardCommonEntryTemplate["frequency"] = "monthly",
  over: Partial<Pick<ListedItem, "label" | "only">> = {},
): ListedItem => ({
  label: name,
  entry: commonItem(name, category, essential === "essential", frequency),
  ...over,
});

const LISTED: ReadonlyArray<{ key: BudgetPickGroupKey; items: ReadonlyArray<ListedItem> }> = [
  {
    key: "home",
    items: [
      pick("Rent / Mortgage", "housing", "essential", "monthly", { label: "Rent or mortgage" }),
      pick("Home insurance", "bills", "essential", "annual"),
    ],
  },
  {
    key: "bills",
    items: [
      pick("Council Tax", "bills", "essential", "monthly", { label: "Council tax", only: "uk" }),
      pick("Gas & Electricity", "bills", "essential", "monthly", { label: "Gas and electricity" }),
      pick("Water", "bills", "essential"),
      pick("Broadband", "bills", "flexible"),
      pick("Mobile phone", "bills", "essential"),
      pick("TV licence", "bills", "essential", "annual", { only: "uk" }),
      pick("Streaming and subscriptions", "expenses", "flexible"),
    ],
  },
  {
    key: "everyday",
    items: [
      pick("Groceries", "expenses", "essential"),
      pick("Eating out and takeaways", "expenses", "flexible"),
      pick("Clothes and shoes", "expenses", "flexible"),
      pick("Haircuts", "expenses", "flexible"),
    ],
  },
  {
    key: "travel",
    items: [
      pick("Fuel", "expenses", "essential"),
      pick("Car insurance", "bills", "essential", "annual"),
      pick("Car tax", "bills", "essential", "annual", { only: "uk" }),
      pick("MOT and car repairs", "expenses", "essential", "annual", { only: "uk" }),
      pick("Car servicing and repairs", "expenses", "essential", "annual", { only: "elsewhere" }),
      pick("Bus and train fares", "expenses", "essential"),
    ],
  },
  {
    key: "occasional",
    items: [
      pick("Birthdays and Christmas", "expenses", "flexible", "annual"),
      pick("Holidays", "expenses", "flexible", "annual"),
      pick("Dentist and glasses", "expenses", "essential", "annual"),
      pick("Gym or sports", "expenses", "flexible"),
    ],
  },
  { key: "children", items: CHILD_COST_ITEMS },
  {
    key: "pets",
    items: [
      pick("Pet food", "expenses", "essential"),
      pick("Pet insurance", "bills", "essential"),
      pick("Vet bills", "expenses", "essential", "annual"),
    ],
  },
];

const ownItem = (name: string): BudgetPickItem => ({
  label: name,
  entry: { ...commonItem(name, "expenses", false), isDefault: false },
});

/** The app's own spending categories, where a short name means what it says. */
const PLAIN_CATEGORIES: ReadonlySet<string> = new Set(["housing", "bills", "expenses", "living"]);

/** Names that mean something else in a category the person made: "Food" in "Pets". */
const UNCLEAR_NAMES: ReadonlySet<string> = new Set([
  "food",
  "gas",
  "insurance",
  "mobile",
  "mortgage",
  "phone",
  "rent",
  "shoes",
  "sports",
]);

const spending = (entries: ReadonlyArray<CommonEntryKey>): ReadonlyArray<CommonEntryKey> =>
  entries.filter((entry) => !entry.isIncome && entry.category !== BUDGET_INCOME_CATEGORY);

/** Whether `name` is this listed cost, by its own name or another name for it. */
const isCalled = (name: string, { entry }: BudgetPickItem): boolean =>
  hasCommonEntry([{ name, category: entry.category }], entry);

/** Whether a saved row is this listed cost. Money put aside for it is not, and nor is a child's. */
const isSaved = (row: CommonEntryKey, item: BudgetPickItem): boolean => {
  const category = row.category.toLowerCase();
  if (category === BUDGET_SAVINGS_CATEGORY || !isCalled(row.name, item)) {
    return false;
  }
  if (item.entry.category === BUDGET_CHILDREN_CATEGORY) {
    return true;
  }
  return (
    category !== BUDGET_CHILDREN_CATEGORY &&
    (PLAIN_CATEGORIES.has(category) || !UNCLEAR_NAMES.has(normaliseEntryName(row.name)))
  );
};

const sameName = (a: string, b: string): boolean => normaliseEntryName(a) === normaliseEntryName(b);

/** The tick list for a budget holding `entries`, with the person's own costs in a last section. */
export function budgetPickGroups(
  entries: ReadonlyArray<CommonEntryKey>,
  ukRules: boolean,
  own: ReadonlyArray<string> = [],
): ReadonlyArray<BudgetPickGroup> {
  const rows = spending(entries);
  const elsewhere = ukRules ? "elsewhere" : "uk";
  const listed = LISTED.map(({ key, items }) => ({
    key,
    items: items.flatMap((item) =>
      item.only === elsewhere
        ? []
        : [
            {
              label: item.label,
              entry: item.entry,
              inBudget: rows.some((row) => isSaved(row, item)),
            },
          ],
    ),
  }));
  if (own.length === 0) {
    return listed;
  }
  const typed = own.map((name) => ({
    ...ownItem(name),
    inBudget: rows.some((row) => sameName(row.name, name)),
  }));
  return [...listed, { key: "own", items: typed }];
}

/** The ticked costs the budget does not have yet, in the order of the list. */
export const pickedBudgetItems = (
  groups: ReadonlyArray<BudgetPickGroup>,
  ticked: ReadonlySet<string>,
): ReadonlyArray<BudgetPickItem> =>
  groups.flatMap((group) => group.items.filter((item) => !item.inBudget && ticked.has(item.label)));

/** How many of a section are ticked, and whether there is anything in it left to tick. */
export function budgetPickGroupTicks(
  group: BudgetPickGroup,
  ticked: ReadonlySet<string>,
): { ticked: number; open: number } {
  const offered = group.items.filter((item) => !item.inBudget);
  const count = offered.filter((item) => ticked.has(item.label)).length;
  return { ticked: count, open: offered.length - count };
}

/** `ticked` with these labels put in or taken out. */
export function withBudgetPicks(
  ticked: ReadonlySet<string>,
  labels: ReadonlyArray<string>,
  on: boolean,
): ReadonlySet<string> {
  const next = new Set(ticked);
  for (const label of labels) {
    if (on) {
      next.add(label);
    } else {
      next.delete(label);
    }
  }
  return next;
}

/** `picks` with every cost of a section the budget lacks ticked, or with all of them cleared. */
export const withBudgetPickGroup = (
  picks: BudgetPicks,
  group: BudgetPickGroup,
  on: boolean,
): BudgetPicks => ({
  ...picks,
  ticked: withBudgetPicks(
    picks.ticked,
    group.items.flatMap((item) => (item.inBudget ? [] : [item.label])),
    on,
  ),
});

/**
 * A cost the person typed. The listed one is ticked when it is the same. When the budget has that
 * one under another name ("Gas", and they type "Electricity"), what they typed is a cost of its own.
 */
export function withOwnBudgetPick(
  picks: BudgetPicks,
  entries: ReadonlyArray<CommonEntryKey>,
  ukRules: boolean,
  typed: string,
): { picks: BudgetPicks; group: BudgetPickGroupKey; label: string; inBudget: boolean } {
  const name = typed.trim();
  const rows = spending(entries);
  const tick = (label: string, own = picks.own): BudgetPicks => ({
    ticked: withBudgetPicks(picks.ticked, [label], true),
    own,
  });
  for (const { key, items } of budgetPickGroups(entries, ukRules)) {
    const same = items.find((item) => isCalled(name, item));
    if (same && !same.inBudget) {
      return { picks: tick(same.label), group: key, label: same.label, inBudget: false };
    }
    const whole = (called: string) => same && sameName(called, same.entry.name);
    if (same && (whole(name) || rows.some((row) => isSaved(row, same) && whole(row.name)))) {
      return { picks, group: key, label: same.label, inBudget: true };
    }
  }
  if (rows.some((row) => sameName(row.name, name))) {
    return { picks, group: "own", label: name, inBudget: true };
  }
  const listed = picks.own.find((own) => sameName(own, name));
  return {
    picks: tick(listed ?? name, listed ? picks.own : [...picks.own, name]),
    group: "own",
    label: listed ?? name,
    inBudget: false,
  };
}

const midSentence = (label: string): string =>
  /^[A-Z]{2}/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1);

/** A section's costs as one line: "Fuel, car insurance, car tax". */
export const budgetPickNames = (group: BudgetPickGroup): string =>
  group.items
    .map((item, i) => (i === 0 || group.key === "own" ? item.label : midSentence(item.label)))
    .join(", ");

/** The ticked costs to add, with one typed but not put on the list yet counted as ticked. */
export function budgetPicksToAdd(
  picks: BudgetPicks,
  entries: ReadonlyArray<CommonEntryKey>,
  ukRules: boolean,
): ReadonlyArray<BudgetPickItem> {
  const { ticked, own } = picks.typing?.trim()
    ? withOwnBudgetPick(picks, entries, ukRules, picks.typing).picks
    : picks;
  return pickedBudgetItems(budgetPickGroups(entries, ukRules, own), ticked);
}
