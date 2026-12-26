import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { BudgetPayments } from "./BudgetPayments";
import { budgetPaymentRows } from "./budgetPayments.fixtures";

const plain = (text: string | null) => (text ?? "").replaceAll(/\s+/g, " ").trim();

describe("BudgetPayments", () => {
  it("lists what comes out in date order, and says how many costs have no date", () => {
    render(<BudgetPayments month="2027-02" rows={budgetPaymentRows()} />);
    expect(
      screen.getByText("Costs with a payment date in February 2027. 1 other has no date yet."),
    ).toBeDefined();
    const list = screen.getByRole("list", { name: "What comes out when" });
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((item) => plain(item.textContent)),
    ).toEqual(["Rent1st£900.00", "Mobile phone14th£12.50", "Gym28th£30.00"]);
  });

  it("shows nothing until a cost has a date", () => {
    const { container } = render(
      <BudgetPayments month="2027-02" rows={budgetPaymentRows().slice(3)} />,
    );
    expect(container.childElementCount).toBe(0);
  });
});
