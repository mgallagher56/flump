import type {
  HomeChart,
  HomeChartSource,
  HomeChartType,
  HomeChartView,
  HomeChartWidth,
} from "@flump/api-contract";
import type {
  BarFigures,
  BlocksFigures,
  BudgetPieKey,
  DateAhead,
  DateAheadKind,
  DatesAheadFigures,
  DaysWorkedFigures,
  GoalMarksFigures,
  HomeChartFigures,
  HomeChartGroup,
  HomeChartNeed,
  HomeChartPart,
  InAndOutFigures,
  LineFigures,
  OwnAndOweFigures,
  PieFigures,
  StepsFigures,
  TaxStepsFigures,
  ThenAndNowFigures,
} from "@flump/finance-engine/home-charts";
import { formatCurrency } from "@flump/format";
import { formatMonth, sentences } from "./accounts.js";
import { leftOutSentence } from "./home.js";
import { longDate } from "./longDate.js";
import { taxYearInWords } from "./mtdNotice.js";
/**
 * The words of the charts on Home, on web and the phone: names, titles, notes, tables, the empty
 * states, and the panels that add and change a chart. Every figure is the engine's
 * (`selectHomeChart`); these functions only word it.
 *
 * Copy guide rules: plain en-GB, sentence case. A title says what the figures show and never judges
 * them. Less or more owed is said in words, never with a plus or a minus.
 */

export const HOME_CHARTS = {
  heading: "Charts",
  add: "Add a chart",
  addHint: "Each one is drawn from your own figures.",
  change: "Change this chart",
  moveUp: "Move up",
  moveDown: "Move down",
  takeOff: "Take off Home",
  estimate: "Estimate",
  onHome: "On Home",
  addToHome: "Add to Home",
  save: "Save chart",
  cancel: "Cancel",
  counts: "What it counts",
  shows: "What it shows",
  singleAccounts: "Pick single accounts",
  groupsOnly: "Show groups only",
  back: "How far back",
  ahead: "How far ahead",
  view: "Show as",
  width: "Width on Home",
  previewNote: "Changes show in the preview before you save.",
  loadFailed: "We could not load your charts. Reload the page to try again.",
  saveFailed: "We could not save your charts. Nothing has changed. Try again.",
  amountsHidden: "This chart is not drawn while your amounts are hidden.",
  most: "Home holds up to 12 charts. Take one off to add another.",
  noneShown: "You have taken every chart off Home.",
  bringBack: "Bring back the charts",
  broughtBack: "Your charts are back on Home.",
  added: (name: string): string => `${name} is on Home`,
  changed: (name: string): string => `${name} is saved`,
  taken: (name: string, left: number): string =>
    `${name} is off Home. ${left === 0 ? "No charts are left." : `${left} ${left === 1 ? "chart is" : "charts are"} left.`}`,
  showAll: (rows: number): string => `Show all ${rows} rows`,
  showFewer: "Show fewer rows",
  moved: (name: string, place: number, of: number): string => `${name} is now ${place} of ${of}`,
  menu: (title: string): string => `Options for ${title}`,
} as const;

export const HOME_CHART_NAMES: Readonly<Record<HomeChartType, { name: string; hint: string }>> = {
  pie: { name: "Pie", hint: "Splits a total into its parts" },
  line: { name: "Line", hint: "Follows amounts over time" },
  bar: { name: "Bar", hint: "Compares months side by side" },
  steps: { name: "What moved it", hint: "Shows what changed your net worth" },
  ownAndOwe: { name: "Own and owe", hint: "Compares both sides each month" },
  blocks: { name: "Blocks", hint: "Shows where your money sits" },
  goalMarks: { name: "Goal marks", hint: "Marks your goals on your savings" },
  thenAndNow: { name: "Then and now", hint: "Compares each account on two dates" },
  inAndOut: { name: "In and out", hint: "Shows the year ahead in your budget" },
  datesAhead: { name: "Dates ahead", hint: "Shows when rates and costs end" },
  daysWorked: { name: "Days worked", hint: "Shows your work log by day" },
  taxSteps: { name: "Tax steps", hint: "Shows the tax bands your pay reaches" },
};

/** The kinds of chart under "Add a chart", grouped by what they are about. */
export const HOME_CHART_AREAS: ReadonlyArray<{
  name: string;
  types: ReadonlyArray<HomeChartType>;
}> = [
  { name: "Net worth", types: ["line", "steps", "ownAndOwe", "blocks", "thenAndNow"] },
  { name: "Budget and income", types: ["pie", "bar", "inAndOut"] },
  { name: "Savings and dates", types: ["goalMarks", "datesAhead"] },
  { name: "Tax and work", types: ["taxSteps", "daysWorked"] },
];

export const HOME_CHART_SOURCE_NAMES: Readonly<Record<HomeChartSource, string>> = {
  budget: "Your budget",
  accounts: "Your accounts",
  netWorth: "Net worth",
  pay: "Take-home pay",
  goals: "Your goals",
  dates: "Your dates",
  hours: "Hours",
  earnings: "Earnings",
  thisYear: "This tax year",
  lastYear: "Last tax year",
};

export const HOME_CHART_VIEW_NAMES: Readonly<Record<HomeChartView, string>> = {
  chart: "Chart",
  table: "Table",
};

export const HOME_CHART_WIDTH_NAMES: Readonly<Record<HomeChartWidth, string>> = {
  half: "Half",
  full: "Full",
};

/** "6 months", "1 year", "18 months", or "All" for every month there is. */
export function homeChartSpan(months: number): string {
  if (months === 0) {
    return "All";
  }
  return months === 12 ? "1 year" : `${months} months`;
}

const GROUP_NAMES: Readonly<Record<HomeChartGroup, string>> = {
  cash: "Cash",
  savings: "Savings",
  investments: "Investments",
  pensions: "Pensions",
  property: "Property",
  other: "Other accounts",
  debts: "Cards and loans",
  mortgages: "Mortgages",
  studentLoans: "Student loans",
};

const BUDGET_NAMES: Readonly<Record<BudgetPieKey, string>> = {
  housing: "Housing",
  debt: "Debt",
  savings: "Savings",
  bills: "Bills",
  expenses: "Expenses",
  other: "Other",
  leftOver: "Left over",
};

const DATE_NAMES: Readonly<Record<DateAheadKind, string>> = {
  fixedRate: "Fixed mortgage rate ends",
  zeroPercent: "Card 0% deal ends",
  selfAssessment: "Self Assessment payment date",
  budgetLine: "Budget line",
};

const DATE_KIND_NAMES: Readonly<Record<DateAheadKind, string>> = {
  fixedRate: "Fixed mortgage rates",
  zeroPercent: "Card 0% deals",
  selfAssessment: "Self Assessment payment dates",
  budgetLine: "Budget lines that start or end",
};

const has = <Names extends object>(
  names: Names,
  key: string,
): key is Extract<keyof Names, string> => Object.hasOwn(names, key);

/** A kind of account, or a part of the budget where `of` says the chart is of one. */
export function homeChartKeyName(key: string, of: "budget" | "accounts" = "accounts"): string {
  if (of === "budget") {
    return has(BUDGET_NAMES, key) ? BUDGET_NAMES[key] : key;
  }
  if (key === "netWorth") {
    return HOME_CHART_SOURCE_NAMES.netWorth;
  }
  return has(GROUP_NAMES, key) ? GROUP_NAMES[key] : key;
}

/** The label of a part in the editor's list. */
export function homeChartPartName(
  type: HomeChartType,
  source: string,
  part: HomeChartPart,
): string {
  if (part.name !== null) {
    return part.name;
  }
  if (type === "inAndOut") {
    return "Count savings as money out";
  }
  if (type === "datesAhead") {
    return has(DATE_KIND_NAMES, part.key) ? DATE_KIND_NAMES[part.key] : part.key;
  }
  return homeChartKeyName(part.key, source === "budget" ? "budget" : "accounts");
}

const pounds = (amount: number): string => formatCurrency(Math.round(amount));
const exact = (amount: number): string =>
  formatCurrency(amount, undefined, { fractionDigits: Number.isInteger(amount) ? 0 : 2 });
const percent = (rate: number): string => `${Math.round(rate * 100)}%`;
const count = (n: number, one: string, many = `${one}s`): string =>
  `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;
const monthName = (month: string): string => formatMonth(month).replace(/ \d{4}$/, "");

/** The date of something ahead: "31 January 2027", or "March 2027" where it has no day. */
export const dateAheadWhen = (date: string): string =>
  date.length === 7 ? formatMonth(date) : longDate(date);

/** What happens on a date ahead. */
export function dateAheadName({ kind, name, change }: DateAhead): string {
  return kind === "budgetLine"
    ? `${name || "A budget line"} ${change ?? "changes"}`
    : DATE_NAMES[kind];
}

/** "£970 less owed", "£380 more", or "No change". */
export function changeInWords(change: number, owed: boolean): string {
  return Math.round(change) === 0
    ? "No change"
    : `${pounds(Math.abs(change))} ${change > 0 ? "more" : "less"}${owed ? " owed" : ""}`;
}

export interface HomeChartCell {
  text: string;
  /** What the column sorts by. */
  sort: number | string | null;
}

export interface HomeChartTable {
  columns: Array<{ label: string; figure: boolean }>;
  rows: Array<{ id: string; cells: Array<HomeChartCell> }>;
}

export interface HomeChartWords {
  /** What the figures show. */
  title: string;
  /** What the chart counts. */
  note: string;
  /** A caution about how it is drawn, at its foot. */
  foot: string | null;
  badge: "estimate" | "unverified" | null;
  table: HomeChartTable;
}

const words = (text: string): HomeChartCell => ({ text, sort: text });
const money = (amount: number | null): HomeChartCell =>
  amount === null ? { text: "Not set", sort: null } : { text: exact(amount), sort: amount };
const month = (key: string): HomeChartCell => ({ text: formatMonth(key), sort: key });
const table = (
  columns: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<HomeChartCell>>,
): HomeChartTable => ({
  columns: columns.map((label, i) => ({ label, figure: i > 0 })),
  rows: rows.map((cells, i) => ({ id: `${i}`, cells: [...cells] })),
});

/** The parts whose name takes "is". */
const SINGULAR: ReadonlySet<string> = new Set(["property", "cash", "housing", "debt"]);

/** "Property and mortgages are left out.", naming at most three. */
function leftOutNote(
  parts: ReadonlyArray<HomeChartPart>,
  leftOut: ReadonlyArray<string>,
  of: "budget" | "accounts" = "accounts",
): string {
  const groups = [
    ...new Set(
      parts.flatMap(({ key, group }) => {
        const out = leftOut.includes(key) ? key : group && leftOut.includes(group) ? group : null;
        return out ? [out] : [];
      }),
    ),
  ];
  const names = groups.map((key) => {
    const part = parts.find((p) => p.key === key);
    return of === "budget" && key === "other"
      ? "other costs"
      : (part?.name ?? homeChartKeyName(key, of).toLowerCase());
  });
  const single = parts
    .flatMap(({ key, within }) => (leftOut.includes(key) ? [] : (within ?? [])))
    .filter(({ key }) => leftOut.includes(key))
    .flatMap(({ name }) => (name ? [name] : []));
  const all = [...names, ...single];
  if (all.length === 0) {
    return "";
  }
  if (all.length > 3) {
    return `${count(all.length, "part")} are left out.`;
  }
  const last = all.at(-1) ?? "";
  const list = all.length === 1 ? last : `${all.slice(0, -1).join(", ")} and ${last}`;
  // A single account is one thing, whatever its name: "Easy access savings is left out."
  const one =
    all.length === 1 &&
    parts.some((p) => [p, ...(p.within ?? [])].some(({ name }) => name === last));
  const text = `${list} ${one || SINGULAR.has(list) ? "is" : "are"} left out.`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const TAKES: Readonly<Record<BudgetPieKey, string>> = {
  housing: "Housing takes",
  debt: "Debt takes",
  savings: "Savings take",
  bills: "Bills take",
  expenses: "Expenses take",
  other: "Other costs take",
  leftOver: "Left over is",
};

const PIE_OF: Readonly<
  Record<PieFigures["of"], { whole: string; note: (total: string) => string }>
> = {
  moneyIn: {
    whole: "your monthly money in",
    note: (total) => `This shares out the ${total} going into your budget each month.`,
  },
  moneyOut: {
    whole: "your monthly money out",
    note: (total) => `This shares out the ${total} going out of your budget each month.`,
  },
  someOut: {
    whole: "the parts shown",
    note: (total) => `This shares out ${total} of your monthly money out.`,
  },
  owned: {
    whole: "the total",
    note: (total) => `This shares out ${total} you own by kind of account.`,
  },
};

function pieWords(pie: PieFigures, leftOut: ReadonlyArray<string>): HomeChartWords {
  const budget = pie.of !== "owned";
  const { key, share } = pie.largest;
  const name = homeChartKeyName(key, budget ? "budget" : "accounts");
  const takes = has(TAKES, key) ? TAKES[key] : `${name} take`;
  const { whole, note } = PIE_OF[pie.of];
  return {
    title: budget ? `${takes} ${share} of ${whole}` : `${name}: ${share} of the total`,
    note: sentences(
      note(pounds(pie.total)),
      pie.of === "moneyIn" || pie.of === "moneyOut"
        ? ""
        : leftOutNote(
            pie.parts,
            leftOut.filter((out) => out !== "leftOver"),
            budget ? "budget" : "accounts",
          ),
      leftOutSentence(pie.notCounted ?? []),
    ),
    foot: null,
    badge: null,
    table: table(
      [budget ? "Part" : "Kind of account", "Amount", "Share"],
      pie.slices.map((slice) => [
        words(homeChartKeyName(slice.key, budget ? "budget" : "accounts")),
        money(slice.amount),
        { text: slice.share, sort: slice.amount },
      ]),
    ),
  };
}

const upOrDown = (change: number): string =>
  Math.round(change) === 0
    ? "the same as"
    : `${change > 0 ? "up" : "down"} ${pounds(Math.abs(change))} since`;

function lineWords(line: LineFigures, leftOut: ReadonlyArray<string>): HomeChartWords {
  const first = line.months[0]?.month ?? "";
  const all = [...line.lines, ...line.others];
  const lead = line.lines[0];
  const since = lead ? `${upOrDown(lead.change)} ${formatMonth(first)}` : "";
  const name = homeChartKeyName(lead?.key ?? "netWorth");
  const isNetWorth = lead?.key === "netWorth";
  const verb = isNetWorth || SINGULAR.has(name.toLowerCase()) ? "is" : "are";
  return {
    title:
      lead?.owed && Math.round(lead.change) !== 0
        ? `${name}: ${changeInWords(lead.change, true)} since ${formatMonth(first)}`
        : `${name} ${verb} ${since}`,
    note: isNetWorth
      ? sentences(
          "This uses the balances you have recorded.",
          leftOutSentence(line.notCounted ?? []),
        )
      : sentences(
          "Each line is one kind of account.",
          line.others.length > 0
            ? `${count(line.others.length, "smaller kind")} ${line.others.length === 1 ? "is" : "are"} only in the table.`
            : "",
          leftOutNote(line.parts, leftOut),
          leftOutSentence(line.notCounted ?? []),
        ),
    foot: null,
    badge: null,
    table: table(
      ["Month", ...all.map(({ key }) => homeChartKeyName(key))],
      line.months.map(({ month: key }, i) => [
        month(key),
        ...all.map(({ values }) => money(values[i] ?? null)),
      ]),
    ),
  };
}

function barWords(bar: BarFigures): HomeChartWords {
  const first = bar.bars[0]?.month ?? bar.latest.month;
  const pay = bar.of === "takeHome";
  const gaps = bar.bars.some(({ value }) => value === null);
  const latest = `${pounds(bar.latest.value)} in ${monthName(bar.latest.month)}`;
  return {
    title: pay ? `Take-home pay of ${latest}` : `Net worth of ${latest}`,
    note: sentences(
      `This covers each month since ${formatMonth(first)}.`,
      gaps
        ? `A month ${pay ? "whose take-home pay is not known" : "with no balances recorded"} has no bar.`
        : "",
      leftOutSentence(bar.notCounted ?? []),
    ),
    foot: null,
    badge: bar.estimated ? "unverified" : null,
    table: table(
      ["Month", pay ? "Take-home pay" : "Net worth"],
      bar.bars.map((b) => [month(b.month), money(b.value)]),
    ),
  };
}

/** What a step did, by its kind of account: "Mortgage paid down", "Less owed". */
export function stepName(key: HomeChartGroup, effect: number): string {
  if (key === "property") {
    return "Property value";
  }
  if (key === "mortgages") {
    return effect > 0 ? "Mortgage paid down" : "More mortgage owed";
  }
  if (key === "debts") {
    return effect > 0 ? "Less owed" : "More owed";
  }
  if (key === "studentLoans") {
    return effect > 0 ? "Less student loan" : "More student loan";
  }
  return GROUP_NAMES[key];
}

function stepsWords(steps: StepsFigures, leftOut: ReadonlyArray<string>): HomeChartWords {
  const out = leftOutNote(steps.parts, leftOut);
  return {
    title: `${out ? "The parts shown are" : "Net worth is"} ${upOrDown(steps.change)} ${formatMonth(steps.fromMonth)}`,
    note: sentences(
      "Each step carries on from the one before it.",
      steps.accountsChanged ? "An account added or closed since then counts in full." : "",
      out,
      leftOutSentence(steps.notCounted ?? []),
    ),
    foot: null,
    badge: null,
    table: table(
      ["Part", "Change to net worth"],
      [
        ...steps.steps.map(({ key, effect }) => [
          words(stepName(key, effect)),
          { text: signed(effect), sort: effect },
        ]),
        [words("Whole change"), { text: signed(steps.change), sort: steps.change }],
      ],
    ),
  };
}

/** "+£970" or "-£380": what a step did to net worth. */
export const signed = (amount: number): string => `${amount > 0 ? "+" : ""}${pounds(amount)}`;

const sideWords = (verb: string, change: number): string =>
  Math.round(change) === 0
    ? `${verb} the same`
    : `${verb} ${pounds(Math.abs(change))} ${change > 0 ? "more" : "less"}`;

function ownAndOweWords(both: OwnAndOweFigures, leftOut: ReadonlyArray<string>): HomeChartWords {
  return {
    title: `You ${sideWords("own", both.ownChange)} and ${sideWords("owe", both.oweChange)}`,
    note: sentences(
      `This compares now with ${formatMonth(both.months[0]?.month ?? "")}.`,
      leftOutNote(both.parts, leftOut),
      leftOutSentence(both.notCounted ?? []),
    ),
    foot: null,
    badge: null,
    table: table(
      ["Month", OWN_AND_OWE.own, OWN_AND_OWE.owe],
      both.months.map((m) => [month(m.month), money(m.own), money(m.owe)]),
    ),
  };
}

export const OWN_AND_OWE = { own: "What you own", owe: "What you owe" } as const;

/** A block's name in the list under the chart, or drawn on the block where it has to be short. */
export function blockName(
  { key, name }: { key: string; name: string | null },
  lessMortgage: boolean,
) {
  if (key === "home") {
    return lessMortgage ? "Property less mortgage" : "Property";
  }
  return name ?? "Other accounts";
}

function blocksWords(blocks: BlocksFigures, leftOut: ReadonlyArray<string>): HomeChartWords {
  return {
    title: blocks.lessMortgage
      ? `${pounds(blocks.total)} is yours once your mortgage is taken off`
      : `You own ${pounds(blocks.total)}${blocks.noEquity ? " besides your property" : ""}`,
    note: sentences(
      "Each block's size is its share. Cards and loans are not taken off.",
      blocks.noEquity
        ? "Your mortgage is at least what your property is worth, so it has no block."
        : "",
      leftOutNote(blocks.parts, leftOut),
      leftOutSentence(blocks.notCounted ?? []),
    ),
    foot: null,
    badge: null,
    table: table(
      ["Account", "Amount"],
      blocks.blocks.map((block) => [
        words(blockName(block, blocks.lessMortgage)),
        money(block.amount),
      ]),
    ),
  };
}

/** How many more there was no room for: "2 more accounts are not shown." */
const notShown = (n: number, one: string): string =>
  n === 0 ? "" : `${count(n, `more ${one}`)} ${n === 1 ? "is" : "are"} not shown.`;

function goalWords(goals: GoalMarksFigures): HomeChartWords {
  return {
    title: `${pounds(goals.saved)} saved beside your ${goals.goals === 1 ? "goal" : `${goals.goals} goals`}`,
    note: sentences(
      "Each goal is measured against its whole account.",
      notShown(goals.notDrawn, "account"),
    ),
    foot: null,
    badge: null,
    table: table(
      ["Goal", "Account", "Goal amount", "Saved in the account"],
      goals.columns.flatMap(({ name, saved, marks }) =>
        marks.map((mark) => [
          words(mark.label || GOAL_UNNAMED),
          words(name),
          money(mark.target),
          money(saved),
        ]),
      ),
    ),
  };
}

export const GOAL_UNNAMED = "Goal";

function thenAndNowWords(pairs: ThenAndNowFigures, leftOut: ReadonlyArray<string>): HomeChartWords {
  const since = formatMonth(pairs.fromMonth);
  const most = pairs.pairs.reduce<ThenAndNowFigures["pairs"][number] | undefined>(
    (top, pair) => (top && Math.abs(top.change) >= Math.abs(pair.change) ? top : pair),
    undefined,
  );
  return {
    title:
      most && Math.round(most.change) !== 0
        ? `${most.name}: ${changeInWords(most.change, most.owed)} since ${since}`
        : `No change since ${since}`,
    note: sentences(
      `Each line joins ${since} to now for one account.`,
      notShown(pairs.notDrawn, "account"),
      pairs.atOneEnd > 0
        ? `${count(pairs.atOneEnd, "account")} added or closed since then ${pairs.atOneEnd === 1 ? "has" : "have"} no line.`
        : "",
      leftOutNote(pairs.parts, leftOut),
      leftOutSentence(pairs.notCounted ?? []),
    ),
    foot: null,
    badge: null,
    table: table(
      ["Account", since, "Now", "Change"],
      pairs.pairs.map((pair) => [
        words(pair.name),
        money(pair.before),
        money(pair.now),
        { text: changeInWords(pair.change, pair.owed), sort: pair.change },
      ]),
    ),
  };
}

/** "£172 left over", or "£40 short". */
export const leftOverInWords = (leftOver: number): string =>
  leftOver < 0 ? `${pounds(-leftOver)} short` : `${pounds(leftOver)} left over`;

function inAndOutWords(both: InAndOutFigures): HomeChartWords {
  const now = both.months[0]?.leftOver ?? 0;
  const { firstChange } = both;
  return {
    title: firstChange
      ? `${leftOverInWords(now)} a month until ${formatMonth(firstChange.month)}`
      : `${leftOverInWords(now)} each month`,
    note: sentences(
      `This uses the dates on your budget lines for the next ${both.months.length} months.`,
      both.countsSavings ? "Savings count as money out." : "Savings are left out.",
    ),
    foot: both.months.some(({ moneyIn, moneyOut }) => Math.min(moneyIn, moneyOut) <= 0)
      ? null
      : `The scale does not start at ${pounds(0)}.`,
    badge: "estimate",
    table: table(
      ["Month", "Money in", "Money out", "Left over"],
      both.months.map((m) => [
        month(m.month),
        money(m.moneyIn),
        money(m.moneyOut),
        money(m.leftOver),
      ]),
    ),
  };
}

function datesWords(dates: DatesAheadFigures, months: number | null): HomeChartWords {
  const all = dates.dates.length + dates.notDrawn;
  return {
    title: `${count(all, "date")} in the next ${count(months ?? 0, "month")}`,
    note: sentences(
      "These come from your accounts and your budget.",
      dates.dates.some(({ kind }) => kind === "selfAssessment")
        ? "Self Assessment payment dates are the same for everyone."
        : "",
      dates.notDrawn > 0 ? `The first ${dates.dates.length} are shown.` : "",
    ),
    foot: null,
    badge: null,
    table: table(
      ["What", "When"],
      dates.dates.map((date) => [
        words(dateAheadName(date)),
        { text: dateAheadWhen(date.date), sort: date.date },
      ]),
    ),
  };
}

function daysWords(days: DaysWorkedFigures): HomeChartWords {
  const hours = `${days.hours.toLocaleString("en-GB")} ${days.hours === 1 ? "hour" : "hours"}`;
  const over = `over ${count(days.daysWithWork, "day")} since ${monthName(days.fromMonth)}`;
  return {
    title: days.of === "hours" ? `${hours} ${over}` : `${pounds(days.earnings)} earned ${over}`,
    note: "These come from your work log.",
    foot: null,
    badge: null,
    table: table(
      ["Day", "Hours", "Earned"],
      days.days
        .filter(({ hours: h, amount }) => h > 0 || amount > 0)
        .map((day) => [
          { text: longDate(day.date), sort: day.date },
          { text: day.hours.toLocaleString("en-GB"), sort: day.hours },
          money(day.amount),
        ]),
    ),
  };
}

/** The key under the days: "None", "Up to 3 hours", "Up to 5", "Over 5". */
export function dayLevelNames({ of, limits }: DaysWorkedFigures): [string, string, string, string] {
  const [low, high] = of === "hours" ? limits.map(String) : limits.map(pounds);
  return ["None", `Up to ${low}${of === "hours" ? " hours" : ""}`, `Up to ${high}`, `Over ${high}`];
}

function taxWords(tax: TaxStepsFigures): HomeChartWords {
  const inBand = tax.reached.rate > 0;
  return {
    title: inBand
      ? `Your pay reaches into the ${percent(tax.reached.rate)} tax band`
      : "Your pay is within your Personal Allowance",
    note: sentences(
      `The filled area is Income Tax on your pay at the rates for the ${taxYearInWords(tax.taxYear)} tax year.`,
      tax.scottish ? "It uses Scottish rates." : "",
      "Other income is not counted.",
    ),
    foot: null,
    badge: "unverified",
    table: table(
      ["Rate", "Income taxed at it", "Income Tax"],
      tax.steps
        .filter(({ income }) => income > 0)
        .map((step) => [
          { text: percent(step.rate), sort: step.rate },
          money(step.income),
          money(step.tax),
        ]),
    ),
  };
}

/** A chart's words, or null while it has nothing to draw. */
export function homeChartWords(
  { leftOut, months }: Pick<HomeChart, "leftOut" | "months">,
  figures: HomeChartFigures,
): HomeChartWords | null {
  switch (figures.kind) {
    case "empty":
      return null;
    case "pie":
      return pieWords(figures, leftOut);
    case "line":
      return lineWords(figures, leftOut);
    case "bar":
      return barWords(figures);
    case "steps":
      return stepsWords(figures, leftOut);
    case "ownAndOwe":
      return ownAndOweWords(figures, leftOut);
    case "blocks":
      return blocksWords(figures, leftOut);
    case "goalMarks":
      return goalWords(figures);
    case "thenAndNow":
      return thenAndNowWords(figures, leftOut);
    case "inAndOut":
      return inAndOutWords(figures);
    case "datesAhead":
      return datesWords(figures, months);
    case "daysWorked":
      return daysWords(figures);
    case "taxSteps":
      return taxWords(figures);
  }
}

/** What a chart with nothing to draw is waiting for. */
export const HOME_CHART_EMPTY: Readonly<Record<HomeChartNeed, string>> = {
  accounts: "Add an account to draw this chart.",
  months: "This chart needs balances recorded in two different months.",
  threeMonths: "This chart needs three months of balances.",
  budget: "Add your spending to your budget to draw this chart.",
  income: "Add your income to your budget to draw this chart.",
  pay: "Add your pay to draw this chart.",
  payMonths: "This chart needs three months of pay. Say on Income when yours began.",
  goals: "Add a savings goal with an amount to draw this chart.",
  dates: "No saved dates fall in this time.",
  work: "Nothing is in your work log for this time.",
  takeHome: "Add your take-home pay to draw this chart.",
  notCounted:
    "Your net worth counts none of the accounts this chart could draw. You can choose what counts in Settings.",
  noEquity: "Your mortgage is at least what your property is worth, so there is nothing to draw.",
  notRead: "We could not read these figures. Try again later.",
  leftOut: "Everything this chart could count is left out.",
};
