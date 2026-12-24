import { selectSelfAssessmentPage } from "@flump/finance-engine/self-assessment";
import type { YearByYearProps } from "./YearByYear";

const noop = () => {};

const work = {
  id: "work",
  type: "income",
  source: "self-employed",
  category: "self_employed_income",
  name: "Design work",
  amount: 2000,
  frequency: "monthly",
  date: "2025-04-06",
  endDate: null,
  notes: null,
} as const;

const propsFor = (
  facts: { annualSalary: number | null; employmentType: string; taxRegion: string },
  over: Partial<YearByYearProps> = {},
): YearByYearProps => {
  const page = selectSelfAssessmentPage({
    records: [work],
    accounts: [],
    facts: { ...facts, isSalarySacrifice: null },
    chosenYear: null,
    currentTaxYear: "2026/27",
  });
  return {
    years: page.comparisonYears,
    selectedYear: page.taxYear,
    results: page.estimates.results,
    refusedYears: page.estimates.refused,
    salaryKnown: facts.annualSalary !== null,
    onAddSalary: noop,
    ...over,
  };
};

const employed = { annualSalary: 30_000, employmentType: "employed", taxRegion: "ENGLAND" };

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const yearByYearStates = {
  twoYears: propsFor(employed),
  noSalary: propsFor({ ...employed, annualSalary: null, employmentType: "self-employed" }),
  yearNotAvailable: propsFor(employed, {
    refusedYears: { "2025/26": "Scottish Income Tax rates for 2025/26 are not published yet." },
  }),
} satisfies Record<string, YearByYearProps>;
