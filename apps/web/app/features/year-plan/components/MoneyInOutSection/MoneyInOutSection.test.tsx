import { selectYearPlan } from "@flump/finance-engine";
import type { YearPlanInput } from "@flump/finance-engine";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vite-plus/test";
import { HOUSEHOLD_FACTS, HOUSEHOLD_LINES } from "../../fixtures";
import { MoneyInOutSection } from "./MoneyInOutSection";

const plan = (over: Partial<YearPlanInput> = {}) =>
  selectYearPlan({ ...HOUSEHOLD_FACTS, fromMonth: "2027-01", ...over });
const NO_PAY = HOUSEHOLD_LINES.filter((line) => !line.isIncome);
const totals = () =>
  screen.getAllByRole("rowheader").map((cell) => cell.parentElement?.textContent);

it("says the bar in words, and opens a group to its entries", async () => {
  render(<MoneyInOutSection plan={plan()} />);
  expect(
    screen.getByText(
      "Of £28,800 coming in, £25,860 goes out, £1,800 is saved and £1,140 is left over.",
    ),
  ).toBeDefined();
  expect(screen.queryByRole("row", { name: /^Car insurance/ })).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Bills" }));
  expect(totals()).toContain("Car insurance£600");
});

it("says a year is short without a minus sign", () => {
  const lines = HOUSEHOLD_LINES.map((line) =>
    line.id === "pay" ? { ...line, amount: 2150 } : line,
  );
  render(<MoneyInOutSection plan={plan({ lines })} />);
  // 2,150 x 12 - 25,860 - 1,800 = -1,860
  expect(totals().at(-1)).toBe("Short over the year£1,860");
});

it("never shows £0 for money in that was not entered", () => {
  render(<MoneyInOutSection plan={plan({ lines: NO_PAY })} />);
  expect(totals()[0]).toBe("Money inNot set");
  expect(totals().at(-1)).toBe("Left overNot set");
});
