import {
  defaultDepositTarget,
  depositOutcome,
  depositReachedBy,
  selectSavingsForecast,
} from "@flump/finance-engine/savings";
import type { DepositTimelineValues, SavingsForecastValues } from "@flump/finance-engine/savings";
import type { SavingsWhatIfProps } from "./SavingsWhatIf";

const noop = () => {};

/** The home owner's savings (personas.ts HOMEOWNER): £17,600 with £300 a month going in at 4.1%. */
const STARTING = 17_600;
const FORECAST: SavingsForecastValues = {
  monthly: 300,
  rate: 4.1,
  years: 5,
  todaysMoney: false,
  goal: null,
};
const DEPOSIT: DepositTimelineValues = {
  targetDeposit: defaultDepositTarget(STARTING),
  monthlySaving: 300,
  startingAmount: STARTING,
};
/** November 2026, the check-in tests' clock, so "Reached by" does not move with the clock. */
const FROM = { year: 2026, month: 11 };

const forecastState = (values: SavingsForecastValues) => ({
  forecastValues: values,
  forecast: selectSavingsForecast(values, STARTING),
});

const depositState = (values: DepositTimelineValues, rate: number | null = 4.1) => {
  const deposit = depositOutcome(values, rate);
  return {
    depositValues: values,
    deposit,
    depositRate: rate,
    reachedBy: deposit.kind === "months" ? depositReachedBy(FROM, deposit.months) : null,
  };
};

const base = {
  tool: "forecast",
  onToolChange: noop,
  onForecastChange: noop,
  onDepositChange: noop,
  startYear: 2026,
  ...forecastState(FORECAST),
  ...depositState(DEPOSIT),
} as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const savingsWhatIfStates = {
  /** Balance over time, from the saved figures. */
  grow: base,
  /** With a goal of £30,000. */
  goal: { ...base, ...forecastState({ ...FORECAST, goal: 30_000 }) },
  /** Nothing going in and no rate: the prompt, no chart. */
  flat: { ...base, ...forecastState({ ...FORECAST, monthly: null, rate: null }) },
  /** Time to a target, opening on the next round £5,000 (£20,000). */
  target: { ...base, tool: "deposit" },
  /** No account has a rate, so no interest is counted. */
  targetNoRate: { ...base, tool: "deposit", ...depositState(DEPOSIT, null) },
  /** Further off than the 50 years the engine looks ahead. */
  targetNotWithin: {
    ...base,
    tool: "deposit",
    ...depositState({ ...DEPOSIT, targetDeposit: 5_000_000 }),
  },
  /** No monthly saving and no rate: the target is never reached. */
  targetNotReached: {
    ...base,
    tool: "deposit",
    ...depositState({ ...DEPOSIT, monthlySaving: null }, null),
  },
} satisfies Record<string, SavingsWhatIfProps>;
