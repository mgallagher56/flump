import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  ChildBenefitCalculator,
  ChildcareCostCalculator,
  DebtSnowballCalculator,
  MortgageVsIsaCalculator,
  OverdraftCostCalculator,
  Section24Calculator,
  SplitBillCalculator,
  StudentLoanCalculator,
  StudentLoanPensionCalculator,
  TaxTrapCalculator,
  ZeroPercentCliffCalculator,
} from "./index";

const CASES: Array<{
  name: string;
  element: ReactElement;
  control: () => HTMLElement;
  value: string;
  expected: RegExp;
}> = [
  {
    name: "DebtSnowballCalculator",
    element: <DebtSnowballCalculator />,
    control: () => screen.getByRole("slider", { name: /Extra payment a month/i }),
    value: "150",
    expected:
      /^Illustration: highest rate first, estimated debt-free date \w+ \d{4}, total interest £1,225\. Smallest balance first, estimated debt-free date \w+ \d{4}, total interest £1,499$/,
  },
  {
    name: "MortgageVsIsaCalculator",
    element: <MortgageVsIsaCalculator />,
    control: () => screen.getByLabelText("Mortgage balance"),
    value: "300000",
    expected:
      /^Illustration: overpaying would save an estimated £38,670 in interest\. The ISA would grow by an estimated £99,388\.$/,
  },
  {
    name: "OverdraftCostCalculator",
    element: <OverdraftCostCalculator />,
    control: () => screen.getByLabelText("Average amount overdrawn"),
    value: "2000",
    expected: /^Illustration: estimated overdraft interest £798 a year$/,
  },
  {
    name: "SplitBillCalculator",
    element: <SplitBillCalculator />,
    control: () => screen.getByRole("slider", { name: "Tip" }),
    value: "10",
    expected: /^Each person pays £22\.00\. £88\.00 between 4 people, with a tip of £8\.00\.$/,
  },
  {
    name: "Section24Calculator",
    element: <Section24Calculator />,
    control: () => screen.getByLabelText("Rental income a year before costs"),
    value: "25000",
    expected:
      /^Illustration: estimated tax on rental income £7,600 a year\. Estimated cash left £7,400 a year\.$/,
  },
  {
    name: "StudentLoanPensionCalculator",
    element: <StudentLoanPensionCalculator now={new Date("2026-12-22T12:00:00Z")} />,
    control: () => screen.getByRole("slider", { name: "Less take-home pay a month" }),
    value: "200",
    // 2,400 / 0.63 = 3,809.52
    expected:
      /^For £2,400 less take-home pay a year: £2,400 extra paid to the loan, or £3,810 paid into a pension\.$/,
  },
  {
    name: "StudentLoanCalculator",
    element: <StudentLoanCalculator />,
    control: () => screen.getByLabelText("Yearly salary before tax"),
    value: "50000",
    expected: /^Illustration: estimated repayment £155 a month, £1,855 a year$/,
  },
  {
    name: "ChildBenefitCalculator",
    // A date the rates held cover, so the figure does not move with the calendar.
    element: <ChildBenefitCalculator now={new Date("2026-12-22T12:00:00Z")} />,
    control: () => screen.getByRole("slider", { name: "Higher income a year before tax" }),
    value: "80000",
    expected: /^Child Benefit for 2 children: £2,382 a year\. Charge: £2,382 a year\.$/,
  },
  {
    name: "ChildcareCostCalculator",
    // A date the rules held cover, so the figure does not move with the calendar.
    element: <ChildcareCostCalculator now={new Date("2026-12-22T12:00:00Z")} />,
    control: () => screen.getByRole("slider", { name: "Funded hours a year (0 if none)" }),
    value: "0",
    // 2,000 hours x £7 = £14,000, less Tax-Free Childcare at its £2,000 limit, / 12.
    expected: /^Illustration: estimated childcare cost £1,000 a month$/,
  },
  {
    name: "TaxTrapCalculator",
    element: <TaxTrapCalculator />,
    control: () => screen.getByRole("slider", { name: /Pay before tax a year/i }),
    value: "105000",
    expected:
      /An extra £10,000 a year into your pension would lower take-home by an estimated £[\d,]+/,
  },
  {
    name: "ZeroPercentCliffCalculator",
    element: <ZeroPercentCliffCalculator />,
    control: () => screen.getByLabelText("Balance on the 0% card"),
    value: "4800",
    expected: /^Illustration: £267 a month pays off the balance before the 0% deal ends$/,
  },
];

describe("calculator headline live regions", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(CASES)(
    "$name announces its headline outcome after 1000ms",
    ({ element, control, value, expected }) => {
      render(element);
      const region = screen.getByRole("status");
      expect(region.textContent).toBe("");

      fireEvent.change(control(), { target: { value } });
      act(() => {
        vi.advanceTimersByTime(999);
      });
      expect(region.textContent).toBe("");

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(region.textContent).toMatch(expected);
    },
  );
});
