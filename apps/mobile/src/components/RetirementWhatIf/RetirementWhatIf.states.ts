import { samplePage, sampleScenario } from "../../features/retirement/retirementSample";
import type { RetirementWhatIfProps } from "./RetirementWhatIf";

const noop = () => {};

/** The props each state shares: the sample household's page and the saved values typed. */
function state(
  values: Parameters<typeof sampleScenario>[0] = {},
  extra: Partial<RetirementWhatIfProps> = {},
  period: Parameters<typeof sampleScenario>[1] = "year",
  offersLowerPay = false,
): RetirementWhatIfProps {
  const { values: all, scenario } = sampleScenario(values, period, offersLowerPay);
  return {
    scenario,
    values: all,
    caseLabels: samplePage.caseLabels,
    hasWorkplace: samplePage.workplace !== null,
    typed: {
      retirementAge: all.retirementAge,
      planToAge: scenario.planToAge,
      employeePercent: all.employeePercent,
      extraMonthly: all.extraMonthly,
      lowerPayFromAge: all.lowerPayFromAge,
      lowerPayYearly: all.lowerPayYearly,
    },
    errors: { ...scenario.lowerPay.errors },
    onType: noop,
    onChange: noop,
    countedLine: "October 2026: £106,000",
    workplaceSalaryNotSet: false,
    onOpenPension: noop,
    ...extra,
  };
}

/**
 * Named prop sets for the dev gallery and the tests (in place of Storybook stories): the sample
 * household (`retirementSample.ts`), every figure from the engine.
 */
export const retirementWhatIfStates = {
  /** The saved plan, as the zone opens. */
  saved: state(),
  /** Retiring at 60, a lump sum at retirement, the lower case. */
  changed: state({ retirementAge: 60, withdrawalMethod: "lumpSum", growthCase: "lower" }),
  /** Retiring at 50, before pensions can usually be taken: a second row from age 57. */
  beforePensionAge: state({ retirementAge: 50 }),
  /** By the month (`retirementMonthly`): the result, its note and rows. */
  byMonth: state({}, {}, "month"),
  /** Lower pay from 60 (`retirementLowerPay`): the two figures and what they change. */
  lowerPay: state({ lowerPayFromAge: 60, lowerPayYearly: 30_000 }, {}, "year", true),
  /** No saved salary: extra pounds a month in place of the percentage. */
  noSalary: state({}, { hasWorkplace: false }),
  /** A typed age out of bounds: its line, and no figure. */
  outOfBounds: state(
    {},
    {
      typed: {
        retirementAge: 12,
        planToAge: 90,
        employeePercent: 8,
        extraMonthly: 0,
        lowerPayFromAge: null,
        lowerPayYearly: null,
      },
      errors: { retirementAge: "Enter an age from 44 to 80." },
    },
  ),
} satisfies Record<string, RetirementWhatIfProps>;

/**
 * The same on a wide page (the gallery shows them as on one): the inputs beside the outcome, and
 * web's empty prompt in the result's place while an input is out of bounds.
 */
export const retirementWhatIfWideStates = {
  wideSaved: retirementWhatIfStates.saved,
  wideOutOfBounds: { ...retirementWhatIfStates.outOfBounds, countedLine: null },
} satisfies Record<string, RetirementWhatIfProps>;
