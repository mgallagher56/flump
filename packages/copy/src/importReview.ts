/**
 * What the Imports review says on the website and the phone: the counts beside Save, the names of
 * summarised rows, and the choices a person makes about a new account. `imports.ts` has the words
 * of the list and of a discarded import.
 */
import { formatReviewValue, matchRows, partsOf } from "@flump/finance-engine/imports";
import type {
  ChangePlan,
  ImportBatch,
  ImportMatch,
  ImportPlan,
  MatchChoice,
  ReviewArrival,
  ReviewGroup,
  ReviewPlan,
} from "@flump/finance-engine/imports";
import { formatMonthYear } from "@flump/format";
import { FREQUENCY_OPTIONS } from "./budgetShared.js";
import { importHoldsLine } from "./imports.js";
import { SOURCE_LABEL } from "./selfAssessment.js";

const NOTHING_TO_SAVE = "Nothing to save.";

const count = (n: number) => new Intl.NumberFormat("en-GB").format(n);
const plural = (n: number, one: string, other: string) => `${count(n)} ${n === 1 ? one : other}`;

/** "3 new balances, 1 skipped." Only what there is: a nought says nothing a person can act on. */
const sentence = (parts: ReadonlyArray<string | null>, empty: string) => {
  const said = parts.filter((part) => part !== null);
  return said.length === 0 ? empty : `${said.join(", ")}.`;
};
const some = (n: number, words: string) => (n > 0 ? words : null);

const balancesDone = (plan: ImportPlan) => [
  some(plan.accounts, plural(plan.accounts, "new account", "new accounts")),
  some(plan.new, plural(plan.new, "new balance", "new balances")),
  some(plan.overwrite, `${count(plan.overwrite)} replaced`),
  some(plan.unchanged, `${count(plan.unchanged)} unchanged`),
];
const changesDone = (plan: ChangePlan) => [
  some(plan.add, `${count(plan.add)} to add`),
  some(plan.edit, `${count(plan.edit)} to edit`),
  some(plan.delete, `${count(plan.delete)} to delete`),
];
const left = (skipped: number) => some(skipped, `${count(skipped)} skipped`);

/** What saving will do, whichever of accounts, balances and other records the import holds. */
export const reviewPlanSentence = ({ balances, changes }: ReviewPlan) =>
  sentence(
    [
      ...balancesDone(balances),
      ...changesDone(changes),
      left(balances.skipped + changes.skipped),
      some(changes.unavailable, `${count(changes.unavailable)} cannot be saved`),
    ],
    NOTHING_TO_SAVE,
  );

/** What a saved import wrote. */
export function reviewSavedSentence(batch: Pick<ImportBatch, "counts" | "parts" | "mode">): string {
  const { counts } = batch;
  const { changes } = counts;
  const accounts = counts.accounts ?? 0;
  const created = counts.new ?? 0;
  const replaced = counts.overwrite ?? 0;
  const unchanged = counts.unchanged ?? 0;
  const saved = changes?.saved ?? 0;
  const parts = partsOf(batch);
  const hasOnlyChanges = !parts.includes("accounts");
  return sentence(
    [
      some(accounts, `${plural(accounts, "new account", "new accounts")} created`),
      some(created, `${plural(created, "new balance", "new balances")} saved`),
      some(replaced, `${count(replaced)} replaced`),
      some(unchanged, `${count(unchanged)} unchanged`),
      hasOnlyChanges || saved > 0 ? `${plural(saved, "change", "changes")} saved` : null,
      left((counts.skipped ?? 0) + (changes?.skipped ?? 0)),
    ],
    parts.length > 1 ? "Nothing was saved." : "No balances were saved.",
  );
}

const listOf = (words: ReadonlyArray<string>) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1) ?? ""}`;

/** "5 new accounts, 120 monthly balances and 14 changes", or empty when nothing is saved. */
const written = ({ balances: b, changes: c }: ReviewPlan) => {
  const balances = b.new + b.overwrite;
  const changes = c.add + c.edit + c.delete;
  return listOf(
    [
      some(b.accounts, plural(b.accounts, "new account", "new accounts")),
      some(balances, plural(balances, "monthly balance", "monthly balances")),
      some(changes, plural(changes, "change", "changes")),
    ].filter((part) => part !== null),
  );
};

/** The save button names everything it will save. */
export const reviewSaveLabel = (plan: ReviewPlan): string => {
  const words = written(plan);
  return words ? `Save ${words}` : "Nothing to save";
};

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
  ["business_cost", { one: "business cost", other: "business costs" }],
  ["business_payment", { one: "business payment", other: "business payments" }],
  ["check_in", { one: "check-in", other: "check-ins" }],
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

/** What an import in the list holds, or what it did. */
export function importOutcomeLine({
  status,
  counts,
  ...batch
}: Pick<ImportBatch, "status" | "counts" | "mode" | "parts">): string {
  const parts = partsOf(batch);
  const { changes } = counts;
  const isWaiting = status === "staged";
  const balances = isWaiting ? counts.staged : (counts.new ?? 0) + (counts.overwrite ?? 0);
  const records = isWaiting
    ? (changes?.add ?? 0) + (changes?.edit ?? 0) + (changes?.delete ?? 0)
    : (changes?.saved ?? 0);
  if (status === "committed") {
    return `${(parts.includes("accounts") ? balances : 0) + records} saved`;
  }
  if (status === "expired") {
    return "Cleared without saving";
  }
  const held = [
    parts.includes("accounts") ? plural(balances, "monthly balance", "monthly balances") : null,
    parts.includes("changes") ? plural(records, "change", "changes") : null,
  ]
    .filter((words) => words !== null)
    .join(" and ");
  return isWaiting ? `${held} to review` : held;
}

/** An import in the list, by the accounts, months and records it is about. */
export function importTitle(
  batch: Pick<ImportBatch, "holds" | "changeKinds" | "mode" | "parts">,
): string {
  const about = [importHoldsLine(batch.holds), changeKindsLine(batch.changeKinds)].filter(
    (words) => words !== null,
  );
  if (about.length > 0) {
    return about.join(", with ");
  }
  const parts = partsOf(batch);
  return parts.length > 1
    ? "Accounts, balances and other records"
    : parts.includes("changes")
      ? "Changes to your records"
      : "Accounts and balances";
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

/** After the import is read again: what came, or what changed in Flump meanwhile. */
const ARRIVED = {
  import: "More of this import has arrived. Check the new rows and figures before you save.",
  importRefused:
    "More of this import arrived after you opened it, so nothing was saved. Check the new rows and figures, then save again.",
  changesRefused:
    "More changes arrived after you opened this page, so nothing was saved. Check them, then save again.",
  figuresRefused:
    "Your figures in Flump changed after you opened this import, so nothing was saved. Check them, then save again.",
  draft:
    "A draft you had ticked needs another change that is not ticked, so it is no longer ticked.",
  changes: "More changes have arrived. Check them before you save.",
  nothing: "Nothing new has arrived yet.",
  unsaveable: "Some of these changes can no longer be saved. They are marked below.",
  unticked: "A saved balance you chose to replace has changed, so it is no longer ticked.",
  everything: "That is everything your assistant sent. You can save it now.",
} as const;

/** What the review says once the import is read again. `isRefused` follows a save that wrote nothing. */
export function arrivedNotice(
  { review, hasMore, hasLostReplaceTick, unticked }: ReviewArrival,
  isRefused: boolean,
): string {
  const { preview, changed } = review;
  const hasAccounts = partsOf(preview).includes("accounts");
  const refused =
    !hasMore && (preview.matches ?? []).length > 0
      ? ARRIVED.figuresRefused
      : hasAccounts
        ? ARRIVED.importRefused
        : ARRIVED.changesRefused;
  const more = isRefused
    ? refused
    : hasMore
      ? hasAccounts
        ? ARRIVED.import
        : ARRIVED.changes
      : null;
  const news = [
    more,
    more === null && changed.size > 0 ? ARRIVED.unsaveable : null,
    more === null && hasLostReplaceTick ? ARRIVED.unticked : null,
    unticked.length > 0 ? ARRIVED.draft : null,
  ].filter((words) => words !== null);
  return news.join(" ") || (preview.stillArriving === true ? ARRIVED.nothing : ARRIVED.everything);
}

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
  undoAll:
    "Figures this import replaced come back, and anything it added is removed. Anything that has changed since stays as it is now.",
  monthRange: (from: string, to: string) =>
    from === to ? monthName(from) : `${monthName(from)} to ${monthName(to)}`,
} as const;

const CHOICE_LABEL: Readonly<Record<MatchChoice, string>> = {
  file: "Use my file",
  saved: "Keep Flump's",
  both: "Keep both",
};

/** Set-up answers that look like rows of the file: which of the two to keep. */
export const MATCHES = {
  title: "You already have some of these",
  lead: "These look like your set-up answers under other names. Flump has picked one of each, so nothing counts twice. Change any that are wrong. If you use your file, Flump's figure is deleted when you save. You can undo that for 30 days.",
  accounts: "Accounts",
  budget: "Monthly budget",
  notChecked: "Your choices could not be checked, so nothing can be saved yet. Try again.",
  tryAgain: "Try again",
  askAgain: "That changed what your file covers, so check these once more.",
  partly: (names: ReadonlyArray<string>) =>
    `You left out some of what takes the place of ${listOf(names)}. Flump's figure still goes when you save, unless you go back and keep it.`,
  inFlump: "In Flump now",
  inFile: "In your file",
  keep: "Which to keep",
  replaced: "not kept",
  netWorthNow: "Net worth now",
  netWorthAfter: "After saving",
  back: "Back",
  next: "Next",
  /** The name of one choice, for a screen reader. */
  choiceFor: (name: string) => `Which to keep for ${name}`,
  nextLine: (plan: ReviewPlan) => {
    const words = written(plan);
    return words ? `Next: check ${words}.` : "Next: nothing else to check.";
  },
} as const;

export const matchOptions = ({ choices }: Pick<ImportMatch, "choices">) =>
  choices.map((value) => ({ value, label: CHOICE_LABEL[value] }));

/** A match's rows in the file: each one, or one line for many of them. */
export function matchFileRows(match: ImportMatch): Array<{ name: string; value: number }> {
  const { listed, total } = matchRows(match);
  const noun = match.area === "accounts" ? "accounts" : "budget lines";
  return listed ?? [{ name: `${count(match.rows.length)} ${noun}`, value: total }];
}

/** What an import of accounts, balances and other records holds. */
export function joinedDescription(holds: {
  accounts: number;
  balances: number;
  changes: number;
}): string {
  const words = listOf([
    plural(holds.accounts, "account", "accounts"),
    plural(holds.balances, "monthly balance", "monthly balances"),
    plural(holds.changes, "other change", "other changes"),
  ]);
  return `${words}. Nothing is saved until you confirm.`;
}
