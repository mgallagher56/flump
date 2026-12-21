import { calculateUKTax } from "@flump/finance-engine";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { taxRecordsFixture, taxResultFixture } from "../../__fixtures__/taxRecords";
import { TaxReservePanel } from "./TaxReservePanel";

const setup = (
  totalIncome = 60_000,
  payeSalary: number | null = 52_000,
  records = taxResultFixture,
) => {
  const props = {
    onPayeSalaryChange: vi.fn(),
    onSave: vi.fn(),
  };
  const view = render(
    <MemoryRouter>
      <TaxReservePanel
        taxYear="2026/27"
        result={records}
        totalIncome={totalIncome}
        payeSalary={payeSalary}
        saving={false}
        {...props}
      />
    </MemoryRouter>,
  );
  return { ...props, ...view };
};

/** A self-employed record for the 2026/27 tax year. */
const selfEmployedRec = (category: string, amount: number) => ({
  id: category,
  type: category === "self_employed_income" ? ("income" as const) : ("expense" as const),
  source: "self-employed" as const,
  category,
  name: category,
  amount,
  frequency: "annual" as const,
  date: "2026-04-06",
  endDate: "2027-04-05",
  notes: null,
});

/** A rental record for the 2026/27 tax year. */
const rentalRec = (category: string, amount: number) => ({
  ...selfEmployedRec(category, amount),
  source: "rental" as const,
  type: category === "rental_income" ? ("income" as const) : ("expense" as const),
});

/** A shown amount ("£26,726", "-£17,032minus £17,032") in pounds. */
const pounds = (text: string | null | undefined) =>
  Number(/^-?£[\d,]+/.exec(text ?? "")?.[0].replaceAll(/[£,]/g, "") ?? Number.NaN);

describe("TaxReservePanel", () => {
  it("lists the workings ending in the estimated bill, in whole pounds", () => {
    const { container } = setup();
    expect(screen.getByRole("heading", { name: "Workings for 2026/27" })).toBeDefined();
    const terms = Array.from(document.querySelectorAll("dt")).map((d) => d.textContent);
    expect(terms.at(-1)).toBe("Estimated tax bill");
    expect(terms).toContain("Personal Allowance");
    expect(container.querySelector("dl")?.textContent).not.toMatch(/£[\d,]+\.\d{2}/);
  });

  it("uses no number inputs and saves only on Save details", () => {
    const { onPayeSalaryChange, onSave, container } = setup();
    expect(container.querySelector('input[type="number"]')).toBeNull();
    fireEvent.change(screen.getByLabelText("PAYE salary before tax"), {
      target: { value: "60000" },
    });
    expect(onPayeSalaryChange).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).toHaveBeenCalled();
  });

  it("shows a failed save beside Save details, and nothing when the save did not fail", () => {
    const { rerender } = setup();
    expect(screen.queryByRole("alert")).toBeNull();
    rerender(
      <MemoryRouter>
        <TaxReservePanel
          taxYear="2026/27"
          result={taxResultFixture}
          totalIncome={60_000}
          payeSalary={52_000}
          saving={false}
          saveError="We could not save your salary."
          onPayeSalaryChange={vi.fn()}
          onSave={vi.fn()}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole("alert").textContent).toBe("We could not save your salary.");
  });

  it("has no share field: the share comes from Accounts (owner decision 6)", () => {
    setup();
    expect(screen.queryByLabelText(/Your share of the rental property/)).toBeNull();
  });

  it("has no rental share line: the share is on Accounts (Marc, 20 Dec 2026, A7)", () => {
    const { container } = setup();
    expect(container.textContent).not.toMatch(/Your share: .*from Accounts/);
  });

  it("names the salary field by its heading, with no other intro or hint", () => {
    const { container } = setup();
    expect(screen.getByRole("heading", { name: "PAYE salary before tax" })).not.toBeNull();
    expect(screen.getByRole("textbox", { name: "PAYE salary before tax" })).not.toBeNull();
    expect(container.textContent).not.toContain("Your figures");
    expect(container.textContent).not.toContain("Nothing is saved until");
    expect(container.textContent).not.toContain("The salary your employer pays through PAYE");
  });

  it("closes the income lines with a stronger rule after Total income, and only there", () => {
    const { container } = setup();
    const closing = container.querySelectorAll("[data-closes-income]");
    expect(closing).toHaveLength(1);
    expect(closing[0]?.querySelector("dt")?.textContent).toBe("Total income");
  });

  it("shows the PAYE tax and takes it off, so the lines add up to the bill (Marc, 21 Dec 2026, A6)", () => {
    // By hand, 2026/27 England: salary £74,000; profit £14,000 - £1,800 = £12,200; rent
    // £14,000 - £1,964 = £12,036. PAYE tax on the salary alone: £37,700 at 20% (£7,540) plus
    // £23,730 at 40% (£9,492) = £17,032. The profit at 40% = £4,880; Class 4 £0 (profit under
    // £12,570); the rent at 40% = £4,814.40, £4,814. The year's tax £26,726.40, the bill
    // £9,694.40: £9,694, and £9,694 + £17,032 = £26,726 for the year.
    const result = calculateUKTax(
      "2026/27",
      [
        selfEmployedRec("self_employed_income", 14_000),
        selfEmployedRec("office_costs", 1800),
        rentalRec("rental_income", 14_000),
        rentalRec("repairs_maintenance", 1964),
      ],
      74_000,
      100,
    );
    setup(98_236, 74_000, result);
    const lines = Array.from(document.querySelectorAll("dt")).map((dt) => [
      dt.textContent,
      dt.nextElementSibling?.textContent,
    ]);
    const from = lines.findIndex(([label]) => label === "Taxable income") + 1;
    expect(lines.slice(from)).toEqual([
      ["Income Tax on salary", "£17,032"],
      ["Income Tax on self-employed profit", "£4,880"],
      ["National Insurance on self-employed profit (Class 4)", "£0"],
      ["Tax on rental profit", "£4,814"],
      ["Tax credit for mortgage interest (Section 24)", "£0"],
      ["Income Tax and Class 4 National Insurance for the year", "£26,726"],
      // Shown "-£17,032", and read out "minus £17,032".
      ["Tax taken through PAYE (estimate)", "-£17,032minus £17,032"],
      ["Estimated tax bill", "£9,694"],
    ]);
    // As read on screen: the tax lines add up to the year's tax, less PAYE is the bill.
    const year = lines.findIndex(
      ([label]) => label === "Income Tax and Class 4 National Insurance for the year",
    );
    const taxLines = lines.slice(from, year).reduce((sum, [, value]) => sum + pounds(value), 0);
    expect(taxLines).toBe(pounds(lines[year]?.[1]));
    expect(pounds(lines[year]?.[1]) + pounds(lines[year + 1]?.[1])).toBe(pounds(lines.at(-1)?.[1]));
  });

  it("shows the taper line only near the £100,000 band, never as a banner", () => {
    setup(110_000);
    expect(screen.getByText(/in the £100,000 to £125,140 band/)).toBeDefined();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the allowance savings take away on its own line, not as self-employed tax", () => {
    // Salary 120,000, savings 2,000. The savings take away 1,000 of Personal Allowance, taxed at
    // 40% on the salary: 400 (worked in tax-calculator.taper-attribution.test.ts).
    const result = calculateUKTax(
      "2026/27",
      [
        {
          id: "s",
          type: "income",
          source: "savings",
          category: "savings_interest",
          name: "Interest",
          amount: 2000,
          frequency: "annual",
          date: "2026-06-06",
          endDate: null,
          notes: null,
        },
      ],
      120_000,
      100,
    );
    setup(122_000, 120_000, result);
    const value = (label: string) =>
      Array.from(document.querySelectorAll("dt")).find((d) => d.textContent === label)
        ?.nextElementSibling?.textContent;
    expect(value("Income Tax on self-employed profit")).toBe("£0");
    expect(value("Income Tax from Personal Allowance lost to savings and dividends")).toBe("£400");
  });

  it("leaves the allowance line out when savings take no allowance away", () => {
    setup();
    expect(screen.queryByText(/Personal Allowance lost to savings/)).toBeNull();
  });

  it("says when the interest credit means PAYE tax is repaid, and keeps the bill at £0", () => {
    // Scottish, 2026/27: salary 13,000; rent 3,000 with no costs; mortgage interest 3,000.
    // PAYE: taxable 430 at the 19% starter rate = 81.70. With the rent, taxable 3,430, all at
    // 19% = 651.70. Credit 20% x 3,000 = 600 comes off the whole bill: 51.70. PAYE took 81.70,
    // so 81.70 - 51.70 = 30 is repaid and nothing is left to pay.
    const rec = (category: string, amount: number) => ({
      id: category,
      type: category === "rental_income" ? ("income" as const) : ("expense" as const),
      source: "rental" as const,
      category,
      name: category,
      amount,
      frequency: "annual" as const,
      date: "2026-06-06",
      endDate: null,
      notes: null,
    });
    const result = calculateUKTax(
      "2026/27",
      [rec("rental_income", 3000), rec("mortgage_interest", 3000)],
      13_000,
      100,
      { region: "SCOTLAND" },
    );
    const { container } = setup(16_000, 13_000, result);
    expect(
      screen.getByText(
        "The mortgage interest credit is more than the tax on your rent, so this estimate expects £30 of PAYE tax to be repaid.",
      ),
    ).toBeDefined();
    const bill = screen.getByText("Estimated tax bill").closest("div");
    expect(bill?.textContent).toContain("£0");
    expect(container.querySelector('[role="alert"], [role="status"]')).toBeNull();
  });

  it("says when the Class 4 annual maximum lowers Class 4, and the Class 1 it assumes", () => {
    // 2026/27: salary 60,000; self-employed income 42,000, costs 2,000, profit 40,000. Class 1 at
    // 8%: (50,270 - 12,570) x 8% = 3,016, more than Step 2 (37,700 x 6% = 2,262), so Step 4 is nil.
    // Maximum: (40,000 - 12,570) x 2% = 548.60, shown as £549. Before: 27,430 x 6% = 1,645.80, £1,646.
    const result = calculateUKTax(
      "2026/27",
      [selfEmployedRec("self_employed_income", 42_000), selfEmployedRec("office_costs", 2000)],
      60_000,
      100,
    );
    setup(100_000, 60_000, result);
    expect(
      screen.getByText(
        "Class 4 is £549, not £1,646, because National Insurance has a yearly maximum when you also pay Class 1 on a salary. This assumes £3,016 of Class 1 at the main rate on your salary, from one job.",
      ),
    ).toBeDefined();
    const class4 = screen.getByText("National Insurance on self-employed profit (Class 4)");
    expect(class4.closest("div")?.textContent).toContain("£549");
  });

  it("says nothing about the Class 4 maximum when it does not lower Class 4", () => {
    // The fixture's profit is about 20,000. With a 20,000 salary, Class 1 at 8% is 594.40 and
    // Step 4 is 2,262 - 594.40 = 1,667.60, more than 594.40 plus the Class 4 at 6% (about 450):
    // Case 1, a maximum of 1,667.60 that the Class 4 is under.
    const result = calculateUKTax("2026/27", taxRecordsFixture, 20_000, 50);
    expect(result.class4AnnualMaximumApplied).toBe(false);
    setup(45_000, 20_000, result);
    expect(screen.queryByText(/yearly maximum/)).toBeNull();
  });

  it("says nothing about a repayment when there is none", () => {
    setup();
    expect(screen.queryByText(/expects .* of PAYE tax to be repaid/)).toBeNull();
  });

  it("says how much mortgage interest carries forward (ITTOIA 2005 s.274AA(4))", () => {
    // No salary; rent 18,000, costs 2,000, interest 5,000. Only 3,430 (income above the 12,570
    // allowance) can be used, so 5,000 - 3,430 = 1,570 carries forward.
    const year = "2026/27";
    const rec = (category: string, amount: number) => ({
      id: category,
      type: category === "rental_income" ? ("income" as const) : ("expense" as const),
      source: "rental" as const,
      category,
      name: category,
      amount,
      frequency: "annual" as const,
      date: "2026-06-06",
      endDate: null,
      notes: null,
    });
    const result = calculateUKTax(
      year,
      [
        rec("rental_income", 18_000),
        rec("repairs_maintenance", 2000),
        rec("mortgage_interest", 5000),
      ],
      0,
      100,
    );
    setup(16_000, 0, result);
    expect(
      screen.getByText(
        "£1,570 of mortgage interest could not be used this year. It carries forward to next year.",
      ),
    ).toBeDefined();
  });

  it("says the property allowance leaves finance costs brought forward unused", () => {
    // Salary 30,000; rent 900; costs 100; 500 brought forward. The allowance route (tax 0)
    // beats the costs route (160 - 100 = 60), so the 500 is not used and carries forward.
    const rec = (category: string, amount: number) => ({
      id: category,
      type: category === "rental_income" ? ("income" as const) : ("expense" as const),
      source: "rental" as const,
      category,
      name: category,
      amount,
      frequency: "annual" as const,
      date: "2026-06-06",
      endDate: null,
      notes: null,
    });
    const result = calculateUKTax(
      "2026/27",
      [
        rec("rental_income", 900),
        rec("repairs_maintenance", 100),
        rec("finance_costs_brought_forward", 500),
      ],
      30_000,
      100,
    );
    setup(30_900, 30_000, result);
    expect(
      screen.getByText(
        "This estimate uses the £1,000 property allowance, so finance costs brought forward are not used this year.",
      ),
    ).toBeDefined();
    expect(
      screen.getByText(
        "£500 of mortgage interest could not be used this year. It carries forward to next year.",
      ),
    ).toBeDefined();
  });

  it("says nothing about carrying interest forward when it is all used", () => {
    setup();
    expect(screen.queryByText(/carries forward/)).toBeNull();
  });

  it("says nothing about the taper well below it", () => {
    setup(40_000);
    expect(screen.queryByText(/Personal Allowance reduces/)).toBeNull();
  });

  it("shows the add salary prompt, not £0, when the salary is not known", () => {
    // No records and no salary: the calculation counts the salary as 0, but the page shows the
    // prompt and an empty salary field.
    setup(0, null, calculateUKTax("2026/27", [], 0, 100));
    expect(screen.getByText("Add salary")).toBeDefined();
    expect((screen.getByLabelText("PAYE salary before tax") as HTMLInputElement).value).toBe("");
  });

  it("shows a saved salary of 0 as £0, not the prompt", () => {
    setup(0, 0, calculateUKTax("2026/27", [], 0, 100));
    expect(screen.queryByText("Add salary")).toBeNull();
    expect((screen.getByLabelText("PAYE salary before tax") as HTMLInputElement).value).toBe("0");
  });

  it("passes an emptied salary on as not known (null)", () => {
    const { onPayeSalaryChange } = setup();
    fireEvent.change(screen.getByLabelText("PAYE salary before tax"), {
      target: { value: "" },
    });
    expect(onPayeSalaryChange).toHaveBeenLastCalledWith(null);
  });
});
