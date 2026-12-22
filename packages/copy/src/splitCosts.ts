/**
 * The Group expenses words (owner, 22 December 2026), for the web page and the phone screens, so one
 * edit here changes both. The area was first called Split costs, and its code still is.
 *
 * Copy guide rules: plain en-GB, sentence case, no em dashes or exclamation marks. Nobody is "in
 * debt" or "late", and nobody is ranked by what they spent or owe.
 */

import { convertCost } from "@flump/finance-engine/split-costs";
import type { SplitProblem } from "@flump/finance-engine/split-costs";
import { DEFAULT_CURRENCY, formatCurrency } from "@flump/format";

const countFormat = new Intl.NumberFormat("en-GB");

export const SPLIT_COSTS_PAGE = {
  title: "Group expenses",
  description: "Share the costs of a trip, a home or anything else, and see who owes what.",
  newGroup: "New group",
  openGroups: "Your groups",
  settledGroups: "Settled groups",
  emptyTitle: "Start your first group",
  emptyDescription:
    "Add what each person paid and Flump works out who owes what, free for everyone.",
  allGroupsSettled: "Every group is settled.",
  back: "Back to Group expenses",
} as const;

export const SPLIT_GROUP_FORM = {
  title: "New group",
  editTitle: "Edit group",
  name: "Group name",
  nameHint: "For example, Lisbon or the new flat.",
  yourName: "Your name in this group",
  yourNameHint: "What the others call you.",
  people: "Who else is in it?",
  peopleHint: "First names or nicknames. You can add more people later.",
  personName: "Name",
  addPerson: "Add another person",
  currency: "Currency",
  currencyHint: "You can change this until the first cost is added.",
  create: "Create group",
  save: "Save",
  cancel: "Cancel",
  nameMissing: "Enter a name for the group.",
  yourNameMissing: "Enter your name.",
} as const;

/** "Name of person 2", so each box in the list has a name of its own. */
export const personFieldLabel = (position: number) => `Name of person ${position}`;
export const removePersonLabel = (position: number) => `Remove person ${position}`;

export const SPLIT_GROUP_PAGE = {
  youAreOwed: "You are owed",
  youOwe: "You owe",
  balance: "Your balance",
  addCost: "Add a cost",
  editGroup: "Edit group",
  leaveGroup: "Leave group",
  settleTitle: "Settle up",
  settleDescription:
    "One way to bring everyone to zero. Pay each other however you like, then mark it as paid.",
  markPaid: "Mark as paid",
  recordPayment: "Record a payment",
  allSettled: "All settled",
  allSettledLine: "Nobody owes anything. You can still add more costs.",
  costsTitle: "Costs",
  noCostsTitle: "No costs yet",
  noCostsDescription: "Add the first one, and Flump works out each person's part.",
  peopleTitle: "People",
  addPerson: "Add a person",
  paymentsTitle: "Payments",
  activityTitle: "Activity",
  you: "You",
  formerMember: "Former member",
  left: "Left the group",
  settled: "Settled",
  putBack: "Put it back",
} as const;

/** "Your cost is £152.73.": the reader's part of everything, whatever they paid out. */
export const yourCostLine = (money: string) => `Your cost is ${money}.`;
export const groupTotalLine = (money: string) => `${money} in all`;
export const peopleCount = (count: number) =>
  `${countFormat.format(count)} ${count === 1 ? "person" : "people"}`;
export const costCount = (count: number) =>
  `${countFormat.format(count)} ${count === 1 ? "cost" : "costs"}`;

/** "22 Dec 2026, paid by Priya": `you` is true for the reader. */
export const paidByLine = (name: string, you: boolean) => `paid by ${you ? "you" : name}`;
export const yourPartLine = (money: string) => `Your part ${money}`;
export const NOT_IN_IT = "You are not in this one";
/** "paid as €58.00", last on the same line: what was paid, before it became the group's currency. */
export const originalLine = (money: string) => `paid as ${money}`;

/** "You pay Priya", "Priya pays you", "Tom pays Priya". */
export function paysLine(from: string, to: string, you: "from" | "to" | null): string {
  if (you === "from") {
    return `You pay ${to}`;
  }
  return you === "to" ? `${from} pays you` : `${from} pays ${to}`;
}
/** The same once it has been paid. */
export function paidLine(from: string, to: string, you: "from" | "to" | null): string {
  if (you === "from") {
    return `You paid ${to}`;
  }
  return you === "to" ? `${from} paid you` : `${from} paid ${to}`;
}

/** What a person is called: the name typed for them, or what is left once their account is deleted. */
export const splitPersonName = (person: { name?: string | null } | undefined): string =>
  person?.name ?? SPLIT_GROUP_PAGE.formerMember;

/** Writes an amount in the group's own currency, pennies always shown. */
export const moneyIn =
  (currency: string) =>
  (amount: number): string =>
    formatCurrency(amount, currency, { fractionDigits: 2 });

/** The word beside a group's figure in the list of groups. */
export function groupBalanceWord(balance: number, costs: number): string {
  if (costs === 0) {
    return SPLIT_GROUP_PAGE.noCostsTitle;
  }
  if (balance === 0) {
    return SPLIT_GROUP_PAGE.settled;
  }
  return balance > 0 ? SPLIT_GROUP_PAGE.youAreOwed : SPLIT_GROUP_PAGE.youOwe;
}

export const BALANCE_WORDS = { owed: "Is owed", owes: "Owes", youOwed: "Are owed", youOwe: "Owe" };

export const SPLIT_COST_FORM = {
  addTitle: "Add a cost",
  editTitle: "Edit cost",
  amount: "Amount",
  currency: "Currency",
  what: "What was it for?",
  whatHint: "For example, dinner or train tickets.",
  paidBy: "Paid by",
  date: "Date",
  rateChoice: "How do you want to convert it?",
  byRate: "Exchange rate",
  byCharged: "What you were charged",
  charged: "Amount you were charged",
  chargedHint: "The figure on the bank statement of whoever paid.",
  method: "How is it split?",
  equal: "Equally",
  shares: "By shares",
  exact: "Exact amounts",
  sharesHint: "A couple can count as 2. For percentages, use 60 and 40.",
  people: "Split between",
  save: "Save",
  saveAndAdd: "Save and add another",
  delete: "Delete cost",
  cancel: "Cancel",
  amountMissing: "Enter an amount above zero, such as 12.50.",
  amountTooBig: "Enter an amount below 10,000,000,000.",
  whatMissing: "Enter what it was for.",
  dateMissing: "Enter a date.",
  rateMissing: "Enter a rate above zero, with up to 6 decimal places.",
} as const;

/** The contract's ceiling for an amount. */
const AMOUNT_BELOW = 1e10;

/** What is wrong with the amount of a cost or a payment, if anything. */
export function amountProblem(value: number | null): string | undefined {
  if (value === null || value <= 0 || Math.round(value * 100) / 100 !== value) {
    return SPLIT_COST_FORM.amountMissing;
  }
  return value < AMOUNT_BELOW ? undefined : SPLIT_COST_FORM.amountTooBig;
}

/** An amount as it is typed: in your own currency, or in another with a rate or the charge. */
export interface TypedPrice {
  /** The currency the amount is kept in. */
  ownCurrency: string;
  /** The currency it was asked in. */
  currency: string;
  asked: number | null;
  /** Converted at `rate`; false when `charged`, what the bank took, was typed instead. */
  byRate: boolean;
  rate: number | null;
  charged: number | null;
  /** True where the amount can be left empty. */
  optional?: boolean;
}

/** What a typed price comes to in your own currency, and the line under each box that is wrong. */
export function readPrice(typed: TypedPrice) {
  const { ownCurrency, currency, asked, byRate, rate, charged, optional = false } = typed;
  const abroad = currency !== ownCurrency;
  const isEmpty = optional && asked === null;
  const converted = asked !== null && rate !== null ? convertCost(asked, rate) : null;
  const ownAmount = byRate ? converted : charged;
  const askedLine = isEmpty ? undefined : amountProblem(asked);
  // The rate is only wrong once there is an amount for it to turn into.
  const rateLine =
    abroad && byRate && !isEmpty && !askedLine && converted === null
      ? SPLIT_COST_FORM.rateMissing
      : undefined;
  const chargedLine = abroad && !byRate && !isEmpty ? amountProblem(charged) : undefined;
  return {
    abroad,
    converted,
    /** In your own currency, or null while there is none. */
    amount: abroad && !isEmpty ? ownAmount : asked,
    original:
      abroad && asked !== null ? { amount: asked, currency, rate: byRate ? rate : null } : null,
    ready: !askedLine && !rateLine && !chargedLine,
    lines: { asked: askedLine, rate: rateLine, charged: chargedLine },
  };
}

/** Currency codes, so it reads the same for every pair: "EUR for 1 GBP". */
export const rateLabel = (other: string, group: string) => `${other} for 1 ${group}`;
export const convertedLine = (money: string) => `That is ${money}.`;
export const sharesLabel = (name: string) => `Shares for ${name}`;
export const partLabel = (name: string) => `Amount for ${name}`;

/** Why a cost cannot be split yet. `money` writes an amount in the group's currency. */
export function splitProblemLine(problem: SplitProblem, money: (amount: number) => string): string {
  switch (problem.code) {
    case "amount":
      return SPLIT_COST_FORM.amountMissing;
    case "nobody":
      return "Choose at least one person.";
    case "duplicate":
      return "Someone is in the list twice.";
    case "shares":
      return "Enter whole shares from 1 to 1,000.";
    case "part":
      return "Enter an amount for each person. Zero is fine.";
    case "total":
      return problem.left > 0
        ? `${money(problem.left)} is still to be shared out.`
        : `That is ${money(-problem.left)} more than the cost.`;
    default:
      return problem satisfies never;
  }
}

export const SPLIT_PAYMENT_FORM = {
  title: "Record a payment",
  description: "Flump keeps a record only. It does not move any money.",
  from: "Who paid?",
  to: "Who was paid?",
  amount: "Amount",
  date: "Date",
  save: "Save",
  cancel: "Cancel",
  samePerson: "Choose two different people.",
} as const;

export const SPLIT_PERSON_FORM = {
  addTitle: "Add a person",
  editTitle: "Edit person",
  name: "Name",
  nameHint: "A first name or nickname is enough.",
  hasLeft: "They have left the group",
  hasLeftHint: "They are left out of new costs. What they owe or are owed stays.",
  save: "Save",
  remove: "Remove",
  cancel: "Cancel",
  nameMissing: "Enter a name.",
} as const;

export const editPersonLabel = (name: string) => `Edit ${name}`;
/** The visible words first, then which one it is. */
export const markPaidLabel = (line: string) => `${SPLIT_GROUP_PAGE.markPaid}: ${line}`;
export const putBackLabel = (what: string) => `${SPLIT_GROUP_PAGE.putBack}: ${what}`;
export const editCostLabel = (what: string) => `Edit ${what}`;

export const SPLIT_CONFIRM = {
  leaveDescription:
    "You will not see it any more. Your name and costs stay for the others, as they still need them.",
  deleteDescription:
    "You are the only person in it with a Flump account, so leaving deletes the group and all its costs. You cannot undo this.",
  leave: "Leave group",
  deleteGroup: "Delete group",
  deletePaymentDescription: "The amount goes back to being owed.",
  deletePayment: "Delete payment",
  deleteCostDescription:
    "It comes off what everyone owes. You can put it back from the group's activity.",
  deleteCost: "Delete cost",
  removePersonDescription: "They are not in any cost or payment, so nothing else changes.",
  removePerson: "Remove person",
} as const;

/** Each names the thing it is about, as the dialog can cover it. */
export const leaveGroupTitle = (name: string) => `Leave ${name}?`;
export const deleteTitle = (name: string) => `Delete ${name}?`;
export const deletePaymentTitle = (money: string) => `Delete this payment of ${money}?`;
export const removePersonTitle = (name: string) => `Remove ${name}?`;

/** Said once a save lands, so it is seen and read out. */
export const SPLIT_SAVED = {
  "update-group": "Group saved",
  "add-person": "Person added",
  "update-person": "Person saved",
  "remove-person": "Person removed",
  "add-cost": "Cost added",
  "update-cost": "Cost saved",
  "delete-cost": "Cost deleted",
  "restore-cost": "Cost put back",
  "add-payment": "Payment recorded",
  "delete-payment": "Payment deleted",
} as const;

/** Said once it is seen that a payment was recorded by a try whose answer was lost. */
export const paymentRecordedLine = (money: string) => `Payment of ${money} recorded`;

export const deletePaymentLabel = (line: string) => `Delete payment: ${line}`;

/** The server refused a change. The page has already reloaded by the time this shows. */
export const SPLIT_REFUSED =
  "That change could not be saved. The page now shows the latest details, so check them and try again.";

/** What a form or a question was about has been deleted by somebody else since it was opened. */
export const SPLIT_GONE = "Somebody deleted that while you had it open, so nothing was changed.";

/** Making a group was refused: most often it was saved by an earlier try whose answer was lost. */
export const SPLIT_GROUP_REFUSED =
  "We could not make this group. Check your groups first, as it may already be there.";

/** A payment sent again with other details, after the first try was saved and its answer was lost. */
export const SPLIT_PAYMENT_RECORDED =
  "This payment may already be recorded, with other details. Check the payments below. To change one, delete it and record it again.";

/** The person is in a cost or a payment, or in a deleted cost that can still be put back. */
export const SPLIT_PERSON_IN_USE =
  "They are in a cost or a payment, or in a deleted cost that can still be put back, so they cannot be removed. You can mark that they have left instead.";

/** The words only the phone needs, where the website has a page of its own or a browser's. */
export const SPLIT_PHONE = {
  loadingGroups: "Loading your groups",
  groupsErrorTitle: "We could not load your groups",
  loadingGroup: "Loading this group",
  groupErrorTitle: "We could not load this group",
  loadErrorBody: "Nothing has changed. Check your connection and try again.",
  goneTitle: "This group is not here",
  goneBody: "It may have been deleted, or you may have left it.",
  /** No clear answer. Sending the same thing again never adds it twice. */
  saveFailed: "We could not save that. Check your connection and try again.",
  /** The figures are held from an earlier read, as the last one failed. */
  outOfDate: "We could not get the latest figures, so these may be out of date.",
  /** Asked before a cost not sent yet is deleted: unlike a sent one, it cannot be put back. */
  deleteKept: "It has not been sent, so nobody else has seen it. You cannot put it back.",
  olderCosts: "Show older costs",
  hideOlderCosts: "Hide older costs",
  openGroup: "Opens the group",
  editCost: "Opens the cost to change or delete",
  editPerson: "Opens this person to change",
} as const;

/** Why a save was refused, in words that fit what was being done. */
export function splitRefusedLine(intent: string | undefined, status: number | undefined): string {
  if (intent === "create-group") {
    return SPLIT_GROUP_REFUSED;
  }
  if (status === 409 && intent === "remove-person") {
    return SPLIT_PERSON_IN_USE;
  }
  return status === 409 && intent === "add-payment" ? SPLIT_PAYMENT_RECORDED : SPLIT_REFUSED;
}

type ActivityKind =
  | "personAdded"
  | "personLeft"
  | "costAdded"
  | "costChanged"
  | "costDeleted"
  | "costRestored"
  | "paymentAdded"
  | "paymentDeleted";

const CHANGED_WORDS = {
  what: "the name",
  amount: "the amount",
  paidBy: "who paid",
  date: "the date",
  split: "the split",
} as const;

const joined = (words: ReadonlyArray<string>): string =>
  words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

/** One line of a group's activity. `money` is the amount before the change, already written. */
export function activityLine(line: {
  kind: ActivityKind;
  by: string;
  person: string;
  what: string;
  money: string;
  changed: ReadonlyArray<keyof typeof CHANGED_WORDS>;
}): string {
  const { by, person, what, money } = line;
  switch (line.kind) {
    case "personAdded":
      return `${by} added ${person}`;
    case "personLeft":
      return `${person} left the group`;
    case "costAdded":
      return `${by} added ${what}, ${money}`;
    case "costChanged":
      return `${by} changed ${joined(line.changed.map((key) => CHANGED_WORDS[key]))} of ${what}. It was ${money}`;
    case "costDeleted":
      return `${by} deleted ${what}, ${money}`;
    case "costRestored":
      return `${by} put back ${what}, ${money}`;
    case "paymentAdded":
      return `${by} recorded a payment of ${money}`;
    case "paymentDeleted":
      return `${by} deleted a payment of ${money}`;
    default:
      return line.kind satisfies never;
  }
}

/** The currencies offered, most used by people in the UK first, then by name. */
export const SPLIT_CURRENCIES = [
  { code: DEFAULT_CURRENCY, name: "British pound" },
  { code: "EUR", name: "Euro" },
  { code: "USD", name: "US dollar" },
  { code: "AUD", name: "Australian dollar" },
  { code: "BRL", name: "Brazilian real" },
  { code: "BGN", name: "Bulgarian lev" },
  { code: "CAD", name: "Canadian dollar" },
  { code: "CNY", name: "Chinese yuan" },
  { code: "CZK", name: "Czech koruna" },
  { code: "DKK", name: "Danish krone" },
  { code: "AED", name: "Emirati dirham" },
  { code: "EGP", name: "Egyptian pound" },
  { code: "HKD", name: "Hong Kong dollar" },
  { code: "HUF", name: "Hungarian forint" },
  { code: "ISK", name: "Icelandic krona" },
  { code: "INR", name: "Indian rupee" },
  { code: "IDR", name: "Indonesian rupiah" },
  { code: "ILS", name: "Israeli shekel" },
  { code: "JPY", name: "Japanese yen" },
  { code: "MYR", name: "Malaysian ringgit" },
  { code: "MXN", name: "Mexican peso" },
  { code: "MAD", name: "Moroccan dirham" },
  { code: "NZD", name: "New Zealand dollar" },
  { code: "NOK", name: "Norwegian krone" },
  { code: "PHP", name: "Philippine peso" },
  { code: "PLN", name: "Polish zloty" },
  { code: "RON", name: "Romanian leu" },
  { code: "SGD", name: "Singapore dollar" },
  { code: "ZAR", name: "South African rand" },
  { code: "KRW", name: "South Korean won" },
  { code: "LKR", name: "Sri Lankan rupee" },
  { code: "SEK", name: "Swedish krona" },
  { code: "CHF", name: "Swiss franc" },
  { code: "TWD", name: "Taiwan dollar" },
  { code: "THB", name: "Thai baht" },
  { code: "TRY", name: "Turkish lira" },
  { code: "VND", name: "Vietnamese dong" },
] as const;

/** The list for a picker, with `code` in it even when it is not one of the usual ones. */
export function splitCurrencyOptions(code: string): Array<{ value: string; label: string }> {
  const options = SPLIT_CURRENCIES.map((c) => ({
    value: c.code as string,
    label: `${c.code}, ${c.name}`,
  }));
  return options.some((o) => o.value === code)
    ? options
    : [{ value: code, label: code }, ...options];
}
