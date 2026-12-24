import { act, fireEvent, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, test, vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import { MortgageBesidePension } from "./MortgageBesidePension";
import type { MortgageBesidePensionProps } from "./MortgageBesidePension";

const employed = {
  annualSalary: 45_000,
  employmentType: "employed",
  taxRegion: "ENGLAND",
  pensionPercent: 5,
  pensionEmployerPercent: 3,
  isSalarySacrifice: true,
} as const;

/** The plan's example A: £200,000 at 4.5% over 25 years, £200 a month for ten years. */
const props = (over: Partial<MortgageBesidePensionProps> = {}): MortgageBesidePensionProps => ({
  loanAmount: 200_000,
  interestRate: 4.5,
  remainingTerm: 25,
  overpayment: 200,
  onOverpaymentChange: vi.fn(),
  inputs: { payIn: null, growthPct: null, withdrawalTaxPct: null, years: null },
  onInputChange: vi.fn(),
  saved: { profile: null, accounts: [], details: [] },
  today: new Date("2026-12-22T12:00:00Z"),
  ...over,
});
/** Past the announcement's wait. */
const settle = () => {
  act(() => {
    vi.advanceTimersByTime(1000);
  });
};
/** Holds the tool's inputs, as the Mortgage page does. */
const Held = (args: MortgageBesidePensionProps) => {
  const [inputs, setInputs] = useState(args.inputs);
  return (
    <MortgageBesidePension
      {...args}
      inputs={inputs}
      onInputChange={(key, value) => setInputs((was) => ({ ...was, [key]: value }))}
    />
  );
};
const draw = (over?: Partial<MortgageBesidePensionProps>) =>
  customRender(<Held {...props(over)} />);
const side = (name: string) => screen.getByRole("region", { name });
/** A side's rows as [label, figure]. */
const rows = (name: string) =>
  within(side(name))
    .getAllByRole("listitem")
    .map((item) => item.textContent);

const headings = () => screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
const words = () =>
  `${side("Overpaying the mortgage").textContent} ${side("Paying into a pension").textContent}`;

/** The tax rate and the years wait behind a quiet toggle. */
const openMore = () =>
  fireEvent.click(screen.getByRole("button", { name: "Show the tax rate and years compared" }));

describe("<MortgageBesidePension />", () => {
  test("shows the plan's example A, each side with the same rows in the same order", () => {
    draw();
    expect(side("Overpaying the mortgage").textContent).toContain(
      "After 10 years, less owed on the mortgage (estimate) £30,240",
    );
    expect(side("Paying into a pension").textContent).toContain(
      "After 10 years, in the pension after tax (estimate) £32,802",
    );
    expect(rows("Overpaying the mortgage").slice(0, 4)).toEqual([
      "Less take-home pay£24,000",
      "Added by tax relief£0",
      "Interest not charged£6,240",
      "Tax when taken out£0",
    ]);
    expect(rows("Paying into a pension").slice(0, 4)).toEqual([
      "Less take-home pay£24,000",
      "Added by tax relief£6,000",
      "Projected growth at 5% a year£8,591",
      "Tax at 20% when taken out−£5,789",
    ]);
  });

  test("never names a winner or a difference, whichever total is larger", () => {
    const { rerender } = draw();
    const order = headings();
    const banned = /better|worse|higher|gives more|difference|winner|£2,562/i;
    expect(words()).not.toMatch(banned);
    // At 10% the mortgage side is the larger: the order stays.
    rerender(<Held {...props({ interestRate: 10 })} />);
    expect(headings()).toEqual(order);
    expect(words()).not.toMatch(banned);
  });

  test("the growth, tax and years chosen change the pension's figures and its labels", () => {
    draw();
    expect(screen.queryByLabelText("Tax when you take it out")).toBeNull();
    openMore();
    fireEvent.change(screen.getByLabelText("Pension growth each year"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("Tax when you take it out"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("Years to compare"), { target: { value: "5" } });
    // £250 a month for 60 months with no growth and no tax.
    expect(side("Paying into a pension").textContent).toContain("(estimate) £15,000");
    expect(rows("Paying into a pension")).toContain("Projected growth at 0% a year£0");
    expect(rows("Paying into a pension")).toContain("Tax at 0% when taken out£0");
  });

  test("offers paying in through work only when the saved pay and contribution allow it", () => {
    const { unmount } = draw();
    expect(screen.queryByLabelText("How you would pay into the pension")).toBeNull();
    unmount();
    draw({ saved: { profile: employed, accounts: [], details: [] } });
    const choice = screen.getByLabelText("How you would pay into the pension");
    expect(choice).toHaveProperty("value", "work");
    // 200 / 0.72 while National Insurance is not due on it, 200 / 0.8 on it from April 2029.
    expect(side("Paying into a pension").textContent).toContain(
      "£277.78 a month goes in for £200 less take-home pay.",
    );
    expect(side("Paying into a pension").textContent).toContain("From April 2029 it is £250.00");
    fireEvent.change(choice, { target: { value: "own" } });
    expect(rows("Paying into a pension")).toContain("Added by tax relief£6,000");
  });

  test("what each side leaves out is in view, not behind a control", () => {
    draw();
    // The one thing that opens holds inputs, and it is closed.
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByText(/usually cannot be taken back out/)).toBeDefined();
    expect(screen.getByText(/until 55, or 57 from 6 April 2028/)).toBeDefined();
    expect(screen.getByText(/go down as well as up/)).toBeDefined();
    expect(
      screen.getByText(/^Not counted: the Child Benefit charge and extra relief/),
    ).toBeDefined();
    expect(screen.getByText(/Real ones change/)).toBeDefined();
  });

  test("the amount is the zone's shared overpayment", () => {
    const { onOverpaymentChange } = props();
    draw({ onOverpaymentChange });
    fireEvent.change(screen.getByLabelText("Less take-home pay each month input"), {
      target: { value: "400" },
    });
    expect(onOverpaymentChange).toHaveBeenCalledWith(400);
  });

  test("says what is missing in place of figures", () => {
    const { rerender } = draw({ overpayment: 0 });
    expect(screen.getByText("Choose an amount each month to see both sides.")).toBeDefined();
    expect(screen.queryByRole("region", { name: "Paying into a pension" })).toBeNull();
    rerender(<Held {...props({ interestRate: 0 })} />);
    expect(screen.getByText(/^Add your balance, interest rate/)).toBeDefined();
  });

  test("reads out the first totals and then why they went, once the amount settles", () => {
    vi.useFakeTimers();
    try {
      const { rerender } = draw({ overpayment: 0 });
      settle();
      expect(screen.getByRole("status").textContent).toBe("");
      rerender(<Held {...props()} />);
      settle();
      expect(screen.getByRole("status").textContent).toBe(
        "Overpaying the mortgage. After 10 years, less owed on the mortgage (estimate): £30,240. Paying into a pension. After 10 years, in the pension after tax (estimate): £32,802.",
      );
      rerender(<Held {...props({ overpayment: 0 })} />);
      settle();
      expect(screen.getByRole("status").textContent).toBe(
        "Choose an amount each month to see both sides.",
      );
    } finally {
      vi.useRealTimers();
    }
  });

  test("an input put back where it starts is no longer a change", () => {
    const onInputChange = vi.fn();
    customRender(<MortgageBesidePension {...props({ onInputChange })} />);
    const growth = screen.getByLabelText("Pension growth each year input");
    fireEvent.change(growth, { target: { value: "8" } });
    expect(onInputChange).toHaveBeenLastCalledWith("growthPct", 8);
    customRender(
      <MortgageBesidePension
        {...props({ onInputChange, inputs: { ...props().inputs, growthPct: 8 } })}
      />,
    );
    fireEvent.change(screen.getAllByLabelText("Pension growth each year input")[1], {
      target: { value: "5" },
    });
    expect(onInputChange).toHaveBeenLastCalledWith("growthPct", null);
  });

  test("the way of paying in it starts with is not a change either", () => {
    const onInputChange = vi.fn();
    customRender(
      <MortgageBesidePension
        {...props({
          onInputChange,
          inputs: { ...props().inputs, payIn: "own" },
          saved: { profile: employed, accounts: [], details: [] },
        })}
      />,
    );
    fireEvent.change(screen.getByLabelText("How you would pay into the pension"), {
      target: { value: "work" },
    });
    expect(onInputChange).toHaveBeenLastCalledWith("payIn", null);
  });

  test("says when the overpaid mortgage ends the comparison, and holds the years to it", () => {
    draw({
      loanAmount: 40_000,
      interestRate: 4,
      remainingTerm: 20,
      overpayment: 1000,
      saved: { profile: employed, accounts: [], details: [] },
    });
    expect(screen.getByText(/^Compared over 2 years 10 months/)).toBeDefined();
    openMore();
    expect(screen.getByLabelText("Years to compare").getAttribute("max")).toBe("3");
  });
});
