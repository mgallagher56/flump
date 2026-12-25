import { addCheckInMonths } from "../check-in.js";
import { getUkCalendarDate } from "../uk-tax-year-calendar.js";
import { emptyChart, sumOf } from "./types.js";
import type {
  HomeChartChoice,
  HomeChartSavedData,
  HomeChartEmpty,
  HomeChartResult,
} from "./types.js";

export interface WorkedDay {
  /** "YYYY-MM-DD". */
  date: string;
  hours: number;
  amount: number;
  /** 0 with nothing logged, then 1 to 3. */
  level: 0 | 1 | 2 | 3;
  /** The column, counting weeks from the first. */
  week: number;
  /** The row: 0 is Monday. */
  weekday: number;
}

export interface DaysWorkedFigures extends HomeChartResult<"daysWorked"> {
  of: "hours" | "earnings";
  fromMonth: string;
  /** Every day from the first of the first month to today. */
  days: Array<WorkedDay>;
  weeks: number;
  /** The most that levels 1 and 2 hold. */
  limits: [number, number];
  hours: number;
  earnings: number;
  daysWithWork: number;
}

const HOUR_LIMITS: [number, number] = [3, 5];
const DAY = 86_400_000;

/** A round amount at or above `value`: 1, 2 or 5 and noughts. */
function roundUp(value: number): number {
  const unit = 10 ** Math.floor(Math.log10(Math.max(1, value)));
  return ([1, 2, 5, 10].find((step) => step * unit >= value) ?? 10) * unit;
}

/** The work log day by day, darker for more hours or more earned. */
export function selectDaysWorked(
  choice: HomeChartChoice,
  data: HomeChartSavedData,
): DaysWorkedFigures | HomeChartEmpty {
  const of = choice.source === "earnings" ? "earnings" : "hours";
  if (!data.work) {
    return emptyChart("notRead");
  }
  const fromMonth = addCheckInMonths(data.today.slice(0, 7), 1 - Math.max(1, choice.months ?? 1));
  const first = Date.parse(`${fromMonth}-01T12:00:00Z`);
  const last = Date.parse(`${data.today}T12:00:00Z`);
  const logged = data.work.filter(({ date }) => date >= `${fromMonth}-01` && date <= data.today);
  const byDate = new Map<string, { hours: number; amount: number }>();
  for (const { date, hours, amount } of logged) {
    const day = byDate.get(date);
    byDate.set(date, {
      hours: sumOf([day?.hours ?? 0, hours]),
      amount: sumOf([day?.amount ?? 0, amount]),
    });
  }
  const measured = (day: { hours: number; amount: number }) =>
    of === "hours" ? day.hours : day.amount;
  const most = Math.max(0, ...[...byDate.values()].map(measured));
  if (most <= 0) {
    return emptyChart("work");
  }
  const third = roundUp(most / 3);
  const limits = of === "hours" ? HOUR_LIMITS : ([third, third * 2] satisfies [number, number]);
  const levelOf = (value: number): WorkedDay["level"] => {
    if (value <= 0) {
      return 0;
    }
    if (value <= limits[0]) {
      return 1;
    }
    return value <= limits[1] ? 2 : 3;
  };
  const offset = (new Date(first).getUTCDay() + 6) % 7;
  const days = Array.from({ length: Math.round((last - first) / DAY) + 1 }, (_, i): WorkedDay => {
    const date = getUkCalendarDate(new Date(first + i * DAY));
    const day = byDate.get(date) ?? { hours: 0, amount: 0 };
    return {
      date,
      ...day,
      level: levelOf(measured(day)),
      week: Math.floor((offset + i) / 7),
      weekday: (offset + i) % 7,
    };
  });
  return {
    kind: "daysWorked",
    of,
    parts: [],
    fromMonth,
    days,
    weeks: (days.at(-1)?.week ?? 0) + 1,
    limits,
    hours: sumOf(days.map(({ hours }) => hours)),
    earnings: sumOf(days.map(({ amount }) => amount)),
    daysWithWork: days.filter((day) => measured(day) > 0).length,
  };
}
