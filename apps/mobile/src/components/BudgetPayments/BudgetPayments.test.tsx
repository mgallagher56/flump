import { render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BudgetPayments } from "./BudgetPayments";
import type { BudgetPaymentsProps } from "./BudgetPayments";
import { budgetPaymentsStates } from "./BudgetPayments.states";

const draw = (props: BudgetPaymentsProps) =>
  render(
    <ThemeProvider scheme="light">
      <BudgetPayments {...props} />
    </ThemeProvider>,
  );

describe("BudgetPayments", () => {
  it("lists each payment with its date, and says how many costs have none", async () => {
    await draw(budgetPaymentsStates.payments);
    expect(screen.getByRole("header", { name: "What comes out when" })).toBeOnTheScreen();
    expect(
      screen.getByText("Costs with a payment date in February 2027. 2 others have no date yet."),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Mobile phone, £12.50, 14th")).toBeOnTheScreen();
  });

  it("shows nothing until a cost has a date", async () => {
    await draw({ ...budgetPaymentsStates.payments, payments: [] });
    expect(screen.queryByTestId("budget-payments")).toBeNull();
  });

  it("keeps its words at double text size", async () => {
    await expectHoldsAtDoubleText(<BudgetPayments {...budgetPaymentsStates.payments} />);
  });
});
