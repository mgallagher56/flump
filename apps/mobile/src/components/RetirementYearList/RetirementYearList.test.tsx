import { render, screen, userEvent } from "@testing-library/react-native";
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
      label: "4% a year",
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
    expect(screen.getByText("If investments grow 4% a year")).toBeOnTheScreen();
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

  it("shows eight years, then all of them", async () => {
    const [first] = DRAWER.yearRows;
    const yearRows = first ? Array.from({ length: 20 }, (_, i) => ({ ...first, age: 65 + i })) : [];
    await draw({ drawer: { ...DRAWER, yearRows } });
    expect(screen.getAllByText(/^Age \d\d$/)).toHaveLength(8);
    await userEvent.setup().press(screen.getByRole("button", { name: "Show all 20 years" }));
    expect(screen.getAllByText(/^Age \d\d$/)).toHaveLength(20);
    await userEvent.setup().press(screen.getByRole("button", { name: "Show fewer years" }));
    expect(screen.getAllByText(/^Age \d\d$/)).toHaveLength(8);
  });

  it("the states are the engine's: three cases in web's order", () => {
    const rows = retirementYearListStates.taxed.drawer.caseRows;
    expect(rows.map((r) => r.growthCase)).toEqual(["lower", "middle", "higher"]);
    expect(rows.map((r) => r.label)).toEqual(["2% a year", "4% a year", "6% a year"]);
  });
});
