import { householdPlan, RENT_NOT_SET, SHORT_LINES } from "../../features/budget/yearPlanTestData";
import type { MoneyInOutProps } from "./MoneyInOut";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const moneyInOutStates = {
  household: { plan: householdPlan() },
  moreOutThanIn: { plan: householdPlan({ lines: SHORT_LINES }) },
  entryNotSet: { plan: householdPlan({ lines: RENT_NOT_SET }) },
} satisfies Record<string, MoneyInOutProps>;
