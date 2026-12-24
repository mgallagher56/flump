import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { AllowanceComparison } from "./AllowanceComparison";
import type { AllowanceComparisonProps } from "./AllowanceComparison";
import { allowanceComparisonStates } from "./AllowanceComparison.states";

const draw = (props: AllowanceComparisonProps) =>
  render(
    <ThemeProvider scheme="light">
      <AllowanceComparison {...props} />
    </ThemeProvider>,
  );
const open = () => userEvent.setup().press(screen.getByTestId("allowance-comparison-toggle"));

describe("AllowanceComparison", () => {
  it("starts closed, then shows the expenses beside the allowance", async () => {
    await draw(allowanceComparisonStates.tradingAllowanceUsed);
    expect(screen.queryByLabelText("Expenses you have recorded, £640")).toBeNull();
    await open();
    expect(screen.getByLabelText("Expenses you have recorded, £640")).toBeOnTheScreen();
    expect(screen.getByLabelText("Trading allowance, £1,000")).toBeOnTheScreen();
  });

  it("says when the income caps the allowance", async () => {
    await draw(allowanceComparisonStates.incomeUnderTheAllowance);
    await open();
    expect(
      screen.getByLabelText(
        "Trading allowance, £700, Limited to your income because it is below the allowance of £1,000",
      ),
    ).toBeOnTheScreen();
  });

  it("says a shared property's part, and who cannot use the allowance once asked", async () => {
    await draw(allowanceComparisonStates.sharedRental);
    await open();
    expect(screen.getByTestId("allowance-comparison-share")).toHaveTextContent(/50%/);
    expect(screen.queryByText(/Rent a Room Scheme/)).toBeNull();
    await userEvent.setup().press(screen.getByTestId("allowance-comparison-exclusions-toggle"));
    expect(screen.getByText(/Rent a Room Scheme/)).toBeOnTheScreen();
  });

  it("is open while the estimate is missing something, which it shows", async () => {
    await draw({
      ...allowanceComparisonStates.noEstimate,
      unknownEstimate: <Text>Add your salary</Text>,
    });
    expect(screen.getByText("Add your salary")).toBeOnTheScreen();
  });

  it("opens the GOV.UK page it names", async () => {
    const onOpenSource = jest.fn();
    await draw({ ...allowanceComparisonStates.tradingAllowanceUsed, onOpenSource });
    await open();
    await userEvent.setup().press(screen.getByTestId("allowance-comparison-source"));
    expect(onOpenSource.mock.calls).toEqual([
      ["https://www.gov.uk/guidance/tax-free-allowances-on-property-and-trading-income"],
    ]);
  });

  it("holds at double text", async () => {
    await expectHoldsAtDoubleText(
      <AllowanceComparison
        {...allowanceComparisonStates.noEstimate}
        unknownEstimate={<Text>Add your salary</Text>}
      />,
    );
  });
});
