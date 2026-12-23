import type { HouseholdRetirementResponse } from "@flump/api-contract";
import type { HouseholdRetirementProps } from "./HouseholdRetirement";

const noop = () => undefined;

/**
 * Both people share. Hand-worked sums (you + other = combined): lower 18,500 + 16,200 = 34,700;
 * middle 22,000 + 19,500 = 41,500; higher 26,400 + 23,100 = 49,500. Against a £40,000 target:
 * 34,700 - 40,000 = -5,300 (below), 41,500 - 40,000 = +1,500 (above), 49,500 - 40,000 = +9,500.
 */
export const BOTH_SHARING: HouseholdRetirementResponse = {
  members: [
    {
      addedBy: "you",
      retirementAge: 65,
      alreadyRetired: false,
      includesStatePension: true,
      incomeUnavailable: null,
      yearlyIncomeAfterTaxGbp: { lower: 18_500, middle: 22_000, higher: 26_400 },
      statePensionYearlyGbp: 11_973,
    },
    {
      addedBy: "other",
      retirementAge: 67,
      alreadyRetired: false,
      includesStatePension: false,
      incomeUnavailable: null,
      yearlyIncomeAfterTaxGbp: { lower: 16_200, middle: 19_500, higher: 23_100 },
      statePensionYearlyGbp: null,
    },
  ],
  // You retire first, at 65: your own first year, before your State Pension.
  beforeBothRetired: {
    retiredFirst: "you",
    yearlyIncomeAfterTaxGbp: { lower: 9800, middle: 13_400, higher: 17_900 },
    includesStatePension: false,
  },
  combined: {
    fromLaterRetirement: true,
    yearlyIncomeAfterTaxGbp: { lower: 34_700, middle: 41_500, higher: 49_500 },
  },
  target: { yearlyGbp: 40_000, differenceGbp: { lower: -5300, middle: 1500, higher: 9500 } },
};

/** Only the person shares; already retired; no target. */
const ONLY_ME: HouseholdRetirementResponse = {
  members: [
    {
      addedBy: "you",
      retirementAge: null,
      alreadyRetired: true,
      includesStatePension: true,
      incomeUnavailable: null,
      yearlyIncomeAfterTaxGbp: { lower: 20_000, middle: 24_000, higher: 28_000 },
      statePensionYearlyGbp: 11_973,
    },
  ],
  beforeBothRetired: null,
  combined: {
    fromLaterRetirement: false,
    yearlyIncomeAfterTaxGbp: { lower: 20_000, middle: 24_000, higher: 28_000 },
  },
  target: null,
};

/** Both share, but neither income could be worked out, so there is no combined figure. */
const UNAVAILABLE: HouseholdRetirementResponse = {
  members: [
    {
      addedBy: "you",
      retirementAge: 66,
      alreadyRetired: false,
      includesStatePension: false,
      incomeUnavailable: "taxNotWorkedOut",
      yearlyIncomeAfterTaxGbp: null,
      statePensionYearlyGbp: 11_973,
    },
    {
      addedBy: "other",
      retirementAge: 68,
      alreadyRetired: false,
      includesStatePension: false,
      incomeUnavailable: "taxNotWorkedOut",
      yearlyIncomeAfterTaxGbp: null,
      statePensionYearlyGbp: null,
    },
  ],
  beforeBothRetired: null,
  combined: null,
  target: { yearlyGbp: 30_000, differenceGbp: null },
};

const base = {
  withName: "Sam",
  onRetry: noop,
  sharesRetirementEstimate: true,
  onShareChange: noop,
  onSaveTarget: noop,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const householdRetirementStates = {
  bothSharing: { ...base, retirement: BOTH_SHARING },
  onlyMe: { ...base, retirement: ONLY_ME },
  unavailable: { ...base, retirement: UNAVAILABLE },
  nobodyShares: {
    ...base,
    sharesRetirementEstimate: false,
    retirement: { members: [], beforeBothRetired: null, combined: null, target: null },
  },
  twoCurrencies: { ...base, retirement: null, currenciesDiffer: true },
  loading: { ...base, retirement: null },
  failed: { ...base, retirement: null, failed: true },
  saving: { ...base, retirement: BOTH_SHARING, targetSaving: true, sharePending: true },
} satisfies Record<string, HouseholdRetirementProps>;
