import { selectTaxAllowances } from "@flump/finance-engine";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { TaxAllowances } from "./TaxAllowances";

const allowances = (interest: number) =>
  selectTaxAllowances({
    accounts: [{ name: "Cash ISA", type: "Saving", monthlyContribution: 700 }],
    closedAccounts: [],
    facts: { employmentType: "employed", annualSalary: 30_000 },
    records: [
      {
        id: "i",
        name: "Interest",
        type: "income",
        source: "savings",
        category: "savings_interest",
        amount: interest,
        frequency: "one-off",
        date: "2026-06-01",
        endDate: null,
        notes: null,
      },
    ],
    today: new Date("2026-12-22T12:00:00Z"),
  });

describe("<TaxAllowances />", () => {
  beforeEach(() => localStorage.clear());

  it("starts open with one row an allowance, each with its figure and reason", () => {
    render(<TaxAllowances allowances={allowances(600)} />);
    const toggle = screen.getByRole("button", { name: "Your tax allowances" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(
      within(screen.getByRole("list", { name: "Allowances used this tax year" }))
        .getAllByRole("listitem")
        .map((row) => row.textContent),
    ).toEqual([
      // 700 x 9 months from April to December.
      expect.stringMatching(/^ISA allowance.*£6,300 of £20,000/),
      expect.stringMatching(/^Personal Savings Allowance.*£600 of £1,000/),
      expect.stringMatching(/^Dividend allowance.*Not worked out/),
    ]);
  });

  it("keeps what is counted and the unverified notice in view", () => {
    render(<TaxAllowances allowances={allowances(600)} />);
    expect(within(screen.getByTestId("tax-allowances-notes")).getAllByText(/\./)).toHaveLength(5);
    expect(screen.getByText(/have not yet been checked and signed off/)).toBeTruthy();
  });

  it("shows the sums behind the figures on request", () => {
    render(<TaxAllowances allowances={allowances(1400)} />);
    fireEvent.click(screen.getByRole("button", { name: "How this is worked out" }));
    // 1,400 - 1,000 = 400.
    expect(screen.getByText(/^Interest recorded: £1,400\..*Above: £400\.$/)).toBeTruthy();
  });

  it("draws no bar or meter: nothing pictures what is left", () => {
    render(<TaxAllowances allowances={allowances(600)} />);
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.queryByRole("meter")).toBeNull();
  });
});
