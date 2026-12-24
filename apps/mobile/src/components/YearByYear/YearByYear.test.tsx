import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { YearByYear } from "./YearByYear";
import type { YearByYearProps } from "./YearByYear";
import { yearByYearStates } from "./YearByYear.states";

const draw = (props: YearByYearProps) =>
  render(
    <ThemeProvider scheme="light">
      <YearByYear {...props} />
    </ThemeProvider>,
  );

describe("YearByYear", () => {
  it("reads each line as one item with every year's figure in order", async () => {
    await draw(yearByYearStates.twoYears);
    // By hand: £2,000 x 12 = £24,000 of turnover in each year, no expenses.
    expect(screen.getByTestId("year-by-year-seIncomeGross")).toHaveAccessibleName(
      "Turnover. 2025/26, £24,000. 2026/27, £24,000",
    );
    expect(screen.getByTestId("year-by-year-effectivePayeSalary")).toHaveAccessibleName(
      "Salary through PAYE. 2025/26, £30,000. 2026/27, £30,000",
    );
  });

  it("shows one section when it is picked", async () => {
    await draw(yearByYearStates.twoYears);
    const user = userEvent.setup();
    await user.press(screen.getByTestId("year-by-year-section"));
    await user.press(screen.getByTestId("year-by-year-section-option-Self-employed"));
    expect(screen.getByText("Turnover")).toBeOnTheScreen();
    expect(screen.queryByText("Rental income")).toBeNull();
    expect(screen.queryByText("Estimated tax bill")).toBeNull();
  });

  it("says a missing salary in words and offers to add it, never £0", async () => {
    const onAddSalary = jest.fn();
    await draw({ ...yearByYearStates.noSalary, onAddSalary });
    expect(screen.getByTestId("year-by-year-effectivePayeSalary")).toHaveAccessibleName(
      "Salary through PAYE. 2025/26, Not set. 2026/27, Not set",
    );
    await userEvent.setup().press(screen.getByTestId("year-by-year-add-salary"));
    expect(onAddSalary).toHaveBeenCalledTimes(1);
  });

  it("says why a year is not available, once", async () => {
    await draw(yearByYearStates.yearNotAvailable);
    expect(screen.getByTestId("year-by-year-netAdditionalTaxToPay")).toHaveAccessibleName(
      /^Estimated tax bill\. 2025\/26, Not available\. 2026\/27, £/,
    );
    expect(screen.getAllByTestId("year-by-year-note")).toHaveLength(1);
  });

  it("holds at double text", async () => {
    await expectHoldsAtDoubleText(<YearByYear {...yearByYearStates.twoYears} />);
  });
});
