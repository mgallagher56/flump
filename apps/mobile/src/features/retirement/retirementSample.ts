/**
 * A sample household for the Retirement components' named states (the dev gallery and the
 * component tests, in place of Storybook): the home owner of personas.ts, born 1982, with a £96,000
 * workplace pension and a £10,000 Cash ISA, £58,000 at 8% and 5%, and the fixture server's owner
 * plan (retiring at 65, planning to 90). Every figure comes from the engine, as on the screen.
 */
import {
  retirementArgsFromRows,
  selectRetirementPage,
  selectRetirementScenario,
} from "@flump/finance-engine/retirement";
import type { RetirementPeriod, RetirementScenarioValues } from "@flump/finance-engine/retirement";
import { retirementPounds } from "./useRetirementData";

/** The check-in tests' clock: 20 November 2026, tax year 2026/27. */
const SAMPLE_NOW = new Date("2026-11-20T12:00:00Z");

const planArgs = retirementArgsFromRows(
  {
    userProfile: {
      birthYear: 1982,
      housingStatus: "mortgage",
      monthlyHousingCost: 1250,
      employmentType: "employed",
      annualSalary: 58_000,
      pensionPercent: 8,
      pensionEmployerPercent: 5,
      isSalarySacrifice: false,
      taxRegion: "ENGLAND",
    },
    accounts: [
      { id: "pension", name: "Workplace pension", type: "Pension", balance: 96_000 },
      { id: "isa", name: "Cash ISA", type: "Saving", balance: 10_000 },
    ],
    budgetEntries: [],
    retirementPlan: {
      retirementAge: 65,
      planToAge: 90,
      statePensionAge: 67,
      statePensionQualifyingYears: 35,
      target: { kind: "typed", yearlyAmount: 30_000 },
      growthRates: { lower: 0.02, middle: 0.04, higher: 0.06 },
      inflationRate: 0.025,
    },
  },
  SAMPLE_NOW,
);

export const samplePage = selectRetirementPage({
  planArgs,
  accountDetails: [],
  formatPounds: retirementPounds,
});

/** The what-if for the sample with these values laid over the saved plan, by the year or month. */
export function sampleScenario(
  values: Partial<RetirementScenarioValues> = {},
  period: RetirementPeriod = "year",
  offersLowerPay = false,
) {
  const all = { ...samplePage.scenarioSeed, ...values };
  return {
    values: all,
    scenario: selectRetirementScenario({
      page: { ...samplePage, period },
      planArgs,
      values: all,
      isModified: Object.keys(values).length > 0,
      contributionEdited: "employeePercent" in values,
      offersLowerPay,
      now: SAMPLE_NOW,
      formatPounds: retirementPounds,
    }),
  };
}
