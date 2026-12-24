/**
 * The Budget page's words, read by web's Budget page (`BudgetContainer`, `BudgetOverview`,
 * `BudgetCategoryList`, `linkedEntries`, `BreathingRoom`, `RunwayCalculator`, `HousingDetails`,
 * `BudgetEntryDialog` and `BudgetEditor`) and the phone's Budget screens, so one edit here changes
 * both. Words only one app shows say so on their line. Where a web link opens a page the app does
 * not have yet, the phone's words say "on the website". The words other web pages read too are in
 * `budgetShared.ts`.
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. A shortfall says
 * so plainly and nothing grades the figures or the person (advice policy R1). The figures come from
 * the engine; these functions only put them into words.
 */
import type {
  BreathingRoomFixedReason,
  BudgetLineChange,
  LinkedBudgetSource,
} from "@flump/finance-engine/budget";
import { budgetLineTiming, sortedAmountChanges } from "@flump/finance-engine/budget-dates";
import type {
  BudgetDatesProblem,
  BudgetLineDates,
  BudgetMonth,
} from "@flump/finance-engine/budget-dates";
import { PROJECTION_NOTICE, PROJECTION_NOTICE_SHORT } from "@flump/finance-engine/disclaimers";
import { formatCurrency, formatMonthYear } from "@flump/format";
import { BREATHING_ROOM_WORDS, categoryLabel } from "./budgetShared.js";
import { CONFLICT_MESSAGE } from "./conflict.js";

export { categoryLabel, FREQUENCY_OPTIONS } from "./budgetShared.js";

/** Whole pounds: "£1,960". */
const pounds = (value: number) => formatCurrency(value);

export const BUDGET = {
  title: "Your budget",
  /** Phone. */
  subtitle: "Your income, spending and how long your money lasts.",
  /** Web. */
  subtitleWeb: "Monthly income and spending, and how long your savings last.",
  loading: "Loading your budget",
  /** When the page's facts cannot be read (the app and Flump out of step). Phone. */
  loadErrorHeading: "We could not show your budget",
} as const;

/** The empty budget. */
export const EMPTY = {
  title: "No budget yet",
  description:
    "Add your income and what you spend each month to see what is left over and how long your money lasts.",
  /** Opens the setup wizard. */
  action: "Add common budget items",
} as const;

/** The overview. */
export const OVERVIEW = {
  /** Phone. */
  leftOver: "Left over each month",
  /** Phone. */
  short: "Short each month",
  /** Web. */
  leftOverWeb: "Left over",
  /** Web. */
  shortWeb: "Short",
  /** The hero's prompt with no income row. */
  emptyPrompt: "Add your income to see what is left over each month.",
  takeHomeNotSet: "Your take-home pay is not set, so what is left over is unknown.",
  housingNotSet: "Your housing payment is not set, so what is left over is unknown.",
  /** Web. After `housingNotSet`; the phone's link says where to add it instead. */
  housingNotSetFix: "Add it in your housing details below.",
  addSalaryInApp: "Add your salary",
  /** Outside the UK, where take-home pay is typed. */
  addTakeHome: "Add your take-home pay",
  /** Phone. */
  addTakeHomeLine:
    "Add your take-home pay to see what you have each month after essential spending.",
  /** Phone: the housing details are on the website for now. */
  addHousing: "Add your housing payment on the website",
  /** Phone. */
  addSalaryLine: "Add your salary to see what you have each month after essential spending.",
  /** Phone. */
  addEssentialsLine: "Add your essential spending to see what you have after it each month.",
  /** Phone. */
  moneyIn: "Money in each month",
  /** Web. */
  moneyInWeb: "Money in",
  /** Phone. */
  moneyInCaption: "After tax",
  /** Phone. */
  goingOut: "Going out each month",
  /** Web. */
  goingOutWeb: "Going out",
  /** Phone. Spending only: savings are their own figure, Saved (owner answer 3B, 21 Dec 2026). */
  goingOutCaption: "Bills and spending",
  /** Phone. */
  saved: "Saved each month",
  /** Phone. */
  savedCaption: "Savings in your budget",
  /** The one prompt when both supporting figures are unknown. */
  supportingPrompt: "Add your income and spending to see money in and going out",
} as const;

/** Phone. The name of the hero's second figure, over its line, with its workings button after it. */
export const SAFE_TO_SPEND_LABEL = "Safe to spend";

/** Phone. The safe-to-spend sub-line under its name, with the monthly figure. */
export function safeToSpendLine(monthly: number): string {
  return `${pounds(monthly)} a month before flexible spending, after essential spending, debt payments and savings.`;
}

/** The list of categories. */
export const CATEGORIES = {
  title: "Where your money goes",
  /** Phone. */
  description:
    "Your regular monthly spending, by category (not one-off purchases). Open one to see its entries.",
  /** Web. */
  descriptionWeb: "Regular spending by category",
  /** The page's edit action. */
  editBudget: "Edit budget",
  addCommonItems: "Add common budget items",
  /** Read after the figure of a row that opens another page. */
  aMonth: "a month",
  /** The person's own categories together, named under it. */
  other: "Other",
  /** The middle of the ring, over the monthly total. */
  goingOut: "Going out",
  /** Under the savings row. */
  savingsNote: "Not part of going out",
  /** A linked or joint entry is changed on the website for now (S11, S12). Phone. */
  changeOnWebsite: "Change it on the website",
} as const;

/** "Car, Gifts and Pets": the categories inside Other. */
export function otherCategoryNames(categories: ReadonlyArray<string>): string {
  const names = categories.map(categoryLabel);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names.join();
}

/** A category's share, in the ring's middle and read with its row: "28% of going out". */
export function shareOfGoingOut(share: string): string {
  return `${share} of going out`;
}

/** How the person pays for housing, under the housing row. */
export function housingTenureLabel(status: string | null | undefined): string | undefined {
  switch (status) {
    case "renting":
      return "Renting";
    case "mortgage":
      return "Mortgage";
    case "own_outright":
      return "Own outright";
    case "living_with_family":
      return "Living with family or friends";
    default:
      return undefined;
  }
}

/** Where a linked line's figure comes from, or why it has none. */
export function linkedSourceText(source: LinkedBudgetSource | null): string | undefined {
  if (!source) {
    return undefined;
  }
  if (source.kind === "housingNotSet") {
    return "Linked to your saved housing payment, which is not set";
  }
  if (source.kind === "accountGone") {
    return "The account this line used was removed or changed";
  }
  const what = source.link === "savings" ? "monthly saving" : "monthly payment";
  return source.kind === "accountNotSet"
    ? `Linked to ${source.accountName}, which has no ${what} saved`
    : `From ${source.accountName}`;
}

/** Phone. A mortgage holder's housing row opens web's mortgage page. */
export const MORTGAGE_PAGE = "mortgage page on the website";

/** What a screen reader hears after a row that opens another page: ", open the mortgage page". */
export const openPage = (page: string) => `open the ${page}`;

/** Breathing room. */
export const BREATHING_ROOM = {
  ...BREATHING_ROOM_WORDS,
  emptyPrompt: "Add your essential spending to see this.",
  /** Opens the savings accounts (the phone's Accounts tab, web's Savings page). */
  viewSavings: "View your savings accounts",
  /** Phone. The labels beside the two workings under the source line (W5). */
  savingsWorking: "Your savings",
  essentialsWorking: "Essential spending",
} as const;

/**
 * The one section for breathing room, what it counts and the runway what-if (collapsible
 * sections spec, choice C): its title, and the closed summary that still says the saved figure.
 */
export const MONEY_LASTS = {
  title: "How long your money lasts",
  summaryUnsaved: "Add your essential spending to see your Breathing room.",
} as const;

/** The closed summary with a saved figure: "Breathing room: about 4.5 months." */
export function moneyLastsSummary(phrase: string): string {
  return `${BREATHING_ROOM.label}: ${phrase}.`;
}

/** Phone. The source line under the figure. */
export function breathingRoomSource(liquidCash: number, monthlyEssentials: number): string {
  return `From your savings of ${pounds(liquidCash)} and essentials of ${pounds(monthlyEssentials)} a month.`;
}

/** What Breathing room counts. Phone, but for the lines web's choices dialog shows. */
export const BASIS = {
  title: "What Breathing room counts",
  closed: "Show what counts",
  open: "Hide what counts",
  intro:
    "Breathing room is the money in these accounts over the spending switched on here. A switch sets whether that entry is essential in your budget.",
  /**
   * The intro since the Essential switch moved to Edit budget only (collapsible sections spec,
   * choice D, 9 Dec 2026). The phone moves to it, with `editEssentials`, when its basis loses the
   * switches.
   */
  introShown:
    "Breathing room is the money in these accounts over the spending marked essential in your budget.",
  editEssentials: "Change what is essential in Edit budget",
  essentialCounted: "Essential, counted",
  notEssential: "Not counted",
  accountsHeading: "Accounts it draws on",
  noAccounts: "No current, savings or investment accounts yet.",
  notCounted: "Pensions are not counted.",
  /** Opens the phone's own Accounts tab (S6). */
  viewOrUpdate: "View or update your savings accounts",
  spendingHeading: "Spending it covers",
  noSpending: "No spending entries yet.",
} as const;

/** Why a row always counts. */
const FIXED_REASON: Record<BreathingRoomFixedReason, string> = {
  housing: "From your housing details, always counted",
  debt: "Debt payments are always counted",
};

/** The drawer subtitle: "2 accounts, 7 of 11 spending entries". */
export function basisSubtitle(accounts: number, counted: number, spending: number): string {
  return `${accounts} ${accounts === 1 ? "account" : "accounts"}, ${counted} of ${spending} spending entries`;
}

/** A switch's hint: "Bills, £115 a month", with the reason when the row always counts. */
export function spendingHint(
  category: string,
  monthly: number,
  reason: BreathingRoomFixedReason | null,
): string {
  const base = `${categoryLabel(category)}, ${pounds(monthly)} a month`;
  return reason ? `${base}. ${FIXED_REASON[reason]}` : base;
}

/**
 * The what-if zone and its notice. Web draws these with `@repo/ui`'s own words (`ScenarioZone`,
 * `ProjectionNotice`), which this package may not depend on, so change both.
 */
export const SCENARIO = {
  badge: "Illustration, not saved",
  reset: "Reset to saved figures",
  announcementPrefix: "Illustration:",
  hide: "Hide estimate",
  /** The always-visible short line (owner decision, 19 December 2026). */
  noticeShort: PROJECTION_NOTICE_SHORT,
  /** The button that shows the rest of the notice. */
  noticeMore: "About these estimates",
  /** The full wording. */
  notice: PROJECTION_NOTICE,
} as const;

/** The runway what-if. */
export const RUNWAY = {
  title: "Estimate a change",
  /** The invitation under the heading, open or closed. */
  intro: "See how long your money would last with a lump sum or less spending.",
  show: "Show estimate: redundancy pay, a spending cut",
  basisUnsaved: "Starting from your budget. Breathing room shows once it has essential spending.",
  summaryUnsaved: "Starting from your budget. Breathing room shows once it has essential spending.",
  lump: "Redundancy pay or lump sum",
  lumpHint: "Added to what you can draw on.",
  /** Phone. */
  cut: "Spending you would cut each month",
  /** Web. */
  cutWeb: "Spending reduction",
  /** Phone, as are `accounts` and `income`. */
  options: "Accounts and income in this illustration",
  accounts: "Accounts to draw on",
  income: "Income you would keep",
  result: "Breathing room in this illustration",
  noEndDate: "No end date",
  notSet: "Not set",
} as const;

/** The closed summary with a saved figure and nothing changed. */
export function runwaySummarySaved(liquidCash: number, monthlyEssentials: number): string {
  return `Starting from your savings of ${pounds(liquidCash)} and essentials of ${pounds(monthlyEssentials)} a month.`;
}

/** The closed summary once an input changed: "Your illustration: Breathing room, about 2 months." */
export function runwaySummaryModified(cover: string): string {
  return `Your illustration: Breathing room, ${cover}.`;
}

/** The announcement once an input changed; the zone puts "Illustration:" before it. */
export function runwayAnnouncement(cover: string): string {
  return `Breathing room, ${cover}`;
}

/**
 * The same line for everyone, never triggered by figures (R3, R4). Web draws `@repo/ui`'s
 * `DebtHelpLink`, which this package may not depend on, so change both.
 */
export const DEBT_HELP = {
  label: "Debt advice",
  lead: "Free, impartial debt help is available from",
  link: "MoneyHelper",
  url: "https://www.moneyhelper.org.uk/en/money-troubles/dealing-with-debt/debt-advice-locator",
} as const;

/** The editor and the entry form. */
export const EDITOR = {
  heading: "Edit your budget",
  finish: "Finish editing",
  /** The section label for income. */
  moneyIn: "Money in",
  noEntries: "No entries added",
  addIncome: "Add income",
  editTitle: "Edit entry",
  name: "Name",
  amount: "Amount",
  frequency: "How often",
  /** Phone: the existing category an entry sits in. */
  category: "Category",
  essential: "Essential spending",
  /** What the Essential switch means, under it. */
  essentialHint:
    "Essential spending is what you keep paying whatever happens, like rent and bills. Breathing room is worked out from it. Flexible spending, like eating out, is the rest.",
  save: "Save",
  cancel: "Cancel",
  deleteEntry: "Delete entry",
  saved: "Saved",
  deleted: "Entry deleted",
  /** Phone. Field errors (copy guide 5.6): the label and what is needed. */
  nameMissing: "Enter a name",
  amountMissing: "Enter an amount",
  addFailed: "We could not add that entry. Nothing has changed. Try again.",
  saveFailed: "We could not save your changes. Nothing has changed. Try again.",
  deleteFailed: "We could not delete that entry. Nothing has changed. Try again.",
  addCategoryFailed: "We could not add that category. Nothing has changed. Try again.",
  removeCategoryFailed: "We could not remove that category. Nothing has changed. Try again.",
  conflict: CONFLICT_MESSAGE,
  /** After an entry's name and figure in the delete confirmation's body. */
  deleteTail: "will be deleted from your budget. This cannot be undone.",
} as const;

/** "Add to bills": the add button and the add form's title. */
export function addToLabel(category: string): string {
  return category === "income"
    ? EDITOR.addIncome
    : `Add to ${categoryLabel(category).toLowerCase()}`;
}

/** The editor's "a month", "a year", "a week" after a figure. */
export function perFrequency(frequency: string): string {
  if (frequency === "annual") {
    return "a year";
  }
  if (frequency === "weekly") {
    return "a week";
  }
  return "a month";
}

/** The delete confirmation title: "Delete Rent?". */
export function deleteTitle(name: string): string {
  return `Delete ${name}?`;
}

/** Phone (web marks up the figure itself). The delete confirmation body: "Rent, £950 a month, will be deleted from your budget. ..." */
export function deleteMessage(name: string, amount: number, frequency: string): string {
  return `${name}, ${pounds(amount)} ${perFrequency(frequency)}, ${EDITOR.deleteTail}`;
}

/** An illustration switch's hint: "£8,200" for a balance, "£150 a month" for income. */
export function optionHint(amount: number, perMonth: boolean): string {
  return perMonth ? `${pounds(amount)} a month` : pounds(amount);
}

/** The illustration's outcome as one spoken item: its label, figure and money to draw on. */
export function runwayResultSpoken(figure: string, pool: number): string {
  return `${RUNWAY.result}, ${figure}, ${BREATHING_ROOM.moneyToDrawOn} ${pounds(pool)}`;
}

/**
 * Costs for children, offered one at a time in the budget setup and at the foot of Edit budget.
 * Shown to everyone: Flump never asks who has children.
 */
export const CHILD_COSTS = {
  title: "Costs for children",
  hint: "Add any that you pay. Each goes under Children with its amount left for you to fill in.",
  /** An item's button: "Add school meals". */
  add: (label: string) => `Add ${label.toLowerCase()}`,
  /** Said and shown once an item is saved: "School meals added under Children." */
  added: (label: string) => `${label} added under Children.`,
  allPresent: "Your budget already has all of these.",
  addFailed: "We could not add that item. Nothing has changed. Try again.",
} as const;

/** The budget setup wizard: the welcome and the common entries (the steps the phone has). */
export const WIZARD = {
  setupLabel: "Budget setup",
  /** Web: shown only while a slow connection fetches the wizard, and when that fails. */
  opening: "Opening. This can take a moment on a slow connection.",
  openFailed: "We could not open this. Check your connection and try again.",
  addTitle: "Add common budget items",
  addDescription:
    "Add the common items your budget does not have yet. Your saved entries stay as they are.",
  welcomeTitle: "Set up your budget",
  welcomeDescription:
    "Set up your monthly budget to see where your money goes and your breathing room.",
  defaultsTitle: "Start with common entries",
  defaultsDescription: "Start from common entries, or from a blank budget.",
  welcomePoints: [
    "Enter your income and monthly spending",
    "Fill in the amounts for any common entries you add",
    "See what is left over each month",
    "See your breathing room",
  ],
  commonItemsLabel: "Common budget items",
  alreadyIn: ": already in your budget",
  addHint: "The amounts start empty for you to fill in. Select Next to go on without adding them.",
  allPresent: "Your budget already has all of these.",
  addOne: "Add this item",
  addMany: "Add these items",
  adding: "Adding…",
  commonTitle: "Common entries",
  /** `items` is the engine's `wizardCommonItemsInWords`, so the words match what is added. */
  commonBody: (items: string) =>
    `${items}, with the amounts left for you to fill in. You can change or remove each one in the next steps.`,
  addCommon: "Add common entries",
  blankTitle: "Start from scratch",
  blankBody: "Begin with a blank budget and enter only what applies to you.",
  startBlank: "Start blank",
  cancel: "Cancel",
  back: "Back",
  /** The way out from any step to the Budget page. */
  backToBudget: "Back to budget",
  next: "Next",
  stepOf: (step: number, total: number) => `Step ${step} of ${total}`,
  /** Phone. An add that did not save. */
  addFailed: "We could not add these items. Nothing has changed. Try again.",
} as const;

/** An amount as the person typed it: "£950", or "£12.50" with pence. */
export const exactMoney = (value: number) =>
  formatCurrency(value, undefined, { fractionDigits: Number.isInteger(value) ? 0 : 2 });

/** "April 2027" from "2027-04". */
export const budgetMonthLabel = (month: BudgetMonth): string =>
  formatMonthYear(`${month}-01`, { month: "long" });

/** The dates of one budget line (budget lines with dates, 22 Dec 2026): the form's words. */
export const DATES = {
  add: "Add dates",
  change: "Change dates",
  remove: "Remove dates",
  /** In place of the button once they are gone. */
  removed: "Dates removed.",
  title: (name: string) => (name ? `Dates for ${name}` : "Dates for this entry"),
  description: "Set these only if this entry starts, ends or changes amount in a month you know.",
  month: "Month",
  year: "Year",
  noMonth: "No month",
  chooseMonth: "Choose a month",
  starts: "Starts",
  startsInfo: "The first month it counts, in full. Leave it empty if it already does.",
  ends: "Ends",
  endsInfo: "The last month it counts, in full. Leave it empty if it has no end.",
  changes: "Changes of amount",
  addChange: "Add a change",
  from: "From",
  newAmount: "New amount",
  removeChange: "Remove this change",
  /** Names each change for a screen reader: "Change 2". */
  changeNumber: (position: number) => `Change ${position}`,
  /** Phone, for a screen reader: a control in a change, and that one was added or taken out. */
  inChange: (position: number, control: string) => `Change ${position}, ${control}`,
  changeAdded: (position: number) => `Change ${position} added.`,
  changeRemoved: (position: number) => `Change ${position} removed.`,
  /** A linked line's amount lives on its own page, so it holds no changes here. */
  linkedAmount: "The amount comes from your saved details, so it changes when they do.",
  save: "Save dates",
  /** Phone: back to the entry, which is saved with them. */
  use: "Use these dates",
  /** Phone: the heading over an entry's dates in its form. */
  heading: "Dates",
  saveFailed: "We could not save these dates. Nothing has changed. Try again.",
} as const;

/** What is wrong with a line's dates, beside the field it is about. */
export const DATES_PROBLEM: Record<BudgetDatesProblem | "amount", string> = {
  month: "Choose a month.",
  order: "The last month must be the first month or later.",
  changeOutside: "This must be after the first month and no later than the last month.",
  changeTwice: "There is already a change in this month.",
  amount: "Enter an amount.",
};

/**
 * A line's dates in one sentence for its row: "Starts September 2027. £950 a month from April
 * 2028." Undefined for a line with none. `madeFromSavedFigure` marks a line Flump adds from a
 * saved figure, which counts until the person's own line starts.
 */
export function budgetDatesText(
  line: BudgetLineDates & { frequency: string; madeFromSavedFigure?: boolean },
  month: BudgetMonth,
): string | undefined {
  const parts: Array<string> = [];
  if (line.startMonth) {
    parts.push(
      `${line.startMonth > month ? "Starts" : "Started"} ${budgetMonthLabel(line.startMonth)}`,
    );
  }
  if (line.endMonth && line.madeFromSavedFigure) {
    parts.push(`Counts until ${budgetMonthLabel(line.endMonth)}, then your own entry takes over`);
  } else if (line.endMonth) {
    const ended = budgetLineTiming(line, month) === "ended";
    parts.push(`${ended ? "Ended" : "Ends"} ${budgetMonthLabel(line.endMonth)}`);
  }
  for (const change of sortedAmountChanges(line.amountChanges ?? [])) {
    parts.push(
      `${exactMoney(change.amount)} ${perFrequency(line.frequency)} from ${budgetMonthLabel(change.month)}`,
    );
  }
  return parts.length > 0 ? `${parts.join(". ")}.` : undefined;
}

/** The lines this month leaves out, and what changes over the next year. */
export const DATED_LINES = {
  changesTitle: "What changes next",
  changesDescription: "From the dates on your entries, over the next 12 months",
  leftOver: "Left over that month",
  short: "Short that month",
  upcomingTitle: "Coming up",
  upcomingDescription: "Not counted until the month each one starts",
  endedTitle: "Ended",
  endedDescription: "No longer counted",
  entry: { one: "entry", other: "entries" },
} as const;

/** How many entries a closed list holds: "2 entries". */
export const entryCount = (count: number): string =>
  `${count} ${count === 1 ? DATED_LINES.entry.one : DATED_LINES.entry.other}`;

/** What happens to a line in a month: "Starts, £850 a month", "£900 to £950 a month". */
export function budgetChangeText(change: BudgetLineChange): string {
  if (change.kind === "changes") {
    return `${exactMoney(change.monthlyBefore)} to ${exactMoney(change.monthlyAfter)} a month`;
  }
  const word = change.kind === "starts" ? "Starts" : "No longer counted";
  if (change.notSet) {
    return word;
  }
  const monthly = change.kind === "starts" ? change.monthlyAfter : change.monthlyBefore;
  return `${word}, ${exactMoney(monthly)} a month`;
}
