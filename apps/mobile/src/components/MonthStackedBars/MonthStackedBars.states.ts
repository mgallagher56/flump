import type { MonthStackedBarsProps } from "./MonthStackedBars";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const monthStackedBarsStates = {
  holdings: {
    title: "What you own by month",
    summary: "The largest share is in pensions (60%). Months with no check-in show as dashed bars.",
    keyLabel: "What you own: chart key",
    chart: {
      series: [
        { key: "cash", name: "Cash", color: "chart.series4" },
        { key: "pensions", name: "Pensions", color: "chart.series6" },
        { key: "rest", name: "Everything else", color: "chart.series8" },
      ],
      months: [
        { month: "2026-09", carried: false, values: { cash: 2000, pensions: 6000, rest: 1000 } },
        { month: "2026-10", carried: true, values: { cash: 2000, pensions: 6000, rest: 1000 } },
        { month: "2026-11", carried: false, values: { cash: 3000, pensions: 6000, rest: 1000 } },
      ],
    },
  },
  debts: {
    title: "What you owe by month",
    summary: "What you owe changed by £1,500 since September 2026.",
    keyLabel: "What you owe: chart key",
    chart: {
      series: [
        { key: "debts", name: "Debts", color: "chart.debt" },
        { key: "mortgages", name: "Mortgages", color: "chart.primary" },
      ],
      months: [
        { month: "2026-09", carried: false, values: { debts: 2000, mortgages: 180_000 } },
        { month: "2026-10", carried: false, values: { debts: 1000, mortgages: 179_500 } },
      ],
    },
  },
} satisfies Record<string, MonthStackedBarsProps>;
