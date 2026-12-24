/**
 * The Group expenses words (owner, 22 December 2026), for the web page and the phone screens, so one
 * edit here changes both. The area was first called Split costs, and its code still is.
 *
 * Copy guide rules: plain en-GB, sentence case, no em dashes or exclamation marks. Nobody is "in
 * debt" or "late", and nobody is ranked by what they spent or owe.
 */

import { convertCost } from "@flump/finance-engine/split-costs";
import type {
  OfferedRate,
  PercentageProblem,
  SplitProblem,
} from "@flump/finance-engine/split-costs";
import { DEFAULT_CURRENCY, formatCurrency, formatDate } from "@flump/format";

const countFormat = new Intl.NumberFormat("en-GB");

export const SPLIT_COSTS_PAGE = {
  title: "Group expenses",
  description: "See who owes what when you share the costs of a trip, a home or anything else.",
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
  share: "Share",
  endAccess: "End access",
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
  percentages: "Percentages",
  exact: "Exact amounts",
  percentagesHint: "The boxes you have not changed share what is left of 100%.",
  people: "Split between",
  save: "Save",
  saveAndAdd: "Save and add another",
  delete: "Delete cost",
  cancel: "Cancel",
  amountMissing: "Enter an amount above zero, such as 12.50.",
  amountTooBig: "Enter an amount below 10,000,000,000.",
  whatMissing: "Enter what it was for.",
  dateMissing: "Enter a date.",
  rateMissing: "Enter a rate above zero with up to 6 decimal places.",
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
  /** The rate is on its way: nothing is wrong yet, and nothing can be saved yet. */
  isLooking?: boolean;
  /** True where the amount can be left empty. */
  optional?: boolean;
}

/** What a typed price comes to in your own currency, and the line under each box that is wrong. */
export function readPrice(typed: TypedPrice) {
  const { ownCurrency, currency, asked, byRate, rate, charged, optional = false } = typed;
  const abroad = currency !== ownCurrency;
  const isLooking = abroad && byRate && typed.isLooking === true;
  const isEmpty = optional && asked === null;
  const converted = asked !== null && rate !== null ? convertCost(asked, rate) : null;
  const ownAmount = byRate ? converted : charged;
  const askedLine = isEmpty ? undefined : amountProblem(asked);
  // The rate is only wrong once there is an amount for it to turn into.
  const rateLine =
    abroad && byRate && !isLooking && !isEmpty && !askedLine && converted === null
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
    ready: !askedLine && !rateLine && !chargedLine && (!isLooking || isEmpty),
    isLooking,
    lines: { asked: askedLine, rate: rateLine, charged: chargedLine },
  };
}

/** Currency codes, so it reads the same for every pair: "EUR for 1 GBP". */
export const rateLabel = (other: string, group: string) => `${other} for 1 ${group}`;
export const convertedLine = (money: string) => `That is ${money}.`;

/** Where a rate nobody typed came from. */
const rateSource = (offered: Extract<OfferedRate, { from: "day" | "last" }>): string =>
  offered.from === "day"
    ? `the rate for ${formatDate(offered.day)} from frankfurter.dev`
    : "the last rate used in this group";

const RATE_LOOKING = "Looking up the rate for that day.";
const RATE_NOWHERE = "Flump could not find a rate, so enter yours.";

/** Under the rate: what the cost comes to, and at which rate. */
export function rateHint(offered: OfferedRate, converted: string | null): string | undefined {
  switch (offered.from) {
    case "typed":
      return converted === null ? undefined : convertedLine(converted);
    case "looking":
      return RATE_LOOKING;
    case "nowhere":
      return RATE_NOWHERE;
    default:
      return converted === null
        ? `This is ${rateSource(offered)}.`
        : `That is ${converted}, at ${rateSource(offered)}.`;
  }
}

/** Read out when a rate fills itself in, or cannot. Empty for one the person typed. */
export function rateNews(offered: OfferedRate, label: string): string {
  switch (offered.from) {
    case "typed":
    case "looking":
      return "";
    case "nowhere":
      return RATE_NOWHERE;
    default:
      return `${label}: ${offered.rate}, ${rateSource(offered)}.`;
  }
}
export const percentageLabel = (name: string) => `Percentage for ${name}`;
export const partLabel = (name: string) => `Amount for ${name}`;

/** Why a cost cannot be split yet. `money` writes an amount in the group's currency. */
export function splitProblemLine(
  problem: SplitProblem | PercentageProblem,
  money: (amount: number) => string,
): string {
  switch (problem.code) {
    case "amount":
      return SPLIT_COST_FORM.amountMissing;
    case "nobody":
      return "Choose at least one person.";
    case "duplicate":
      return "Someone is in the list twice.";
    case "shares":
      return "Each person needs a whole percentage of at least 1%. Untick anyone who is not sharing this cost.";
    case "percentages":
      return problem.total < 100
        ? `${100 - problem.total}% of the cost is still to be shared out.`
        : `That adds up to ${problem.total}%. It needs to be 100%.`;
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

/** Sharing a group by its link (`ShareDialog` on the web). */
export const SPLIT_SHARE = {
  title: "Share with the group",
  description:
    "Anyone who has the link can look at the names, costs and balances, without a Flump account. With a free account they can also join as one of the names and add costs.",
  make: "Make a link",
  link: "Link to this group",
  copy: "Copy link",
  copied: "Copied",
  copiedSaid: "Link copied",
  copyFailed: "We could not copy the link. Select it above and copy it yourself.",
  send: "Send it",
  sendHint: "Flump sends nothing itself, so pass the link on however you like.",
  turnOff: "Turn off the link",
  turnOffTitle: "Turn off the link?",
  turnOffDescription:
    "It stops working for everyone who has it. People who have joined stay in the group. You can make a new link at any time.",
  close: "Close",
} as const;

/** What goes with the link in a message. */
export const splitShareText = (group: string) => `Our shared costs for ${group}`;

export const SPLIT_END_ACCESS = {
  description:
    "They can no longer see or change this group. Their name and costs stay, so the right person can join under that name. Any link to the group stops working too, as they still have it.",
  confirm: "End access",
} as const;
export const endAccessTitle = (name: string) => `End ${name}'s access?`;
export const endAccessLabel = (name: string) => `${SPLIT_GROUP_PAGE.endAccess}: ${name}`;

/** The page a share link opens, for somebody who may never have used Flump. */
export const SPLIT_GUEST = {
  intro: "Someone in this group shared it with you. You can look without an account.",
  pickTitle: "Which one are you?",
  pickDescription: "Choose your name to see where you stand. It changes nothing for the others.",
  pickAgain: "Choose another name",
  settleDescription: "One way to bring everyone to zero. Pay each other however you like.",
  allSettledLine: "Nobody owes anything.",
  noCostsDescription: "Nobody has added a cost.",
  joinTitle: "Add your own costs",
  joinButton: "Join this group",
  /** For somebody with no account: what one lets them do, here and in the rest of Flump. */
  accountLine: "With a Flump account you can add and change costs here yourself. You can also:",
  benefitsLabel: "With a Flump account",
  /** Not said while Group expenses is not open to everyone: a new account would not have it. */
  accountGroupBenefit: "Start a group of your own",
  accountBenefits: [
    "Plan a monthly budget and see what is left",
    "See your savings, debts and net worth together",
  ],
  otherTitle: "What else Flump does",
  otherLine: "With a Flump account you can:",
  accountButton: "Get started",
  signInButton: "Sign in",
  madeWith: "Made with Flump, free to use",
  /** To the privacy notice's part for people named in a group who may not use Flump. */
  privacy: "How Flump uses these details",
  goneTitle: "This link does not work",
  goneDescription:
    "It may have been turned off, or this page may have been open for a while. Open the link again from your message, or ask someone in the group for a new one.",
} as const;
export const lookingAsLine = (name: string) => `You are looking at this as ${name}.`;
export const guestJoinLine = (name: string) =>
  `Join as ${name} with a free Flump account to add or change costs yourself.`;

export const SPLIT_JOIN = {
  pageTitle: "Join a group",
  description:
    "The group's costs come with the name. The others will see that you have joined, and nothing else from your Flump account.",
  join: "Join group",
  notNow: "Not now",
  /** In place of "Not now" once joining was refused. */
  chooseAgain: "Choose another name",
  taken: "Someone with a Flump account already has that name. Choose another, or ask the group.",
  busy: "We could not do that just now. Wait a little and try again.",
  full: "You are in as many groups as you can be. Leave one, then join this one.",
  /** The name or the link has gone. */
  refused: "We could not add you to this group. Choose your name again.",
} as const;
/** Why joining was refused, by the answer's status and code. */
export function joinRefusedLine(status: number | undefined, code: string | undefined): string {
  if (status === 409) {
    return code === "split_group_limit" ? SPLIT_JOIN.full : SPLIT_JOIN.taken;
  }
  return status === 429 || status === 503 ? SPLIT_JOIN.busy : SPLIT_JOIN.refused;
}
export const joinGroupTitle = (group: string, name: string) => `Join ${group} as ${name}?`;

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
  "turn-off-link": "Link turned off",
  "end-access": "Access ended",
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
  /** At a shared group's address with no link held: joined already, or never opened here. */
  noLinkTitle: "No shared group open",
  noLinkBody:
    "A group you have joined is in Group expenses. To look at another, open its link from your message.",
  goneTitle: "This group is not here",
  goneBody: "It may have been deleted, or you may no longer be in it.",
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
  loadingLink: "Checking for a link",
  linkError:
    "We could not check whether this group has a link. Check your connection and try again.",
  linkMade: "Link made",
  /** Back to a group opened by its link, which the phone holds for a week. */
  openShared: "Open the group you were sent",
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
  | "personJoined"
  | "accessEnded"
  | "linkOn"
  | "linkOff"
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
    case "personJoined":
      return `${person} joined with a Flump account`;
    case "accessEnded":
      return `${by} ended the access of whoever joined as ${person}`;
    case "linkOn":
      return `${by} made a link to share the group`;
    case "linkOff":
      return `${by} turned off the group's link`;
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

/** A cost form after the same cost changed somewhere else, perhaps by the same person: what was typed is still in it. */
export const COST_CHANGED_MEANWHILE =
  "This cost was changed somewhere else while you had it open. Your changes are still here, with the latest of the rest. Check it and save again.";
