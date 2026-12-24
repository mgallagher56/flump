import type { AccountLine, HomeCardLineKey, HomeCardLinePoint } from "@flump/finance-engine";
import { flatNote, interestOnlyNote, longMonth, pounds, shortMonth } from "./homeLines.js";

const BALANCE_TITLE = "Your balance over time";

/** The section on Savings, Pension, Cards and loans, and Mortgage, on web and phone. */
export const ACCOUNT_LINES = {
  title: {
    savings: "Your savings over time",
    pension: "Your pots over time",
    debt: "What you owe over time",
    mortgage: BALANCE_TITLE,
  },
  withEstimate: "Recorded at your check-ins, then an estimate",
  recordedOnly: "Recorded at your check-ins",
  estimateOnly: "An estimate from your saved figures",
  ahead: "The next 12 months",
  range: "Months shown",
  year: "Past year",
  all: "All",
  recorded: "Recorded",
  estimate: "Estimate",
  tableMonth: "Month",
  tableAmount: "Amount",
} as const;

const FITTED_SCALE = "The scale does not start at zero.";

/** Under the Cards and loans line, whose accounts are cards and loans only. */
export const overdrawnNote = (count: number): string | null =>
  count === 0
    ? null
    : `Your overdrawn current ${count === 1 ? "account is" : "accounts are"} not in this line.`;

function condition(key: HomeCardLineKey, { monthly, growth, accounts }: AccountLine): string {
  const rates = growth ? " at the interest rates you saved" : ", with no interest or growth added";
  switch (key) {
    case "debt":
      return "if you keep making the minimum payments";
    case "mortgage":
      return `if you keep paying the same each month at the interest ${accounts === 1 ? "rate" : "rates"} you saved`;
    case "savings":
      return monthly > 0
        ? `if you keep saving the same each month${rates}`
        : "at the interest rates you saved, with nothing more paid in";
    case "pension":
      return monthly > 0
        ? `if the same keeps being paid in each month, ${growth ? "at the growth rates you saved" : "with no growth added"}`
        : "at the growth rates you saved, with nothing more paid in";
  }
}

const monthNumber = (month: string): number =>
  Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7));

/** No year where the month alone says which one: the axis has the year. */
function since(from: string, now: string): string {
  const months = monthNumber(now) - monthNumber(from);
  const [name = "", year = ""] = longMonth(from).split(" ");
  return months === 12 ? "over the past year" : `since ${months < 12 ? name : `${name} ${year}`}`;
}

function changeTitle(first: HomeCardLinePoint, now: HomeCardLinePoint): string {
  const change = Math.round(now.value) - Math.round(first.value);
  const when = since(first.month, now.month);
  return change === 0
    ? `No change ${when}`
    : `${change > 0 ? "Up" : "Down"} ${pounds(Math.abs(change))} ${when}`;
}

/** Room a label needs from its neighbour, as a share of the plot: on a phone, and on a wide page. */
const MONTH_ROOM = { narrow: 0.27, wide: 0.13 };
const AMOUNT_ROOM = { narrow: 0.36, wide: 0.2 };

export interface AccountLineLabel {
  text: string;
  /** From 0 (left) to 1. */
  x: number;
  /** Too close to its neighbour on a phone: only a wide chart draws it. */
  wideOnly: boolean;
  /** This month's. */
  now?: boolean;
}

export interface AccountLineAmount extends AccountLineLabel {
  /** From 0 (bottom) to 1. */
  y: number;
  /** The side of the point the line leaves free. */
  side: "above" | "below";
  /** Which part of the words sits at the point. */
  anchor: "start" | "middle" | "end";
  /** This month's, drawn stronger. */
  now: boolean;
}

/** How far the line climbs from one point to the next, 0 when it is near level. */
function slope(from: HomeCardLinePoint | undefined, to: HomeCardLinePoint | undefined): number {
  const rise = from && to ? to.y - from.y : 0;
  return Math.abs(rise) < 0.02 ? 0 : Math.sign(rise);
}

/** Two months from the point: about as far as its amount reaches along the line. */
const NEAR = 2;

function nowPlace(before: number, after: number): Pick<AccountLineAmount, "side" | "anchor"> {
  if (before < 0 && after > 0) {
    return { side: "below", anchor: "middle" };
  }
  const way = before + after;
  return { side: "above", anchor: way > 0 ? "end" : way < 0 ? "start" : "middle" };
}

export interface AccountLineWords {
  title: string;
  /** "Estimate: £16,048 a year from now, if you keep saving the same each month, …". Or null. */
  estimate: string | null;
  /** What the estimate leaves out, and that the scale is fitted. */
  notes: Array<string>;
  /** The chart in words, for a screen reader. */
  summary: string;
  /** The amounts by the first point, now and the end. */
  amounts: Array<AccountLineAmount>;
  /** The months under the plot. */
  months: Array<AccountLineLabel>;
  /** Every month, for "Show data". */
  rows: Array<{ key: string; month: string; amount: string; value: number; kind: string }>;
}

function between(
  x: number,
  text: string,
  room: { narrow: number; wide: number },
): Array<AccountLineLabel> {
  const gap = Math.min(x, 1 - x);
  return gap === 0 || gap >= room.wide
    ? [{ text, x, wideOnly: gap > 0 && gap < room.narrow, now: true }]
    : [];
}

function halfway(points: ReadonlyArray<HomeCardLinePoint>): Array<AccountLineLabel> {
  const from = points[0]?.x ?? 0;
  const to = points.at(-1)?.x ?? 0;
  const middle = points[Math.floor(points.length / 2)];
  return middle && points.length > 2 && to - from >= 0.4
    ? [{ text: shortMonth(middle.month), x: middle.x, wideOnly: true }]
    : [];
}

const row = ({ month, value }: HomeCardLinePoint, kind: string) => ({
  key: month,
  month: shortMonth(month),
  amount: pounds(value),
  value,
  kind,
});

function rowsOf({ recorded, estimate, carried }: AccountLine): AccountLineWords["rows"] {
  return [
    ...recorded.map((p, i) => {
      const isNow = i === recorded.length - 1;
      return row(
        p,
        carried[i]
          ? isNow
            ? "Your saved balance today"
            : "Carried from the last check-in"
          : ACCOUNT_LINES.recorded,
      );
    }),
    ...(estimate ?? []).slice(1).map((p) => row(p, ACCOUNT_LINES.estimate)),
  ];
}

/** The words a page's line needs, on web and phone. */
export function accountLineWords(key: HomeCardLineKey, line: AccountLine): AccountLineWords {
  const { recorded } = line;
  const first = recorded[0];
  const now = recorded.at(-1);
  const last = line.estimate?.at(-1);
  if (!first || !now) {
    return { title: "", estimate: null, notes: [], summary: "", amounts: [], months: [], rows: [] };
  }
  const hasHistory = recorded.length > 1;
  const title = hasHistory ? changeTitle(first, now) : ACCOUNT_LINES.ahead;
  const estimate = last
    ? `Estimate: ${pounds(last.value)}${key === "debt" ? " left" : ""} a year from now, ${condition(key, line)}.`
    : null;
  const ahead = line.estimate ?? [];
  const toNow = slope(recorded.at(-1 - NEAR) ?? first, now);
  const fromNow = slope(now, ahead[NEAR]);
  const toEnd = slope(ahead.at(-1 - NEAR), last);
  return {
    title,
    estimate,
    notes: [
      ...interestOnlyNote(last ? line.interestOnly : 0),
      ...flatNote(last ? line.accountsFlat : 0),
      ...(line.fromZero || first.value + now.value + (last?.value ?? 0) === 0
        ? []
        : [FITTED_SCALE]),
    ],
    summary: hasHistory
      ? `From ${pounds(first.value)} in ${longMonth(first.month)} to ${pounds(now.value)} now.`
      : `${pounds(now.value)} now.`,
    amounts: [
      ...(hasHistory
        ? [
            {
              text: pounds(first.value),
              x: 0,
              y: first.y,
              wideOnly: false,
              side: slope(first, recorded[NEAR] ?? now) > 0 ? "below" : "above",
              anchor: "start",
              now: false,
            } as const,
          ]
        : []),
      ...between(now.x, pounds(now.value), AMOUNT_ROOM).map((label): AccountLineAmount => ({
        ...label,
        y: now.y,
        now: true,
        ...(now.x === 0
          ? { side: fromNow > 0 ? "below" : "above", anchor: "start" }
          : now.x === 1
            ? { side: toNow < 0 ? "below" : "above", anchor: "end" }
            : nowPlace(toNow, fromNow)),
      })),
      ...(last
        ? [
            {
              text: pounds(last.value),
              x: 1,
              y: last.y,
              wideOnly: false,
              side: toEnd < 0 ? "below" : "above",
              anchor: "end",
              now: false,
            } as const,
          ]
        : []),
    ],
    months: [
      ...(hasHistory ? [{ text: shortMonth(first.month), x: 0, wideOnly: false }] : []),
      ...halfway(recorded),
      ...between(now.x, "Now", MONTH_ROOM),
      ...halfway(ahead),
      ...(last ? [{ text: shortMonth(last.month), x: 1, wideOnly: false }] : []),
    ],
    rows: rowsOf(line),
  };
}
