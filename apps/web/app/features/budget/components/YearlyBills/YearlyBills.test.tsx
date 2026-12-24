import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { YearlyBills } from "./YearlyBills";
import { yearlyBillRows } from "./yearlyBills.fixtures";

const rows = yearlyBillRows();
const plain = (text: string | null | undefined) => (text ?? "").replaceAll(/\s+/g, " ").trim();

describe("YearlyBills", () => {
  it("lists the next bills by month, what to set aside and what needs to be put by already", () => {
    render(<YearlyBills month="2027-01" rows={rows} />);
    const card = screen.getByRole("region", { name: "Yearly and one-off bills" });
    // 600 + 180 + 480 = 1,260, and 1,260 / 12 = 105. By March 3 x 105 = 315, and 600 - 315 = 285.
    expect(plain(card.textContent)).toContain("To set aside this month£105");
    expect(plain(card.textContent)).toContain(
      "£285 needs to be put by already for every bill here to be covered when it is due.",
    );
    expect(
      within(screen.getByRole("list", { name: "Yearly and one-off bills" }))
        .getAllByRole("listitem")
        .map((item) => plain(item.textContent)),
    ).toEqual([
      "Car insuranceMarch 2027£600",
      "TV licenceSeptember 2027£180",
      "Home insuranceDecember 2027£480",
    ]);
  });

  it("says so when setting the amount aside from now covers every bill", () => {
    render(<YearlyBills month="2027-01" rows={rows.slice(2, 3)} />);
    expect(
      screen.getByText("What this budget sets aside covers every bill here when it is due."),
    ).toBeDefined();
  });

  it("prompts for the month of a yearly bill that has none", () => {
    const onAddMonths = vi.fn();
    render(<YearlyBills month="2027-01" rows={rows} onAddMonths={onAddMonths} />);
    const list = screen.getByRole("list", { name: "No month yet" });
    expect(plain(list.textContent)).toContain("Breakdown cover£96 a year");
    fireEvent.click(within(list).getByRole("button", { name: "Add months, Breakdown cover" }));
    expect(onAddMonths).toHaveBeenCalledWith("breakdown");
  });

  it("shows nothing without a bill, and no prompt while months cannot be set", () => {
    const { container } = render(<YearlyBills month="2027-01" rows={rows.slice(3)} />);
    expect(container.childElementCount).toBe(0);
  });
});
