import { householdPlan, RENT_NOT_SET, SHORT_LINES } from "../../features/budget/yearPlanTestData";
import type { YearPlanMonthsProps } from "./YearPlanMonths";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const yearPlanMonthsStates = {
  shortMonthOpen: { plan: householdPlan(), initiallyOpen: "2027-03" },
  everyMonthShort: { plan: householdPlan({ lines: SHORT_LINES }) },
  partOfTheYearGone: { plan: householdPlan({ thisMonth: "2027-06" }) },
  entryNotSet: { plan: householdPlan({ lines: RENT_NOT_SET }) },
} satisfies Record<string, YearPlanMonthsProps>;
