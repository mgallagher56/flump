import { selectYearPlan } from "@flump/finance-engine";
import type { YearPlanInput } from "@flump/finance-engine";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vite-plus/test";
import { HOUSEHOLD_FACTS, HOUSEHOLD_LINES } from "../../fixtures";
import { YearPlanMonthDetail } from "./YearPlanMonthDetail";

const show = (over: Partial<YearPlanInput>) => {
  const plan = selectYearPlan({ ...HOUSEHOLD_FACTS, fromMonth: "2027-01", ...over });
  const month = plan.months[2];
  if (!month) {
    throw new Error("no March");
  }
  return render(<YearPlanMonthDetail digits={0} month={month} notSet={plan.notSet} />);
};

it("lists the month's entries, and where a short month could draw from", () => {
  show({});
  expect(screen.getByRole("region", { name: "March 2027" })).toBeDefined();
  expect(screen.getByText("Short by £400")).toBeDefined();
  expect(screen.getByText("£400 left over from earlier months, if you keep it.")).toBeDefined();
  expect(screen.getByRole("heading", { name: "Going out £2,650" })).toBeDefined();
});

it("leaves out a kind with no entries, and says so when there are none at all", () => {
  show({ lines: HOUSEHOLD_LINES.filter((line) => line.category !== "savings") });
  expect(screen.queryByRole("heading", { name: /^Saved/ })).toBeNull();
  show({ lines: HOUSEHOLD_LINES.map((line) => ({ ...line, startMonth: "2027-05" })) });
  expect(screen.getByText("Nothing in your budget counts in this month.")).toBeDefined();
});
