/**
 * What the Imports review says on the website and the phone: the counts beside Save, the names of
 * summarised rows, and the choices a person makes about a new account. `imports.ts` has the words
 * of the list and of a discarded import.
 */
import { formatReviewValue } from "@flump/finance-engine/imports";
import type {
  ChangePlan,
  ImportBatch,
  ImportPlan,
  ReviewGroup,
} from "@flump/finance-engine/imports";
import { formatMonthYear } from "@flump/format";
import { FREQUENCY_OPTIONS } from "./budgetShared.js";
import { SOURCE_LABEL } from "./selfAssessment.js";

const count = (n: number) => new Intl.NumberFormat("en-GB").format(n);
const plural = (n: number, one: string, other: string) => `${count(n)} ${n === 1 ? one : other}`;

/** "3 new balances, 1 skipped." Only what there is: a nought says nothing a person can act on. */
const sentence = (parts: ReadonlyArray<string | null>, empty: string) => {
  const said = parts.filter((part) => part !== null);
  return said.length === 0 ? empty : `${said.join(", ")}.`;
};
const some = (n: number, words: string) => (n > 0 ? words : null);

export const importPlanSentence = (plan: ImportPlan) =>
  sentence(
    [
      some(plan.accounts, plural(plan.accounts, "new account", "new accounts")),
      some(plan.new, plural(plan.new, "new balance", "new balances")),
      some(plan.overwrite, `${count(plan.overwrite)} replaced`),
      some(plan.unchanged, `${count(plan.unchanged)} unchanged`),
      some(plan.skipped, `${count(plan.skipped)} skipped`),
    ],
    "Nothing to save.",
  );

export const changePlanSentence = (plan: ChangePlan) =>
  sentence(
    [
      some(plan.add, `${count(plan.add)} to add`),
      some(plan.edit, `${count(plan.edit)} to edit`),
      some(plan.delete, `${count(plan.delete)} to delete`),
      some(plan.skipped, `${count(plan.skipped)} skipped`),
      some(plan.unavailable, `${count(plan.unavailable)} cannot be saved`),
    ],
    "Nothing to save.",
  );

export const importSavedSentence = ({ counts }: Pick<ImportBatch, "counts">) => {
  const accounts = counts.accounts ?? 0;
  const created = counts.new ?? 0;
  const replaced = counts.overwrite ?? 0;
  const unchanged = counts.unchanged ?? 0;
  const skipped = counts.skipped ?? 0;
  return sentence(
    [
      some(accounts, `${plural(accounts, "new account", "new accounts")} created`),
      some(created, `${plural(created, "new balance", "new balances")} saved`),
      some(replaced, `${count(replaced)} replaced`),
      some(unchanged, `${count(unchanged)} unchanged`),
      some(skipped, `${count(skipped)} skipped`),
    ],
    "No balances were saved.",
  );
};

export const changesSavedSentence = (saved: number, skipped: number) =>
  sentence(
    [`${plural(saved, "change", "changes")} saved`, some(skipped, `${count(skipped)} skipped`)],
    "",
  );

/** The save button names everything it will save: new accounts, monthly balances or both. */
export function importSaveLabel(plan: ImportPlan): string {
  const balances = plan.new + plan.overwrite;
  const parts = [
    some(plan.accounts, plural(plan.accounts, "new account", "new accounts")),
    some(balances, plural(balances, "monthly balance", "monthly balances")),
  ].filter((part) => part !== null);
  return parts.length === 0 ? "Nothing to save" : `Save ${parts.join(" and ")}`;
}

/** What an account's rows will do: "2 new, 1 replaced". Null when it has none. */
export const accountCountsLine = (plan: ImportPlan): string | null =>
  sentence(
    [
      some(plan.new, `${count(plan.new)} new`),
      some(plan.overwrite, `${count(plan.overwrite)} replaced`),
      some(plan.unchanged, `${count(plan.unchanged)} unchanged`),
      some(plan.skipped, `${count(plan.skipped)} skipped`),
    ],
    "",
  ) || null;

/** What one record of each kind is called. */
export const KIND_NOUN: ReadonlyMap<string, { one: string; other: string }> = new Map([
  ["work_log", { one: "work log entry", other: "work log entries" }],
  ["tax_record", { one: "Self Assessment record", other: "Self Assessment records" }],
  ["budget_entry", { one: "budget entry", other: "budget entries" }],
  ["invoice", { one: "invoice", other: "invoices" }],
  ["invoicing_settings", { one: "invoicing setting", other: "invoicing settings" }],
  ["account", { one: "account", other: "accounts" }],
  ["balance", { one: "month-end balance", other: "month-end balances" }],
  ["savings_goal", { one: "savings goal", other: "savings goals" }],
  [
    "retirement_plan",
    { one: "change to your retirement plan", other: "changes to your retirement plan" },
  ],
  ["profile_finance", { one: "change to your details", other: "changes to your details" }],
  ["pay_hours_entry", { one: "logged hours entry", other: "logged hours entries" }],
  ["debt_payoff_goal", { one: "paid-off-by month", other: "paid-off-by months" }],
]);

const RECORD_NOUN = { one: "record", other: "records" };

/** What a delete warning calls the records of one kind. Only a draft invoice can be deleted. */
export const deletedNoun = (kind: string) =>
  kind === "invoice"
    ? { one: "draft invoice", other: "draft invoices" }
    : (KIND_NOUN.get(kind) ?? RECORD_NOUN);

/** "10 invoices and 4 work log entries", for a waiting change set in the list. */
export function changeKindsLine(kinds: ImportBatch["changeKinds"]): string | null {
  const items = (kinds ?? []).map(({ kind, count: n }) => {
    const noun = KIND_NOUN.get(kind) ?? RECORD_NOUN;
    return plural(n, noun.one, noun.other);
  });
  const last = items.pop();
  if (last === undefined) {
    return null;
  }
  return items.length === 0 ? last : `${items.join(", ")} and ${last}`;
}

const sourceName = new Map<string, string>(Object.entries(SOURCE_LABEL));
const frequencyName = new Map<string, string>(FREQUENCY_OPTIONS.map((o) => [o.value, o.label]));

/** What a summary of rows is called, by what its rows share. */
export function groupTitle({ kind, of }: Pick<ReviewGroup, "kind" | "of">): string {
  switch (kind) {
    case "tax_record":
      return `${sourceName.get(of.source ?? "") ?? "Other"}, ${of.type === "income" ? "income" : "expenses"}, ${of.taxYear ?? ""}`;
    case "budget_entry": {
      const often = frequencyName.get(of.frequency ?? "");
      const what = of.isIncome ? "income" : "spending";
      return often ? `${often} ${what}` : what;
    }
    case "balance":
      return of.account ?? "Balances";
    case "pay_hours_entry":
      return "Hours you worked";
    default:
      return "Work log entries";
  }
}

const NOT_SET = "Not set";

/** "2 May 2025 to 20 January 2026", or the one date all the rows share. */
export function groupDates({ dates }: Pick<ReviewGroup, "dates">): string | null {
  if (!dates) {
    return null;
  }
  const first = formatReviewValue(dates.first.after, dates.first.format, NOT_SET);
  const last = formatReviewValue(dates.last.after, dates.last.format, NOT_SET);
  return first === last ? first : `${first} to ${last}`;
}

/** An amount as its row says it: money to the penny, hours as hours. */
export const reviewAmount = (value: number, format: ReviewGroup["amountFormat"]) =>
  format === "money"
    ? formatReviewValue(value, format, NOT_SET)
    : `${formatReviewValue(value, format, NOT_SET)} ${value === 1 ? "hour" : "hours"}`;

export const REVIEW_TABLE = {
  entry: "Entry",
  account: "Account",
  date: "Date",
  amount: "Amount",
  months: "Months",
  outcome: "What happens",
  tickAll: "Tick all",
  tickEverything: "Tick everything",
  inTotal: "in total",
  skipped: "Skipped",
  cannotSave: "Cannot be saved",
  entries: (n: number) => plural(n, "entry", "entries"),
  largest: (title: string, amount: string) => `Largest: ${title}, ${amount}`,
  was: (value: string) => `was ${value}`,
  show: (n: number) => (n === 1 ? "Show it" : `Show all ${count(n)}`),
  hide: (n: number) => (n === 1 ? "Hide it" : `Hide all ${count(n)}`),
} as const;

/** Where each account of an import goes, and what the person may change about it. */
export const IMPORT_ACCOUNTS = {
  heading: "Accounts and balances",
  help: "Untick an account or a month to leave it out. Debts show as negative.",
  newAccount: "New account",
  existingAccount: "Your account",
  matched: "Matched by name and type",
  balance: "Balance",
  destination: (name: string) => `${name} goes to`,
  change: "Rename or match",
  rename: "Rename",
  done: "Done",
  name: "Account name",
  noMonths: "No balances",
  willCreate: (n: number) => `${plural(n, "new account", "new accounts")} will be created.`,
  flaggedHeading: "Balances already saved",
  flaggedTickAll: "Replace all of these",
} as const;

/** After "Check again": what came, or what changed in Flump meanwhile. */
export const ARRIVED = {
  changes: "More changes have arrived. Check them before you save.",
  nothing: "Nothing new has arrived yet.",
  unsaveable: "Some of these changes can no longer be saved. They are marked below.",
  unticked: "A saved balance you chose to replace has changed, so it is no longer ticked.",
  everything: "That is everything your assistant sent. You can save it now.",
} as const;

/** While an app is still sending: the notice, and the button that looks again. */
export const STILL_ARRIVING = {
  title: "Still arriving",
  body: "Your assistant is still sending this, so it cannot be saved yet.",
  checkAgain: "Check again",
  checking: "Checking…",
} as const;

/** A review none of whose rows can be saved. */
export const NOTHING_TO_REVIEW = {
  title: "Nothing here can be saved",
  body: "Every row in this import was refused, for example because its month is in the future or comes from your bank. Discard it, and ask your assistant to prepare it again.",
} as const;

const monthName = (key: string) => formatMonthYear(`${key}-01`, { month: "long" });

/** The saved import, as a list of facts. */
export const SAVED_IMPORT = {
  saved: "Saved on",
  undone: "Undone on",
  accounts: "Accounts",
  months: "Months",
  result: "What was saved",
  undoneResult: "What was undone",
  undoUntil: "Undo until",
  next: "Review the next import",
  history: "View net worth history",
  monthRange: (from: string, to: string) =>
    from === to ? monthName(from) : `${monthName(from)} to ${monthName(to)}`,
} as const;
