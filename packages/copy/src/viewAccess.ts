/**
 * View-only access (Marc, 25 Dec 2026): a person lets an accountant, an adviser or someone else look
 * at chosen parts of their finances for a set time. The words both of them read. They follow the
 * words approved in docs/legal/dpia-view-only-access.md, section 6, and must never contradict them.
 *
 * What a viewer is shown is put into words here too, from the server's answer: the page only draws
 * it. Nothing here adds up a figure, and nothing says which parts were not ticked.
 */
import { VIEW_ACCESS_LINK_TTL_DAYS, VIEW_ACCESS_MAX_OPEN } from "@flump/api-contract";
import type {
  ViewAccessDto,
  ViewAccessFiguresDto,
  ViewAccessKind,
  ViewAccessMonths,
  ViewAccessPartKey,
} from "@flump/api-contract";
import { breathingRoomValue } from "@flump/finance-engine/clear-view";
import { formatCurrency, getUkCalendarDate } from "@flump/format";
import { CLEAR_VIEW, CLEAR_VIEW_LISTS } from "./clearView.js";
import { RECENT_LOGIN } from "./conflict.js";
import { UNVERIFIED_NOTICE } from "./estimateMissing.js";
import { ratesNoticeSentence } from "./home.js";
import { longDate } from "./longDate.js";
import { CATEGORY_SHORT_LABEL } from "./selfAssessment.js";

/** An instant's UK calendar date, "16 January 2027". */
const ukDate = (iso: string): string => longDate(getUkCalendarDate(new Date(iso)));

// ---------------------------------------------------------------------------
// Giving access
// ---------------------------------------------------------------------------

export const VIEW_ACCESS_KIND_LABEL: Record<ViewAccessKind, string> = {
  accountant: "An accountant",
  adviser: "A financial adviser",
  other: "Someone else",
};

/**
 * What each tick shows. The budget's words are a condition of opening the area
 * (docs/audit/plans/decisions/2026-12-25-view-only-access.md): some of its lines come from pay and
 * accounts, which the person may not have ticked.
 */
export const VIEW_ACCESS_PART: Record<ViewAccessPartKey, { label: string; hint: string }> = {
  pay: {
    label: "Your pay and pension payments",
    hint: "Your salary, your take-home pay, what is taken off it and what is paid into your pensions.",
  },
  accounts: {
    label: "What you own and what you owe",
    hint: "The name and amount of everything you have added, such as savings, your home, a pension or a loan. They also see your net worth.",
  },
  budget: {
    label: "Your budget",
    hint: "The money you have coming in and going out each month. This includes your take-home pay, a mortgage payment and what is paid into or off an account, even if you tick nothing else.",
  },
};

export const taxYearTick = (taxYear: string): string => `Tax records for ${taxYear}`;

/** The one list of what an access shows, in the order the ticks are in. */
export const seesList = ({
  parts,
  taxYears,
}: Pick<ViewAccessDto, "parts" | "taxYears">): Array<string> => [
  ...(["pay", "accounts", "budget"] as const).flatMap((part) =>
    parts.includes(part) ? [VIEW_ACCESS_PART[part].label] : [],
  ),
  ...[...taxYears].sort().reverse().map(taxYearTick),
];

const MONTHS_LABEL: Record<ViewAccessMonths, string> = {
  1: "In 1 month",
  3: "In 3 months",
  12: "In 12 months",
};
export const monthsLabel = (months: ViewAccessMonths): string => MONTHS_LABEL[months];
/** Under each choice of end, so nobody has to count months. */
export const lastDay = (endsOn: string): string => `The last day is ${longDate(endsOn)}`;

export const VIEW_ACCESS_FORM = {
  giveTitle: "Give view-only access",
  giveLead: "Let someone look at the parts you tick.",
  changeTitle: "Change view-only access",
  /** The title as the page's heading: a line never ends inside "view-only". */
  changeHeading: "Change view-\u2060only access",
  who: "Who is it for?",
  kindMissing: "Choose who it is for.",
  email: "Their email address",
  emailHint:
    "Use their own work address and not one that other people share. Only somebody signed in with this address can open the link.",
  emailInvalid: "Enter a whole email address, such as sam@example.com.",
  sees: "What can they see?",
  taxTitle: "Tax records",
  /** What an estimate needs is `taxYearsOf` in @flump/finance-engine/view-access. */
  taxHint:
    "Your Self Assessment income and costs for the year, with the names of any clients on them. They see an estimated tax bill only if you tick your pay too. If the year has rent in it, you must also tick what you own and what you owe.",
  nothingTicked: "Tick at least one thing they can see.",
  ends: "When does it end?",
  keepEnd: "Keep the same day",
  before: "Before you give access",
  safety: [
    "Flump does not check who this person is. No one from Flump will ever ask you for access. Give it only to someone you know and trust.",
    "They can look and cannot change anything.",
    "They can keep a copy of what they see, and we cannot take that back.",
    "You can stop it at any time in Settings.",
  ],
  preview: "See what they will see",
  previewFailed: "We could not get your figures. Try again.",
  previewTitle: "What they will see",
  previewNote: "This is the page they will open, with the figures as they are today.",
  backToForm: "Back to your choices",
  make: "Make the link",
  makeFailed: "We could not make the link. Nothing has changed. Try again.",
  save: "Save changes",
  saveFailed: "We could not save that change. Nothing has changed. Try again.",
  saved: "Changes saved",
  savedNote: "They see the change the next time they look.",
  busy: "You have tried this a few times in a short while. Wait a little, then try again.",
  tooMany: `You can give access to ${VIEW_ACCESS_MAX_OPEN} people at once. Stop one in Settings before you give access to another.`,
  noRecords: "You no longer have records in a tax year you ticked. Check what is ticked.",
  nothingLeft: "That would leave them nothing to see. You can stop the access instead.",
  ended: "This access has already ended, so it cannot be changed.",
  /** The recent sign-in rule. The address is never kept while the person is signed out. */
  signInToGive: `${RECENT_LOGIN} We keep your ticks, but you need to type the email address again.`,
  signInToChange: `${RECENT_LOGIN} We keep your ticks.`,
  kept: "We kept your ticks. Type the email address again and check everything.",
  keptChange: "We kept your ticks. Check them, then save.",
  toSettings: "Back to Settings",
} as const;

/** The check before a link is made: the address is shown once more, on its own. */
export const VIEW_ACCESS_CHECK = {
  title: "Is this the right address?",
  only: "Only somebody signed in with this address can open the link. They will see:",
  cancel: "Go back",
} as const;

export const VIEW_ACCESS_LINK = {
  title: "Your link is ready",
  label: "Link to send",
  send: "Send this link to them yourself. Flump does not send it.",
  worksOnce: "The link works once.",
  works: (email: string, expiresAt: string): string =>
    `It works for ${VIEW_ACCESS_LINK_TTL_DAYS} days, until ${ukDate(expiresAt)}, and only for ${email}.`,
  once: "We cannot show this link again. If you lose it, stop this access in Settings and make a new link.",
} as const;

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export const VIEW_ACCESS_SETTINGS = {
  title: "View-only access",
  description: "Let someone such as your accountant look at parts of your finances.",
  nobody: "Nobody has view-only access to your finances.",
  unavailable: "We could not load who can look at your finances.",
  tryAgain: "Try again",
  give: "Give view-only access",
  /** The way to the viewer's own list. It must not read as the people this person let in. */
  sharedWithYou: "See finances shared with you",
  sees: "They can see:",
  couldSee: "They could see:",
  change: "Change",
  stop: "Stop access",
  lostLink: "We cannot show the link again. If it is lost, stop this access and make a new link.",
  stopFailed:
    "We could not confirm that this access has stopped, so it may still be open. Try again.",
  ended: "Access that has ended",
  kept: "We keep this for 13 months so that you can check who could look.",
  noAddress: "Email address removed",
  /** Phone. Over the list as last read, when reading it again failed. */
  mayBeOld: "We could not check for changes, so this may be out of date.",
  /** Phone. Giving and changing are on the website: the button that opens Settings there. */
  onWebsite: "You can give or change access on the Flump website.",
  openWebsite: "Give or change access",
  /** Phone. The control over the list of access that has ended. */
  showEnded: (count: number): string => `Show access that has ended (${count})`,
  hideEnded: "Hide access that has ended",
} as const;

export const accessName = (access: Pick<ViewAccessDto, "email">): string =>
  access.email ?? VIEW_ACCESS_SETTINGS.noAddress;

/** The spoken names of the two buttons, which are the same words in every row. */
export const stopLabel = (access: Pick<ViewAccessDto, "email">): string =>
  `${VIEW_ACCESS_SETTINGS.stop} for ${access.email ?? "this person"}`;
export const changeLabel = (access: Pick<ViewAccessDto, "email">): string =>
  `${VIEW_ACCESS_SETTINGS.change} access for ${access.email ?? "this person"}`;

export const stoppedMessage = (access: Pick<ViewAccessDto, "email" | "status">): string =>
  access.status === "waiting"
    ? `Access for ${access.email ?? "this person"} has stopped. The link no longer works.`
    : `Access for ${access.email ?? "this person"} has stopped. They can no longer look.`;

/** Until when, or why not yet. */
export function accessState(
  access: Pick<ViewAccessDto, "status" | "endsOn" | "endedOn" | "linkExpiresAt">,
): string {
  if (access.status === "ended") {
    return `Ended on ${longDate(access.endedOn ?? access.endsOn)}`;
  }
  const until = longDate(access.endsOn);
  return access.linkExpiresAt === null
    ? `They can look until ${until}`
    : `Waiting for them to open the link, which works until ${ukDate(access.linkExpiresAt)}. Access ends on ${until}.`;
}

/** Days only: the times and pages are never held. */
export function lookedLine({
  firstLookedOn: first,
  lastLookedOn: last,
  status,
}: Pick<ViewAccessDto, "firstLookedOn" | "lastLookedOn" | "status">): string {
  if (first === null || last === null) {
    return status === "ended" ? "They never looked." : "They have not looked yet.";
  }
  return first === last
    ? `They looked on ${longDate(first)}.`
    : `They first looked on ${longDate(first)} and last looked on ${longDate(last)}.`;
}

// ---------------------------------------------------------------------------
// Opening a link
// ---------------------------------------------------------------------------

export const VIEW_JOIN = {
  title: "Someone has shared their finances with you",
  lead: "You can look at the parts they chose. You cannot change anything.",
  who: "Only somebody signed in with the email address this link was made for can open it.",
  signedInAs: (email: string): string => `You are signed in as ${email}.`,
  knowTitle: "Good to know",
  /** The viewer's first page says each of these (DPIA R9 and the terms). */
  know: [
    "The person who shared with you can see the first and last day you looked. They cannot see the time or which pages.",
    "The figures are what they entered and Flump's estimates, so check any figure you rely on. No figure is advice.",
    "Use what you see only to help that person. Keep it private unless the law requires otherwise.",
  ],
  heldTitle: "What we hold about you",
  held: [
    "The person who made this link typed your email address and said whether you are an accountant, an adviser or someone else. We also hold what they let you see and the first and last day you looked.",
    "We use this only to check that the right person opens the link, and to show them who can look. If the link is not used, it stops working after 7 days and our daily clean-up then deletes your address.",
  ],
  remove: (support: string): string =>
    `If you do not want us to hold your address, email ${support} and we will remove it. That also ends the access.`,
  privacy: "Privacy notice",
  open: "Look at their finances",
  signIn: "Sign in or create an account",
  signOut: "Sign out and use another address",
} as const;

/** Why a link did not open. Never says whose link it is or which address it was made for. */
export const VIEW_JOIN_PROBLEM = {
  unusable: {
    title: "This link cannot be used",
    description:
      "It may have been used already or have stopped working. Ask the person who sent it for a new one.",
  },
  wrongEmail: {
    title: "This link is for another email address",
    description:
      "Sign in with the address the link was made for. If you do not know which one that is, ask the person who sent it.",
  },
  busy: {
    title: "We could not open this link",
    description: "You have tried a few times in a short while. Wait a little, then try again.",
  },
  unavailable: {
    title: "We could not check your email address",
    description: "Nothing was opened. Try again in a few minutes.",
  },
} as const;
export type ViewJoinProblem = keyof typeof VIEW_JOIN_PROBLEM;

// ---------------------------------------------------------------------------
// Looking
// ---------------------------------------------------------------------------

export const VIEWED = {
  viewOnly: "View only",
  everyone: "Everyone who shares with you",
  print: CLEAR_VIEW.print,
  signOut: "Sign out",
  noName: "Shared finances",
  nobody: "Nobody is sharing their finances with you at the moment.",
  nothingYet: "There is nothing here to look at yet.",
  closed: "You cannot look at the moment. You can still stop looking for good.",
  ownFlump: "Go to your own Flump",
  goneTitle: "You can no longer look at this",
  gone: "If you still need it, ask the person who shared it with you.",
  looked:
    "They can see the first and last day you looked. They cannot see the time or which pages.",
  tryAgain: "Try again",
  leave: "Stop looking",
  leaving: "Stopping…",
  leaveCancel: "Keep looking",
  leaveFailed: "We could not stop it. You can still look. Try again.",
} as const;

/** The person as a sentence names them, who may have saved no name. */
const person = (name: string | null): string => name ?? "this person";
/** "Alex's", "this person's". */
const whose = (name: string | null): string => `${person(name)}'s`;
const startOf = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export const viewedTitle = (name: string | null): string => name ?? VIEWED.noName;
export const accessEnds = (endsOn: string): string => `Access ends on ${longDate(endsOn)}`;
/** The day the figures were worked out, as a UK date: "2026-12-25". */
export const viewedOn = (date: string): string => `Figures on ${longDate(date)}`;
export const lookLabel = (name: string | null): string => `Look at ${whose(name)} finances`;
export const leaveLabel = (name: string | null): string =>
  `Stop looking at ${whose(name)} finances`;
export const leaveTitle = (name: string | null): string => `${leaveLabel(name)}?`;
export const leaveDescription = (name: string | null): string =>
  `You cannot undo this. To look again you would need a new link from ${person(name)}, who can see that access has ended.`;
export const leftMessage = (name: string | null): string =>
  `You no longer see ${whose(name)} finances.`;
/** The one line about anything not on the page. It never says that something was left out. */
export const askForMore = (name: string | null): string => `Ask ${person(name)} if you need more.`;
export const figuresNote = (name: string | null): string =>
  `These figures are what ${person(name)} entered and Flump's estimates, so check any figure you rely on. No figure is advice.`;

export interface ViewedLine {
  id: string;
  name: string;
  note: string | null;
  amount: string;
}

export interface ViewedSection {
  key: string;
  title: string;
  lines: Array<ViewedLine>;
  total: ViewedLine | null;
  /** Rows kept apart because the total does not count them. */
  apart: { title: string; lines: Array<ViewedLine> } | null;
  /** Said in place of the rows when there are none. */
  empty: string | null;
  notes: Array<string>;
}

export interface ViewedFigure {
  key: "netWorth" | "month" | "breathingRoom";
  label: string;
  value: string;
  /** False for words such as "Not set". */
  isAmount: boolean;
  hint: string;
}

export interface ViewedTaxYear {
  taxYear: string;
  title: string;
  sections: Array<ViewedSection>;
}

/** Whose figures they are: the sentences name them, and the amounts are in their currency. */
export interface ViewedPerson {
  name: string | null;
  currency: string;
}

type Row = NonNullable<ViewAccessFiguresDto["budget"]>["moneyIn"]["rows"][number];

const section = (
  key: string,
  title: string,
  lines: Array<ViewedLine>,
  more: Partial<ViewedSection> = {},
): ViewedSection => ({
  key,
  title,
  lines,
  total: null,
  apart: null,
  empty: null,
  notes: [],
  ...more,
});

const rowLines = (rows: ReadonlyArray<Row>, { name, currency }: ViewedPerson) =>
  rows.map((row, index): ViewedLine => ({
    id: String(index),
    name: row.belowZero ? `${row.name} (below zero)` : row.name,
    note: row.sharePercent === null ? null : startOf(`${whose(name)} ${row.sharePercent}% share`),
    amount: formatCurrency(row.amount, currency),
  }));

const totalLine = (amount: string, note: string | null = null): ViewedLine => ({
  id: "total",
  name: CLEAR_VIEW.total,
  note,
  amount,
});

function paySections(
  pay: NonNullable<ViewAccessFiguresDto["pay"]>,
  { currency }: ViewedPerson,
): Array<ViewedSection> {
  const line = (id: string, name: string, amount: number | null): ViewedLine => ({
    id,
    name,
    note: null,
    amount: formatCurrency(amount, currency),
  });
  const { deductions } = pay;
  return [
    section(
      "pay",
      "Pay",
      [
        line("salary", "Salary a year before tax", pay.salary),
        ...(deductions
          ? [
              line("incomeTax", "Income Tax taken off each month", deductions.incomeTax),
              line(
                "nationalInsurance",
                "National Insurance taken off each month",
                deductions.nationalInsurance,
              ),
              line("pension", "Pension payment taken off each month", deductions.pension),
              ...(deductions.studentLoan > 0
                ? [line("studentLoan", "Student loan taken off each month", deductions.studentLoan)]
                : []),
            ]
          : []),
      ],
      {
        total: line("takeHome", "Take-home pay each month", pay.takeHomeMonthly),
        notes: deductions ? ["The monthly amounts are Flump's estimates."] : [],
      },
    ),
    section("pensionPayments", "Pension payments", [
      {
        ...line("pensionMonthly", "Paid in each month", pay.pensionMonthly),
        note: "From everyone who pays in, such as an employer.",
      },
    ]),
  ];
}

function accountSections(
  { own, owe }: NonNullable<ViewAccessFiguresDto["accounts"]>,
  whom: ViewedPerson,
): Array<ViewedSection> {
  return [
    { key: "own", list: own, title: `What ${person(whom.name)} owns` },
    { key: "owe", list: owe, title: `What ${person(whom.name)} owes` },
  ].map(({ key, list, title }) =>
    section(key, title, rowLines(list.rows, whom), {
      total: list.rows.length > 0 ? totalLine(formatCurrency(list.total, whom.currency)) : null,
      apart:
        list.notCounted.length > 0
          ? { title: "Not counted in net worth", lines: rowLines(list.notCounted, whom) }
          : null,
      empty: list.rows.length + list.notCounted.length === 0 ? "Nothing is saved here." : null,
    }),
  );
}

function budgetSections(
  budget: NonNullable<ViewAccessFiguresDto["budget"]>,
  whom: ViewedPerson,
): Array<ViewedSection> {
  return (["moneyIn", "moneyOut"] as const).map((key) => {
    const { rows, total } = budget[key];
    const savings = key === "moneyOut" && budget.moneyOutHasSavings;
    return section(key, CLEAR_VIEW_LISTS[key].title, rowLines(rows, whom), {
      total:
        rows.length > 0
          ? totalLine(
              formatCurrency(total, whom.currency),
              savings ? "Money put into savings is counted here." : null,
            )
          : null,
      empty: rows.length === 0 ? "Nothing is saved here." : null,
    });
  });
}

/** The plain sections, in page order, for the parts that were sent. */
export const viewedSections = (
  figures: ViewAccessFiguresDto,
  whom: ViewedPerson,
): Array<ViewedSection> => [
  ...(figures.pay ? paySections(figures.pay, whom) : []),
  ...(figures.accounts ? accountSections(figures.accounts, whom) : []),
  ...(figures.budget ? budgetSections(figures.budget, whom) : []),
];

/** Net worth, what is left each month and breathing room, for the parts that were sent. */
export function viewedFigures(
  { accounts, budget }: ViewAccessFiguresDto,
  { name, currency }: ViewedPerson,
): Array<ViewedFigure> {
  const figures: Array<ViewedFigure> = [];
  if (accounts) {
    figures.push({
      key: "netWorth",
      label: CLEAR_VIEW.netWorth,
      value: formatCurrency(accounts.netWorth, currency),
      isAmount: accounts.netWorth !== null,
      hint: accounts.homeValueMissing
        ? "A mortgaged property is not counted, because its value is not saved."
        : `What ${person(name)} owns minus what ${person(name)} owes.`,
    });
  }
  if (budget) {
    figures.push(monthFigure(budget.month, currency));
    // Left out with no word of why when it is not sent: the reason would name a part.
    if (budget.breathingRoomMonths !== null) {
      figures.push({
        key: "breathingRoom",
        label: CLEAR_VIEW.breathingRoom,
        value: breathingRoomValue(budget.breathingRoomMonths),
        isAmount: true,
        hint: "How long the savings would cover the essentials.",
      });
    }
  }
  return figures;
}

function monthFigure(
  month: NonNullable<ViewAccessFiguresDto["budget"]>["month"],
  currency: string,
): ViewedFigure {
  if (month.kind === "leftOver" || month.kind === "short") {
    return {
      key: "month",
      label: CLEAR_VIEW[month.kind],
      value: formatCurrency(month.figure, currency),
      isAmount: true,
      hint: month.leavesOut ?? CLEAR_VIEW.monthHint,
    };
  }
  return {
    key: "month",
    label: CLEAR_VIEW.leftOver,
    value: CLEAR_VIEW.notSet,
    isAmount: false,
    hint:
      month.kind === "refused"
        ? month.notice
        : month.kind === "incomeOnly"
          ? "No spending is saved, so this is not known."
          : CLEAR_VIEW.monthHint,
  };
}

type TaxYearDto = ViewAccessFiguresDto["taxYears"][number];
type RecordGroup = TaxYearDto["totals"][number]["group"];
type RecordKind = TaxYearDto["totals"][number]["kind"];

const INCOME_AND_COSTS: Record<RecordGroup, { income: string; cost: string }> = {
  "self-employed": { income: "Self-employed income", cost: "Self-employed costs" },
  rental: { income: "Rental income", cost: "Rental costs" },
  savings: { income: "Savings and dividends", cost: "Savings and dividend costs" },
  paye: { income: "Income from a job (PAYE)", cost: "Taken off pay from a job (PAYE)" },
  // Never sent with these kinds: every pension record is of the kind "pension".
  pension: { income: "Pension payments", cost: "Pension payments" },
};

const recordsTitle = (group: RecordGroup, kind: RecordKind, name: string | null): string => {
  switch (kind) {
    case "income":
    case "cost":
      return INCOME_AND_COSTS[group][kind];
    case "broughtForward":
      return "Finance costs from earlier years";
    case "pension":
      return `Payments into ${whose(name)} own pension`;
  }
};

const RECORDS_NOTE: Record<RecordKind, string | null> = {
  income: null,
  cost: null,
  broughtForward: "These are not counted in this year's rental costs.",
  pension: "These are not counted as a cost of any income.",
};

const categoryNames: Readonly<Record<string, string>> = CATEGORY_SHORT_LABEL;

function estimateSection(
  estimate: NonNullable<TaxYearDto["estimate"]>,
  { name, currency }: ViewedPerson,
): ViewedSection {
  const known = estimate.bill !== null;
  const reason =
    estimate.notice ??
    (estimate.missing.includes("annualSalary")
      ? `${startOf(person(name))} has not saved a salary, so there is no estimate.`
      : estimate.missing.length > 0
        ? "Some income for the year is not saved, so there is no estimate."
        : "There is no income outside PAYE in these records, so there is no estimate.");
  return section(
    "estimate",
    CLEAR_VIEW.estimatedTax,
    [
      {
        id: "bill",
        name: "Tax on income not taxed through PAYE",
        note: known ? `Due by ${longDate(estimate.billDue)}` : null,
        amount: formatCurrency(estimate.bill, currency),
      },
    ],
    {
      notes: [
        known ? UNVERIFIED_NOTICE : reason,
        ...(estimate.ratesNotice ? [ratesNoticeSentence(estimate.ratesNotice)] : []),
      ],
    },
  );
}

/** Each ticked tax year: its records under their source, each list with its total, to the penny. */
export const viewedTaxYears = (
  { taxYears }: Pick<ViewAccessFiguresDto, "taxYears">,
  whom: ViewedPerson,
): Array<ViewedTaxYear> =>
  taxYears.map(({ taxYear, records, totals, estimate }) => ({
    taxYear,
    title: `Tax year ${taxYear}`,
    sections: [
      ...totals.map(({ group, kind, total }) => {
        const pence = (amount: number) =>
          formatCurrency(amount, whom.currency, { fractionDigits: 2 });
        const note = RECORDS_NOTE[kind];
        return section(
          `${group}-${kind}`,
          recordsTitle(group, kind, whom.name),
          records
            .filter((record) => record.group === group && record.kind === kind)
            .map((record, index) => {
              const category = categoryNames[record.category] ?? null;
              return {
                id: String(index),
                name: record.name,
                note: category === record.name ? null : category,
                amount: pence(record.amount),
              };
            }),
          {
            total: totalLine(pence(total)),
            notes: [
              ...(group === "rental" && kind !== "broughtForward"
                ? [
                    "These are the whole amounts entered. Any share of the property is not worked out here.",
                  ]
                : []),
              ...(note === null ? [] : [note]),
            ],
          },
        );
      }),
      ...(estimate ? [estimateSection(estimate, whom)] : []),
    ],
  }));

/** The rates behind worked-out pay, when they are not confirmed. Each tax estimate names its own. */
export const viewedRatesNotice = ({
  ratesNotice,
}: Pick<ViewAccessFiguresDto, "ratesNotice">): string | null =>
  ratesNotice === null ? null : ratesNoticeSentence(ratesNotice);

/** True when a listed amount outside the tax records has pence, so whole pounds may not add up. */
export const viewedIsRounded = ({ accounts, budget }: ViewAccessFiguresDto): boolean =>
  [
    ...(accounts ? [accounts.own, accounts.owe] : []).flatMap((list) => [
      ...list.rows,
      ...list.notCounted,
    ]),
    ...(budget ? [budget.moneyIn, budget.moneyOut] : []).flatMap((list) => list.rows),
  ].some(({ amount }) => amount !== null && !Number.isInteger(amount));
