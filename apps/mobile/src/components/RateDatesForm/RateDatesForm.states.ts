import type { RateDatesFormProps } from "./RateDatesForm";

const noop = () => {};

const target: RateDatesFormProps["target"] = {
  accountId: "m1",
  accountName: "Flat 2 mortgage",
  accountRatePct: 5.1,
  ratePeriods: [{ startDate: "2024-05-01", endDate: "2026-09-30", ratePct: 2.19 }],
  accountVersion: null,
};

const base = { target, taxYear: "2026/27", onSave: noop, onCancel: noop };

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const rateDatesFormStates = {
  saved: base,
  noRates: { ...base, target: { ...target, accountRatePct: null, ratePeriods: [] } },
  failed: { ...base, error: "We could not save the rate dates. Nothing has changed. Try again." },
  offline: { ...base, offline: true },
} satisfies Record<string, RateDatesFormProps>;
