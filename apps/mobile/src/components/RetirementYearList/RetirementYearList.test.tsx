import { render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { RetirementYearList } from "./RetirementYearList";
import type { RetirementYearListProps } from "./RetirementYearList";
import { retirementYearListStates } from "./RetirementYearList.states";

/** Made up for the test: one case and one year, already in words as the engine gives them. */
const DRAWER: RetirementYearListProps["drawer"] = {
  caseIncomeHeading: "Yearly income after tax",
  caseRows: [
    {
      growthCase: "middle",
      label: "Middle case (4%)",
      incomeGbp: 24_600,
      potGbp: 310_000,
      income: "~£24,600",
      pot: "~£310,000",
    },
  ],
  taxed: true,
  yearRows: [
    {
      age: 65,
      beforeTaxGbp: 27_000,
      taxGbp: 2400,
      afterTaxGbp: 24_600,
      housingGbp: 0,
      afterHousingGbp: 24_600,
      beforeTax: "~£27,000",
      tax: "~£2,400",
      afterTax: "~£24,600",
      housing: "£0",
      afterHousing: "~£24,600",
    },
  ],
};

const draw = (props: RetirementYearListProps) =>
  render(
    <ThemeProvider scheme="light">
      <RetirementYearList {...props} />
    </ThemeProvider>,
  );

describe("RetirementYearList", () => {
  it("a case as one block: its income and its pots, under the case's name", async () => {
    await draw({ drawer: DRAWER });
    expect(screen.getByText("Middle case (4%)")).toBeOnTheScreen();
    expect(screen.getByLabelText("Yearly income after tax, ~£24,600")).toBeOnTheScreen();
    expect(screen.getByLabelText("Pots at retirement, ~£310,000")).toBeOnTheScreen();
  });

  it("a year as one block with web's five columns while income tax is worked out", async () => {
    await draw({ drawer: DRAWER });
    expect(screen.getByText("Age 65")).toBeOnTheScreen();
    for (const label of [
      "Before tax, ~£27,000",
      "Income tax, ~£2,400",
      "After tax, ~£24,600",
      "Housing, £0",
      "After housing, ~£24,600",
    ]) {
      expect(screen.getByLabelText(label)).toBeOnTheScreen();
    }
  });

  it("income tax refused: the tax columns are left out, never shown as £0", async () => {
    await draw({ drawer: { ...DRAWER, taxed: false } });
    expect(screen.getByLabelText("Before tax, ~£27,000")).toBeOnTheScreen();
    expect(screen.queryByText("Income tax")).toBeNull();
    expect(screen.queryByText("After tax")).toBeNull();
  });

  it("the states are the engine's: three cases in web's order", () => {
    const rows = retirementYearListStates.taxed.drawer.caseRows;
    expect(rows.map((r) => r.growthCase)).toEqual(["lower", "middle", "higher"]);
    expect(rows.map((r) => r.label)).toEqual([
      "Lower case (2%)",
      "Middle case (4%)",
      "Higher case (6%)",
    ]);
  });
});
