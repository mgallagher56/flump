import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { YearlyBills } from "./YearlyBills";
import type { YearlyBillsProps } from "./YearlyBills";
import { yearlyBillsStates } from "./YearlyBills.states";

const draw = (props: YearlyBillsProps) =>
  render(
    <ThemeProvider scheme="light">
      <YearlyBills {...props} />
    </ThemeProvider>,
  );

describe("YearlyBills", () => {
  it("says what to set aside, what needs to be put by already, and each bill with its month", async () => {
    await draw(yearlyBillsStates.bills);
    expect(screen.getByRole("header", { name: "Yearly and one-off bills" })).toBeOnTheScreen();
    expect(screen.getByTestId("budget-bills-monthly")).toHaveTextContent("£105");
    expect(screen.getByTestId("budget-bills-starting")).toHaveTextContent(
      "£285 needs to be put by already for every bill here to be covered when it is due.",
    );
    expect(screen.getByLabelText("Car insurance, £600, March 2027")).toBeOnTheScreen();
  });

  it("says so when setting the amount aside from now covers every bill", async () => {
    await draw(yearlyBillsStates.covered);
    expect(
      screen.getByText("Setting this aside from now covers every bill here when it is due."),
    ).toBeOnTheScreen();
  });

  it("opens the entry of a bill with no month", async () => {
    const onAddMonths = jest.fn();
    await draw({ ...yearlyBillsStates.noMonth, onAddMonths });
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Add months, Breakdown cover" }));
    expect(onAddMonths).toHaveBeenCalledWith("breakdown");
  });

  it("shows nothing where months cannot be set and no bill has one", async () => {
    await draw({ bills: yearlyBillsStates.noMonth.bills });
    expect(screen.queryByRole("header")).toBeNull();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<YearlyBills {...yearlyBillsStates.bills} />);
  });
});
