import { AI_DATA_SETS } from "@flump/api-contract";
import type { AiDataSet } from "@flump/api-contract";
import {
  anonymiseDescription,
  budgetGroupOf,
  createBudgetCategoryAnonymiser,
  DEFAULT_NET_WORTH_BASIS,
  genericAccountLabel,
  listedBudgetEntries,
  PortfolioSnapshot,
  resolveSnapshotNetWorthScope,
  workplaceSalaryNotSet,
} from "@flump/finance-engine";
import type {
  AccountCategory,
  BudgetEntryItem,
  BudgetLinkOffer,
  BudgetRowLink,
  FinancialPicture,
  NetWorthBasis,
  NetWorthLeftOut,
  ResolvedAccount,
} from "@flump/finance-engine";
import { budgetLinkDataSets, dataSetOn } from "../../data-access.js";
import type { ToolOutput } from "../../envelope.js";
import { resolveShortId, shortId, shortIdKey } from "../../short-ids.js";
import type { McpFinancialData, McpServerContext } from "../../types.js";

export type Missing = NonNullable<ToolOutput<unknown>["missing"]>[number];

const CATEGORY_NAMES: Record<AccountCategory, string> = {
  cash: "Current",
  savings: "Saving",
  investments: "Investment",
  pensions: "Pension",
  debt: "Debt",
  mortgages: "Mortgage",
  property: "Property",
  studentLoans: "Student Loan",
  childSavings: "Children's savings",
  other: "Other",
};

const MAX_TEXT = 60;

function isUnsafe(code: number): boolean {
  return (
    code <= 0x1f ||
    (code >= 0x7f && code <= 0x9f) ||
    code === 0x20_28 ||
    code === 0x20_29 ||
    (code >= 0x20_0b && code <= 0x20_0f) ||
    (code >= 0x20_2a && code <= 0x20_2e) ||
    (code >= 0x20_66 && code <= 0x20_69) ||
    code === 0xfe_ff
  );
}

/**
 * Prompt-injection hardening for any user-controlled string echoed to the model (account, budget
 * and category names): removes control characters and newlines, collapses whitespace and caps the
 * length. It does not make text trustworthy, so such text only ever appears as a data value, never
 * inside `askUser`, `why` or `notice`.
 */
export function sanitiseText(text: string, max: number = MAX_TEXT): string {
  const clean = Array.from(text, (ch) => (isUnsafe(ch.charCodeAt(0)) ? " " : ch))
    .join("")
    .replaceAll(/\s+/g, " ")
    .trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

export const round2 = (n: number): number => Math.round(n * 100) / 100;

export interface AccountIndex {
  accounts: Array<ResolvedAccount>;
  anonymise: boolean;
  /** Short id for a record, per kind, keyed on the token. */
  idOf(kind: "acc" | "debt", uuid: string): string;
  /** Label shown to the agent: a generic per-category label when anonymised, else the sanitised name. */
  labelOf(account: ResolvedAccount): string;
  /**
   * Fixed-vocabulary reference ("Debt account #2") safe to put in `missing[]` text: it never
   * contains user-controlled text, in either the anonymised or the full-read path.
   */
  refOf(account: ResolvedAccount): string;
  /** The user's account a short `acc_` id names, or undefined (never another user's account). */
  resolve(shortAccountId: string): ResolvedAccount | undefined;
}

export interface ReadModel extends AccountIndex {
  raw: McpFinancialData;
  /**
   * The financial picture the provider built from the same rows (the engine's one assembler).
   * Every shared figure (net worth, budget totals, Breathing room, debt) is read from here.
   */
  picture: FinancialPicture;
  snapshot: PortfolioSnapshot;
  /** What net worth counts for this user; every net worth figure uses it. */
  basis: NetWorthBasis;
  /** What net worth leaves out under the basis, in display order. */
  netWorthLeavesOut: Array<NetWorthLeftOut>;
  /**
   * The budget as the engine resolves it for the web page and the context pack
   * (`listedBudgetEntries`): linked rows at the take-home pay or housing payment a month, or a
   * `notSet` line, lines the engine adds or fills on its own included, shadowed rows left out.
   * Budget tools read these, never `raw.budgetEntries`, so their totals match the web.
   */
  budgetEntries: Array<BudgetEntryItem>;
  /**
   * Saved facts (take-home pay, the housing payment) not in the budget: the budget has rows of that
   * kind of its own and the user has not added the fact or picked a row to replace. Counted nowhere.
   */
  budgetLinkOffers: Array<BudgetLinkOffer>;
}

/** The engine's closed account category for a stored account type (never the free-text type). */
export const ACCOUNT_CATEGORIES = [
  "cash",
  "savings",
  "investments",
  "pensions",
  "debt",
  "mortgages",
  "property",
  "studentLoans",
  "childSavings",
  "other",
] as const satisfies ReadonlyArray<AccountCategory>;

/**
 * Labels and short ids over the user's accounts in stored order. Every read tool goes through this,
 * so a label ("Saving #2") and an id mean the same account in every tool.
 */
export function indexAccounts(
  ctx: McpServerContext,
  accounts: Array<ResolvedAccount>,
): AccountIndex {
  const anonymise = ctx.token.anonymizeInstitutions;
  const key = shortIdKey(ctx.token);
  // Per-category ordinals over all accounts in stored order, so a label is stable across tools.
  // The category comes from the engine's closed enum, not from the free-text stored `type`
  // (the backend `account.type` column is an unvalidated varchar), so nothing user-typed leaks.
  const ordinals = new Map<string, number>();
  const labels = new Map<string, string>();
  const refs = new Map<string, string>();
  for (const a of accounts) {
    const n = (ordinals.get(a.category) ?? 0) + 1;
    ordinals.set(a.category, n);
    const generic = genericAccountLabel(CATEGORY_NAMES[a.category], n);
    refs.set(a.id, `${CATEGORY_NAMES[a.category]} account #${n}`);
    labels.set(a.id, anonymise ? generic : sanitiseText(a.name) || generic);
  }
  return {
    accounts,
    anonymise,
    idOf: (kind, uuid) => shortId(key, kind, uuid),
    labelOf: (a) => labels.get(a.id) ?? "Account",
    refOf: (a) => refs.get(a.id) ?? "Account",
    resolve: (id) => resolveShortId(key, "acc", accounts, id),
  };
}

/** Accounts only (no history, budget or tax rows), for the ranged read tools. */
export async function loadAccountIndex(ctx: McpServerContext): Promise<AccountIndex> {
  const raw = await ctx.dataProvider.getAccounts(ctx.token.userId);
  return indexAccounts(ctx, new PortfolioSnapshot(raw, []).getResolvedAccounts());
}

/** Reads the user's data once and builds the shared view every summary read tool works from. */
export async function loadReadModel(ctx: McpServerContext): Promise<ReadModel> {
  const anonymise = ctx.token.anonymizeInstitutions;
  const raw = await ctx.dataProvider.getUserFinancialData(ctx.token.userId, {
    anonymizeInstitutions: anonymise,
  });
  const snapshot = new PortfolioSnapshot(raw.accounts ?? [], raw.accountDetails ?? []);
  // The provider boundary: a provider built before the choices existed sends no basis.
  const basis = raw.netWorthBasis ?? { ...DEFAULT_NET_WORTH_BASIS };
  // The budget as the picture resolved it (linked take-home and housing lines in place, shadowed
  // rows left out), listed as the web page lists it. Not resolved a second time here.
  const picture = raw.picture;
  return {
    raw,
    // Taken from the provider as it is: a read tool never rebuilds the picture.
    picture,
    snapshot,
    basis,
    budgetEntries: listedBudgetEntries(raw.budgetEntries ?? [], picture.budgetRows),
    budgetLinkOffers: picture.budgetLinkOffers,
    netWorthLeavesOut: resolveSnapshotNetWorthScope(snapshot, basis).leftOut,
    ...indexAccounts(ctx, snapshot.getResolvedAccounts()),
  };
}

/** The values a net worth leave-out list can hold, for result schemas. */
export const NET_WORTH_LEFT_OUT_VALUES = [
  "property",
  "mortgage",
  "studentLoan",
  "pension",
  "childSavings",
  "homeValueMissing",
] as const satisfies ReadonlyArray<NetWorthLeftOut>;

/** Said wherever a total leaves out accounts the user marked as a child's money. */
export const CHILD_SAVINGS_NOTE =
  "Accounts the user marked as a child's money (category childSavings) are the child's, so they are in no total here: not net worth, savings, the ISA allowance or retirement.";

/**
 * Neutral notes saying what net worth counts under the user's choices. They state the choice and
 * never suggest one is better.
 */
export function netWorthBasisNotes(basis: NetWorthBasis, leftOut: ReadonlyArray<NetWorthLeftOut>) {
  const notes: Array<string> = [];
  notes.push(
    basis.countStudentLoan
      ? "Student loans count as a debt in net worth and liabilitiesGbp under the user's choices. They are never in debt totals."
      : "Student loans are not counted in net worth under the user's choices. They are never in debt totals.",
  );
  if (!basis.countProperty && (leftOut.includes("property") || leftOut.includes("mortgage"))) {
    notes.push(
      "Property values and mortgage balances are not counted in net worth under the user's choices. propertyGbp and mortgageGbp still show the saved amounts.",
    );
  }
  if (leftOut.includes("pension")) {
    notes.push(
      "Pensions are not counted in net worth under the user's choices. pensionsGbp still shows the saved amount.",
    );
  }
  if (leftOut.includes("childSavings")) {
    notes.push(CHILD_SAVINGS_NOTE);
  }
  if (leftOut.includes("homeValueMissing")) {
    notes.push(
      "A mortgage has no home value saved beside it, so net worth counts the mortgage without the home's value.",
    );
  }
  return notes;
}

const MAX_MISSING = 5;

/** Keeps at most `MAX_MISSING` entries; past that, folds them into one aggregate entry. */
export function capMissing(
  list: Array<Missing>,
  aggregate: Omit<Missing, "field"> & { field: string },
): Array<Missing> {
  if (list.length <= MAX_MISSING) {
    return list;
  }
  return [
    ...list.slice(0, MAX_MISSING - 1),
    {
      field: aggregate.field,
      why: `${aggregate.why} (${list.length - (MAX_MISSING - 1)} more not listed.)`,
      askUser: aggregate.askUser,
    },
  ];
}

export const ASK_NO_ACCOUNTS: Missing = {
  field: "accounts",
  why: "No accounts are recorded, so balances, net worth and debts are empty rather than zero.",
  askUser:
    "Which accounts do you have, such as current accounts, savings and debts? They can be added in Flump.",
};

/**
 * The ask when a workplace pension rate is saved but no salary is (the engine's
 * `workplaceSalaryNotSet`): projections leave the contribution out, and the agent is told so
 * rather than given a silent £0 (system audit leftovers, item 1). Null when it does not apply.
 * The saved facts carry no employer rate, so the rule reads the employee rate only.
 */
export function askSalaryForPension(raw: McpFinancialData): Missing | null {
  const facts = raw.profileFacts;
  if (
    !facts ||
    !workplaceSalaryNotSet({
      employmentType: facts.employmentType,
      annualSalary: facts.annualSalary,
      pensionPercent: facts.pensionPercent,
    })
  ) {
    return null;
  }
  return {
    field: "salary",
    why: "A workplace pension rate is saved but no salary, so the pension contribution is not included.",
    askUser: "What is your salary before tax? It can be added in Profile in Flump.",
  };
}

/** What each kind of linked line that is not set is missing, for a tool's missing[]. */
const LINKED_LINE_MISSING: Record<NonNullable<BudgetEntryItem["linked"]>, Missing> = {
  take_home: {
    field: "salary",
    why: "An income entry is linked to the take-home pay worked out from the saved salary, and no salary is saved. Income is left unknown rather than counted as zero.",
    askUser: "What is your salary before tax? It can be added in Profile in Flump.",
  },
  housing: {
    field: "monthlyHousingCost",
    why: "A housing entry is linked to the saved housing payment, and none is saved. It is left out of the totals rather than counted as zero.",
    askUser: "How much is your rent or mortgage payment each month?",
  },
  savings: {
    field: "monthlySaving",
    why: "A savings entry is linked to a savings account that has no monthly saving saved, or that was removed. The budget totals are left unknown rather than counting it as zero.",
    askUser:
      "What is the monthly amount saved on that account? It can be added on the Savings page in Flump.",
  },
  debt: {
    field: "monthlyDebtPayment",
    why: "A debt entry is linked to a card or loan that has no monthly payment saved, or that was removed. The budget totals are left unknown rather than counting it as zero.",
    askUser:
      "How much do you pay on that card or loan each month? It can be added on the Debt page in Flump.",
  },
};

/** The take-home ask outside the UK, where take-home pay is typed, never worked out. */
const TYPED_TAKE_HOME_MISSING: Missing = {
  field: "monthlyTakeHome",
  why: "An income entry is linked to the saved take-home pay, and none is saved. Income is left unknown rather than counted as zero.",
  askUser: "What is your monthly take-home pay? It can be added in Profile in Flump.",
};

/**
 * A figure the engine refused because the year's rate or threshold for this person is not
 * published (Scottish rates or a student loan plan in 2027/28), in the missing[] shape. There is
 * nothing for the user to add, so `askUser` says so; `why` is the engine's notice.
 */
export function refusalMissing(field: string, notice: string): Missing {
  return {
    field,
    why: notice,
    askUser:
      "Nothing to ask the user: the figure cannot be estimated until the rates are published.",
  };
}

/** Outside the UK take-home pay is only ever typed, so that figure is what is missing. */
const onlyTypedTakeHome = (takeHome: FinancialPicture["takeHome"] | undefined): boolean =>
  takeHome?.status === "unknown" && takeHome.missing.includes("monthlyTakeHome");

/**
 * What a linked line that is not set is missing, for a tool's missing[]. One entry per kind. A
 * take-home line refused because the year's rates are not published (pass the picture's
 * `takeHome`) gives the engine's notice, not "no salary is saved".
 */
export function missingLinkedLines(
  budgetRows: ReadonlyArray<BudgetEntryItem>,
  takeHome?: FinancialPicture["takeHome"],
): Array<Missing> {
  const notSet = new Set<NonNullable<BudgetEntryItem["linked"]>>();
  for (const row of budgetRows) {
    if (row.notSet && row.linked) {
      notSet.add(row.linked);
    }
  }
  const refusal =
    takeHome?.status === "unknown" && takeHome.reason === "rates-not-published"
      ? (takeHome.notice ?? null)
      : null;
  return [...notSet].map((kind) => {
    if (kind !== "take_home") {
      return LINKED_LINE_MISSING[kind];
    }
    if (refusal) {
      return refusalMissing("takeHome", refusal);
    }
    return onlyTypedTakeHome(takeHome) ? TYPED_TAKE_HOME_MISSING : LINKED_LINE_MISSING.take_home;
  });
}

/**
 * What the budget totals leave out (a student loan plan with no published threshold, left out of
 * the linked take-home line), as assumptions, so income and left over say what they leave out.
 */
export function budgetLeavesOutAssumptions(
  budget: FinancialPicture["budget"],
): Array<{ field: string; source: "derived"; reason: string }> {
  if (budget.status !== "known") {
    return [];
  }
  return (budget.assumptions ?? []).map((reason) => ({
    field: "monthlyIncomeGbp",
    source: "derived" as const,
    reason,
  }));
}

/**
 * The budget as a tool may show it under AI data access. A linked line, and the offer to add one,
 * read a figure from another data set (`budgetLinkDataSets`). While a set it needs is off, it is
 * taken out, and every total that counted it must then be null with `notSharedMissing` (fail
 * closed, never a partial total). An offer is counted nowhere, so dropping it changes no total.
 */
export function budgetWithoutUnshared(
  ctx: Pick<McpServerContext, "dataAccess">,
  picture: Pick<FinancialPicture, "budgetRows" | "budgetLinkOffers" | "housingPayment">,
) {
  const offSets = (link: BudgetRowLink | undefined) =>
    budgetLinkDataSets(link, picture.housingPayment).filter((set) => !dataSetOn(ctx, set));
  const isShown = (link: BudgetRowLink | undefined) => offSets(link).length === 0;
  const hidden = picture.budgetRows.filter((row) => !isShown(row.linked));
  const spending = hidden.filter((row) => !row.isIncome);
  const off = (rows: ReadonlyArray<BudgetEntryItem>) => {
    const sets = new Set(rows.flatMap((row) => offSets(row.linked)));
    return AI_DATA_SETS.filter((set) => sets.has(set));
  };
  return {
    rows: picture.budgetRows.filter((row) => isShown(row.linked)),
    offers: picture.budgetLinkOffers.filter((offer) => isShown(offer.link)),
    isShown,
    /** The sets that are off and hold a figure counted in the budget, in settings order. */
    offSets: off(hidden),
    /** Those that hold a spending or savings figure. */
    spendingOffSets: off(spending),
    /** A take-home line is left out: income is not known. */
    incomeHidden: hidden.some((row) => row.isIncome),
    /** The spending groups with a line that needs this set, for naming what sharing it would show. */
    groupsNeeding: (set: AiDataSet) =>
      new Set(spending.filter((row) => offSets(row.linked).includes(set)).map(budgetGroupOf)),
    /** The spending groups with a line left out, whose totals and categories are not known. */
    hiddenGroups: new Set(spending.map(budgetGroupOf)),
    hiddenCategories: new Set(spending.map((row) => `${budgetGroupOf(row)}|${row.category}`)),
  };
}

const MISSING_INCOME: Missing = {
  field: "monthlyIncome",
  why: "No income entry in the budget, and no salary saved to work out take-home pay from.",
  askUser: "What is your monthly take-home pay after tax?",
};

/** Outside the UK take-home pay is only ever typed, so a missing salary is not the reason. */
const MISSING_TYPED_INCOME: Missing = {
  ...MISSING_INCOME,
  why: "No income entry in the budget, and no take-home pay saved.",
};

const NO_INCOME_THIS_MONTH: Missing = {
  ...MISSING_INCOME,
  why: "No income entry counts this month: each has ended or has yet to start.",
};

/**
 * Why there is no monthly income: the budget's income entries all count in other months, else by
 * what the take-home figure itself is missing.
 */
export function missingIncome(
  picture: Pick<FinancialPicture, "takeHome" | "budgetRowsEveryMonth">,
): Missing {
  if (picture.budgetRowsEveryMonth.some((row) => row.isIncome)) {
    return NO_INCOME_THIS_MONTH;
  }
  return onlyTypedTakeHome(picture.takeHome) ? MISSING_TYPED_INCOME : MISSING_INCOME;
}

/** Category and entry names are free text: scrub them when anonymised. */
function safeText(text: string, anonymise: boolean): string {
  return sanitiseText(anonymise ? anonymiseDescription(text) : text);
}

/**
 * Labels budget categories for one response (M-PRIV4, ruling 7). Full scope: the category as saved
 * (still sanitised). Anonymised: a built-in category stays as it is, and every custom category,
 * which is free text the user typed ("Jane's nursery"), becomes "Custom category 1", "Custom
 * category 2" in order of first appearance, stable within the response. The rule is the engine's
 * own (`createBudgetCategoryAnonymiser`), shared with the context pack and the backend input.
 */
export function budgetCategoryLabeller(anonymise: boolean): (category: string) => string {
  if (!anonymise) {
    return (category) => safeText(category, false);
  }
  const label = createBudgetCategoryAnonymiser();
  return (category) => sanitiseText(label(category.trim()));
}

/** The longest prefix of `rows` whose compact JSON fits in `budget` characters. */
export function withinBudget<T>(rows: Array<T>, budget: number): Array<T> {
  let used = 2; // The array's brackets.
  let count = 0;
  for (const row of rows) {
    // The row and the comma before it.
    used += JSON.stringify(row).length + (count === 0 ? 0 : 1);
    if (used > budget) {
      break;
    }
    count += 1;
  }
  return rows.slice(0, count);
}
