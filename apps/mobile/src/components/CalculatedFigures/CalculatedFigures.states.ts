import type { CalculatedFiguresProps } from "./CalculatedFigures";

const noop = () => {};

/** A £150,000 mortgage at 4.5% all year: 150,000 x 4.5% = £6,750. */
const mortgage: CalculatedFiguresProps["offers"][number] = {
  kind: "mortgage_interest",
  accountId: "m1",
  accountName: "Flat 2 mortgage",
  ratePct: 4.5,
  amount: 6750,
  sharePercent: 100,
  ratePeriods: [],
  usesRatePeriods: false,
  usesAccountRate: true,
  accountRatePct: 4.5,
  accountVersion: null,
};

const savings: CalculatedFiguresProps["offers"][number] = {
  ...mortgage,
  kind: "savings_interest",
  accountId: "s1",
  accountName: "Easy access",
  ratePct: 4,
  amount: 785.7,
  sharePercent: 50,
  accountRatePct: 4,
};

const base = {
  taxYear: "2026/27",
  rateDatesOnly: [],
  onAdd: noop,
  onEditRateDates: noop,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const calculatedFiguresStates = {
  mortgageAndSavings: { ...base, offers: [mortgage, savings] },
  datedRates: {
    ...base,
    offers: [
      {
        ...mortgage,
        ratePeriods: [{ startDate: "2024-10-01", endDate: "2026-09-30", ratePct: 2 }],
        usesRatePeriods: true,
      },
    ],
  },
  rateDatesOnly: {
    ...base,
    offers: [],
    rateDatesOnly: [
      {
        accountId: "m2",
        accountName: "Flat 3 mortgage",
        accountRatePct: 4.5,
        ratePeriods: [],
        accountVersion: null,
        reason: "recorded",
      },
      {
        accountId: "m3",
        accountName: "Flat 4 mortgage",
        accountRatePct: null,
        ratePeriods: [],
        accountVersion: null,
        reason: "noEstimate",
      },
    ],
  },
  adding: { ...base, offers: [mortgage, savings], adding: "m1" },
  nothing: { ...base, offers: [] },
} satisfies Record<string, CalculatedFiguresProps>;
