import { addBudgetMonths } from "../budget-dates.js";
import { PERSONAL_DATE_KINDS, reminderDatesAhead } from "../date-reminders.js";
import type { PersonalDateKind } from "../date-reminders.js";
import { emptyChart } from "./types.js";
import type {
  HomeChartChoice,
  HomeChartSavedData,
  HomeChartEmpty,
  HomeChartResult,
} from "./types.js";

const DATE_AHEAD_KINDS = [...PERSONAL_DATE_KINDS, "budgetLine"] as const;
export type DateAheadKind = PersonalDateKind | "budgetLine";

export interface DateAhead {
  kind: DateAheadKind;
  /** "YYYY-MM-DD", or "YYYY-MM" for a budget line, which has a month and no day. */
  date: string;
  /** The budget line's own name. Null for the other kinds. */
  name: string | null;
  /** A budget line starts or ends in this month. Null for the other kinds. */
  change: "starts" | "ends" | null;
  /** How far along the span it sits: 0 is today, 1 the end. */
  at: number;
}

export interface DatesAheadFigures extends HomeChartResult<"datesAhead"> {
  dates: Array<DateAhead>;
  /** The last month covered. */
  toMonth: string;
  /** How many later dates there was no room for. */
  notDrawn: number;
}

/** The most dates one chart shows, soonest first. */
const MAX_DATES_AHEAD = 6;

const DAYS_IN_MONTH = 30.4375;

const noon = (iso: string): number =>
  Date.parse(`${iso.length === 7 ? `${iso}-01` : iso}T12:00:00Z`);

/** Months from `today`, as a fraction. A month with no day counts from its first. */
function monthsAhead(today: string, date: string): number {
  return (noon(date) - noon(today)) / 86_400_000 / DAYS_IN_MONTH;
}

type Dated = Omit<DateAhead, "at">;

/**
 * The dates already saved on accounts and budget lines, and the Self Assessment payment dates for
 * someone with income to declare. Goal and paid-off-by dates are left out: a goal's date passing is
 * never pointed out (E35, test N3).
 */
export function selectDatesAhead(
  choice: HomeChartChoice,
  data: HomeChartSavedData,
): DatesAheadFigures | HomeChartEmpty {
  const thisMonth = data.today.slice(0, 7);
  const span = Math.max(1, choice.months ?? 1);
  const toMonth = addBudgetMonths(thisMonth, span);
  const saved = PERSONAL_DATE_KINDS.filter(
    (kind) => kind !== "selfAssessment" || data.selfAssessment,
  ).flatMap((kind) =>
    reminderDatesAhead(kind, data.reminderAccounts, data.today).map(({ date }): Dated => ({
      kind,
      date,
      name: null,
      change: null,
    })),
  );
  const lines = data.budgetRows.flatMap(({ name, startMonth, endMonth }): Array<Dated> => [
    ...(startMonth
      ? [{ kind: "budgetLine", date: startMonth, name, change: "starts" } as const]
      : []),
    ...(endMonth ? [{ kind: "budgetLine", date: endMonth, name, change: "ends" } as const] : []),
  ]);
  const ahead = [
    ...saved,
    ...lines.filter(({ date, change }) =>
      change === "ends" ? date >= thisMonth : date > thisMonth,
    ),
  ]
    .filter(({ date }) => date.slice(0, 7) <= toMonth)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.name ?? "").localeCompare(b.name ?? ""));
  const parts = DATE_AHEAD_KINDS.flatMap((key) =>
    ahead.some(({ kind }) => kind === key) ? [{ key, name: null, amount: null, owed: false }] : [],
  );
  const counted = ahead.filter(({ kind }) => !choice.leftOut.includes(kind));
  if (counted.length === 0) {
    return emptyChart(parts.length > 0 ? "leftOut" : "dates", parts);
  }
  return {
    kind: "datesAhead",
    parts,
    toMonth,
    dates: counted.slice(0, MAX_DATES_AHEAD).map((date) => ({
      ...date,
      at: Math.min(1, Math.max(0, monthsAhead(data.today, date.date) / span)),
    })),
    notDrawn: Math.max(0, counted.length - MAX_DATES_AHEAD),
  };
}
