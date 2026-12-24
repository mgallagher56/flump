import type { FigureWorking, HomeCardLine, HomeCardLineKey } from "@flump/finance-engine";
import { formatCompactCurrency, formatCurrency, formatMonthYear } from "@flump/format";

export const FITTED_SCALE = "The scale does not start at zero.";

const SUBJECT: Record<HomeCardLineKey, string> = {
  debt: "Cards and loans",
  mortgage: "Mortgage balance",
  savings: "Savings and investments",
  pension: "Pension pots",
};

export const pounds = (value: number): string => formatCurrency(Math.round(value));
export const eachMonth = (value: number): string =>
  value > 0 && value < 1 ? formatCurrency(value, undefined, { fractionDigits: 2 }) : pounds(value);
const shortPounds = (value: number): string =>
  formatCompactCurrency(Number(Math.round(value).toPrecision(3)));
export const shortMonth = (month: string): string => formatMonthYear(`${month}-01`);
export const longMonth = (month: string): string =>
  formatMonthYear(`${month}-01`, { month: "long" });

function assumption(key: HomeCardLineKey, { monthly, growth }: HomeCardLine): string {
  const amount = eachMonth(monthly);
  const rates = growth ? "at today's saved rates" : "with no interest or growth";
  switch (key) {
    case "debt":
      return "The estimate uses the same minimum payments as your debt-free date.";
    case "mortgage":
      return `The estimate assumes you keep paying ${amount} a month at today's saved rate.`;
    case "savings":
      return monthly > 0
        ? `The estimate assumes you keep saving ${amount} a month, ${rates}.`
        : "The estimate assumes today's saved rates, with nothing more paid in.";
    case "pension":
      return monthly > 0
        ? `The estimate assumes ${amount} a month keeps being paid in, ${rates}.`
        : "The estimate assumes today's saved rates, with nothing more paid in.";
  }
}

export function interestOnlyNote(count: number): Array<string> {
  if (count === 0) {
    return [];
  }
  return [
    `Your interest-only ${count === 1 ? "mortgage stays" : "mortgages stay"} at today's balance.`,
  ];
}

export function flatNote(count: number): Array<string> {
  if (count === 0) {
    return [];
  }
  return [
    count === 1
      ? "1 account stays at today's balance, as it has no saved rate or payment to use."
      : `${count} accounts stay at today's balance, as they have no saved rate or payment to use.`,
  ];
}

export interface HomeLineWords {
  /** The graph in words, for a screen reader. */
  summary: string;
  /** Beside the "Estimate" badge: "£16,048 in Dec 2027". Null without an estimate. */
  estimate: string | null;
  /** For the card's info button. */
  notes: Array<string>;
  /** Under the graph. `start` is null without history and `end` is null without an estimate. */
  axis: { start: string | null; now: string; end: string | null };
  /** The amounts at the two ends of the line, short: "£9.8k". */
  ends: { first: string; last: string };
}

/** The words a Home card's graph needs, on web and phone. */
export function homeLineWords(key: HomeCardLineKey, line: HomeCardLine): HomeLineWords {
  const first = line.recorded[0];
  const now = line.recorded.at(-1);
  const last = line.estimate?.at(-1);
  const hasHistory = line.recorded.length > 1;
  const history =
    hasHistory && first
      ? `${SUBJECT[key]} from ${pounds(first.value)} in ${longMonth(first.month)} to ${pounds(now?.value ?? 0)} now`
      : `${SUBJECT[key]} of ${pounds(now?.value ?? 0)} now`;
  const recordedNote =
    hasHistory && first
      ? [
          `On the graph, the solid line is recorded balances, from ${pounds(first.value)} in ${longMonth(first.month)}.`,
        ]
      : [];
  return {
    summary: last
      ? `${history}. Estimate: ${pounds(last.value)} in ${longMonth(last.month)}.`
      : `${history}.`,
    estimate: last
      ? `${pounds(last.value)}${key === "debt" ? " left" : ""} in ${shortMonth(last.month)}`
      : null,
    notes: last
      ? [
          ...recordedNote,
          hasHistory
            ? "The dotted line is an estimate."
            : "On the graph, the dotted line is an estimate.",
          assumption(key, line),
          ...interestOnlyNote(line.interestOnly),
          ...flatNote(line.accountsFlat),
        ]
      : recordedNote,
    axis: {
      start: hasHistory && first ? shortMonth(first.month) : null,
      now: "Now",
      end: last ? shortMonth(last.month) : null,
    },
    ends: {
      first: shortPounds(first?.value ?? 0),
      last: shortPounds((last ?? now)?.value ?? 0),
    },
  };
}

/** The cards' line of text when there is nothing to draw. */
export const HOME_LINE_PROMPTS = {
  savings: "Add what you save each month to see an estimate.",
  pension: "Add what is paid in each month to see an estimate.",
} as const;

export const HOME_LINE_BADGE = "Estimate";

/** A card's working with what its graph's estimate assumes added at the end. */
export const withLineNotes = (
  working: FigureWorking,
  notes: ReadonlyArray<string>,
): FigureWorking => ({
  ...working,
  notes: [...(working.notes ?? []), ...notes],
  ...(working.layoutNotes ? { layoutNotes: [...working.layoutNotes, ...notes] } : null),
});
