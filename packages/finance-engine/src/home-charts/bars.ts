import { addCheckInMonths } from "../check-in.js";
import { isFigureKnown } from "../picture/figure.js";
import { selectTakeHome } from "../picture/selectors/take-home.js";
import { getUkTaxYearForDate, isSupportedUkTaxYear } from "../uk-tax-year-calendar.js";
import { emptyChart, FEWEST_MONTHS } from "./types.js";
import type {
  HomeChartChoice,
  HomeChartSavedData,
  HomeChartEmpty,
  HomeChartMonth,
  HomeChartResult,
} from "./types.js";

export interface MonthBar {
  month: HomeChartMonth;
  /** Null draws no bar: there is no figure, which is not £0. */
  value: number | null;
}

export interface BarFigures extends HomeChartResult<"bar"> {
  of: "takeHome" | "netWorth";
  bars: Array<MonthBar>;
  latest: { month: HomeChartMonth; value: number };
  /** Worked out from saved pay, so it is an estimate. False for typed amounts and net worth. */
  estimated: boolean;
}

/**
 * Take-home pay in a month: the pay in force then, taxed at that year's rates with the pension and
 * student loan answers saved now. Null when no pay is known for the month.
 */
function takeHomeIn(
  month: HomeChartMonth,
  thisMonth: HomeChartMonth,
  { facts, pay, payHistory }: HomeChartSavedData,
): { monthly: number; estimated: boolean } | null {
  const inForce = [...(payHistory ?? [])]
    .filter(({ startMonth }) => startMonth && startMonth <= month)
    .sort((a, b) => (a.startMonth ?? "").localeCompare(b.startMonth ?? ""))
    .at(-1);
  if (month !== thisMonth && !inForce) {
    return null;
  }
  const held = month === thisMonth || inForce?.current === true;
  const then = held ? pay : (inForce ?? null);
  if (then?.kind === "take_home") {
    return { monthly: then.amount, estimated: false };
  }
  if (!then || (!held && then.kind === "hourly")) {
    // An earlier hourly rate says nothing about the hours worked at it.
    return null;
  }
  if (!held && facts.ukRules === false) {
    // Outside the UK only the take-home pay typed in is known.
    return null;
  }
  const taxYear = getUkTaxYearForDate(`${month}-28`);
  if (!isSupportedUkTaxYear(taxYear)) {
    return null;
  }
  const figure = selectTakeHome(facts, {
    taxYear,
    ...(held ? null : { overrides: { annualSalary: then.amount } }),
  });
  return isFigureKnown(figure) ? { monthly: figure.value.monthly, estimated: true } : null;
}

export function selectBars(
  choice: HomeChartChoice,
  data: HomeChartSavedData,
): BarFigures | HomeChartEmpty {
  const ofPay = choice.source === "pay";
  if (ofPay && !data.payHistory) {
    return emptyChart("notRead");
  }
  const thisMonth = data.today.slice(0, 7);
  const count = Math.max(1, choice.months ?? 1);
  const months = Array.from({ length: count }, (_, i) =>
    addCheckInMonths(thisMonth, i + 1 - count),
  );
  const recorded = new Map(
    data.series
      .filter(({ allCarried, month }) => !allCarried || month === thisMonth)
      .map(({ month, netWorth }) => [month, netWorth]),
  );
  let estimated = false;
  const all = months.map((month): MonthBar => {
    if (!ofPay) {
      return { month, value: recorded.get(month) ?? null };
    }
    const takeHome = takeHomeIn(month, thisMonth, data);
    estimated ||= takeHome?.estimated === true;
    return { month, value: takeHome?.monthly ?? null };
  });
  const bars = all.slice(all.findIndex(({ value }) => value !== null));
  const last = bars.at(-1);
  const unpaid = data.facts.ukRules === false ? "takeHome" : "pay";
  const known = bars.filter(({ value }) => value !== null).length;
  if (!last || last.value === null || known < FEWEST_MONTHS) {
    return emptyChart(ofPay ? (last?.value == null ? unpaid : "payMonths") : "threeMonths");
  }
  return {
    kind: "bar",
    of: ofPay ? "takeHome" : "netWorth",
    parts: [],
    notCounted: ofPay ? undefined : data.netWorthLeftOut,
    bars,
    latest: { month: last.month, value: last.value },
    estimated,
  };
}
