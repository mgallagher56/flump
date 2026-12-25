import { selectYearPlan } from "@flump/finance-engine";
import type { YearPlanInput } from "@flump/finance-engine";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vite-plus/test";
import { HOUSEHOLD_FACTS, HOUSEHOLD_LINES } from "../../fixtures";
import { YearPlanMonths } from "./YearPlanMonths";

const plan = (over: Partial<YearPlanInput> = {}) =>
  selectYearPlan({ ...HOUSEHOLD_FACTS, fromMonth: "2027-01", ...over });
const NO_PAY = HOUSEHOLD_LINES.filter((line) => !line.isIncome);
const month = (name: RegExp) => screen.getByRole("button", { name });

it("names this month and the ones gone by, where a screen reader finds them", () => {
  render(<YearPlanMonths plan={plan({ thisMonth: "2027-06" })} />);
  expect(month(/March 2027, From your budget as it is now/)).toBeDefined();
  expect(month(/June 2027, This month/)).toBeDefined();
  expect(
    screen.getByText(
      "The underlined month is this month. Grey months have gone by and show your budget as it is now.",
    ),
  ).toBeDefined();
});

it("says both that it is this month and what lands in it", () => {
  render(<YearPlanMonths plan={plan({ fromMonth: "2027-03", thisMonth: "2027-03" })} />);
  expect(screen.getByText("This month. Car insurance £600")).toBeDefined();
});

it("shows whole pounds in the columns, and says where the pence are", async () => {
  const lines = HOUSEHOLD_LINES.map((line) =>
    line.id === "food" ? { ...line, amount: 310.4 } : line,
  );
  render(<YearPlanMonths plan={plan({ lines })} />);
  // 950 + 790 + 310.40 = 2,050.40
  const january = within(screen.getAllByRole("listitem")[0]);
  expect(january.getByText("£2,050")).toBeDefined();
  expect(screen.getByText(/Shown to the nearest pound/)).toBeDefined();
  await userEvent.click(month(/January 2027/));
  expect(await january.findByText("£2,050.40")).toBeDefined();
});

it("never shows £0 for money in that was not entered", () => {
  render(<YearPlanMonths plan={plan({ lines: NO_PAY })} />);
  expect(screen.queryByText("£0")).toBeNull();
});
