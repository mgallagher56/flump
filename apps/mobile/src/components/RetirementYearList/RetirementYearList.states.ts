import type { RetirementYearRow } from "@flump/finance-engine/retirement";
import { sampleScenario } from "../../features/retirement/retirementSample";
import type { RetirementYearListProps } from "./RetirementYearList";

const drawer = sampleScenario().scenario.drawer;
const EMPTY: RetirementYearListProps["drawer"] = {
  caseIncomeHeading: "",
  caseRows: [],
  taxed: true,
  yearRows: [],
};
const sample = drawer ?? EMPTY;
/** The first three ages: enough to show the blocks without forty of them in the gallery. */
const firstYears = (rows: ReadonlyArray<RetirementYearRow>) => rows.slice(0, 3);

/**
 * Named prop sets for the dev gallery and the tests (in place of Storybook stories): the sample
 * household's cases and years from the engine (`retirementSample.ts`), taxed and, as when income
 * tax is refused, before tax only.
 */
export const retirementYearListStates = {
  taxed: { drawer: { ...sample, yearRows: firstYears(sample.yearRows) } },
  beforeTaxOnly: {
    drawer: {
      ...sample,
      caseIncomeHeading: "Yearly income before tax",
      taxed: false,
      yearRows: firstYears(sample.yearRows),
    },
  },
} satisfies Record<string, RetirementYearListProps>;
