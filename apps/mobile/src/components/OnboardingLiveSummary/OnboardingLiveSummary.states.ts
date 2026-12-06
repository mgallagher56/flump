import type { OnboardingLiveSummaryProps } from "./OnboardingLiveSummary";

const base = {
  hasIncome: true,
  monthlyTakeHome: 2870,
  takeHomeNote: null,
  takeHomeRefusal: null,
  takeHomeTyped: false,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const onboardingLiveSummaryStates = {
  notSet: { summary: { ...base, hasIncome: false, monthlyTakeHome: 0 }, assumingRegion: false },
  estimate: { summary: base, assumingRegion: false },
  assumingRegion: { summary: base, assumingRegion: true },
  withNote: {
    summary: { ...base, takeHomeNote: "Now includes your 5% pension and student loan" },
    assumingRegion: false,
  },
  typed: {
    summary: { ...base, takeHomeTyped: true, monthlyTakeHome: 2900 },
    assumingRegion: false,
  },
  refused: {
    summary: {
      ...base,
      takeHomeRefusal: "Scottish income tax rates for 2027 to 2028 are not published yet.",
    },
    assumingRegion: false,
  },
} satisfies Record<string, OnboardingLiveSummaryProps>;
