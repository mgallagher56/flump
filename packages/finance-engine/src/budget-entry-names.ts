/**
 * Names that mean the same common budget entry within a category, after normalising (PR 779's
 * wizard synonym groups). For labels and wizard suggestions only: no money decision reads a row's
 * name (the linked take-home and housing rows go by category and by the person's choice). Matching
 * is exact on the normalised name, so "Rent for parking" or "Water softener" is never read as one
 * of these.
 */
export interface BudgetSynonymGroup {
  /** "housing", "bills", "expenses", "children", "savings" or "income". */
  category: string;
  names: ReadonlyArray<string>;
}

/** The category income rows sit under, whatever their own category, when flagged as income. */
export const BUDGET_INCOME_CATEGORY = "income";

/** Each a person's monthly housing cost. The onboarding seed uses three of them. */
export const HOUSING_PAYMENT_NAMES: ReadonlyArray<string> = [
  "rent or mortgage",
  "rent",
  "mortgage",
  "rent payment",
  "mortgage payment",
  "household contribution",
];

/** Each a person's own pay after tax. */
export const TAKE_HOME_PAY_NAMES: ReadonlyArray<string> = [
  "take-home pay",
  "salary",
  "salary after tax",
  "wages",
  "monthly take-home income",
  "income",
  "net income",
  "monthly income",
  "take-home",
  "take home pay",
];

/** Where the costs for children added from the suggestions sit. Not a standard category. */
export const BUDGET_CHILDREN_CATEGORY = "children";

export const BUDGET_SYNONYM_GROUPS: ReadonlyArray<BudgetSynonymGroup> = [
  { category: "housing", names: HOUSING_PAYMENT_NAMES },
  {
    category: "bills",
    names: ["gas and electricity", "gas", "electricity", "energy", "energy bill"],
  },
  {
    category: "bills",
    names: ["broadband", "phone and broadband", "broadband and phone", "internet", "wi-fi", "wifi"],
  },
  {
    category: "expenses",
    names: ["groceries", "food shop", "food", "food shopping", "supermarket"],
  },
  { category: "bills", names: ["council tax", "council tax bill"] },
  { category: "bills", names: ["water", "water bill", "water rates"] },
  {
    category: BUDGET_CHILDREN_CATEGORY,
    names: [
      "childcare or nursery",
      "childcare",
      "childcare costs",
      "childcare fees",
      "nursery",
      "nursery fees",
      "childminder",
      "nanny",
    ],
  },
  {
    category: BUDGET_CHILDREN_CATEGORY,
    names: ["after-school club", "after school club", "after-school clubs", "after school clubs"],
  },
  {
    category: BUDGET_CHILDREN_CATEGORY,
    names: ["school meals", "school dinners", "school lunches"],
  },
  { category: BUDGET_CHILDREN_CATEGORY, names: ["school uniform", "school uniforms"] },
  {
    category: BUDGET_CHILDREN_CATEGORY,
    names: ["children's activities", "childrens activities", "kids' activities", "kids activities"],
  },
  { category: BUDGET_CHILDREN_CATEGORY, names: ["child maintenance", "child support"] },
  { category: "savings", names: ["savings", "emergency fund", "isa or investments"] },
  { category: BUDGET_INCOME_CATEGORY, names: TAKE_HOME_PAY_NAMES },
];

/** Lower case, trimmed, a curly apostrophe read as a straight one, "/" read as "or", "&" as "and", and runs of spaces collapsed. */
export const normaliseEntryName = (name: string): string =>
  name
    .trim()
    .toLowerCase()
    .replaceAll("’", "'")
    .replaceAll("/", " or ")
    .replaceAll("&", " and ")
    .replaceAll(/\s+/g, " ")
    .trim();

/** The category the linked housing row sits in. Every spending row in it is a payment row. */
export const BUDGET_HOUSING_CATEGORY = "housing";

/** The savings category, as the engine tests it (exact, lower case: budget-totals.ts). */
export const BUDGET_SAVINGS_CATEGORY = "savings";

/**
 * Whether a new row is marked essential when the person has not said: savings rows are off (owner
 * item 28, "default to off"), every other row is on. The web editor also starts everyday
 * expenses off. The API, the wizard and the editor read this one rule.
 */
export const defaultIsEssential = (category: string, isIncome = false): boolean =>
  isIncome || category !== BUDGET_SAVINGS_CATEGORY;
