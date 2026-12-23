import type { MonthPanelsProps } from "./MonthPanels";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const monthPanelsStates = {
  holdings: {
    title: "What you own by month",
    summary: "The largest share is in pensions (60%). Filled dots mark months with a check-in.",
    chart: {
      series: [
        { key: "pensions", name: "Pensions", color: "chart.series6" },
        { key: "savings", name: "Savings", color: "chart.wealth" },
        { key: "rest", name: "Everything else", color: "chart.series8" },
      ],
      months: [
        { month: "2026-09", carried: false, values: { savings: 2000, pensions: 6000, rest: 1000 } },
        { month: "2026-10", carried: true, values: { savings: 2000, pensions: 6000, rest: 1000 } },
        { month: "2026-11", carried: false, values: { savings: 3000, pensions: 6000, rest: 1000 } },
      ],
    },
  },
  debts: {
    title: "What you owe by month",
    summary: "What you owe went down by £1,500 since September 2026.",
    chart: {
      series: [
        { key: "mortgages", name: "Mortgages", color: "chart.primary" },
        { key: "debts", name: "Debts", color: "chart.debt" },
      ],
      months: [
        { month: "2026-09", carried: false, values: { debts: 2000, mortgages: 180_000 } },
        { month: "2026-10", carried: false, values: { debts: 1000, mortgages: 179_500 } },
      ],
    },
  },
} satisfies Record<string, MonthPanelsProps>;
