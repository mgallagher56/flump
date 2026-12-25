import { FIELD_ERRORS } from "@flump/copy/accountForms";
import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChangeForms";
import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlanMoneyField } from "./PlanMoneyField";
import { planMoneyFieldStates } from "./PlanMoneyField.states";

describe("PlanMoneyField", () => {
  it("hands back the amount, says what it cannot read, and forgets that once it is gone", async () => {
    const onTyped = jest.fn();
    const onChange = jest.fn();
    const form = { ...planMoneyFieldStates.empty.form, onTyped };
    await render(
      <ThemeProvider scheme="light">
        <PlanMoneyField {...planMoneyFieldStates.empty} form={form} onChange={onChange} />
      </ThemeProvider>,
    );
    const user = userEvent.setup();
    await user.type(screen.getByTestId("plan-money-amount"), "12.34");
    expect(onChange).toHaveBeenLastCalledWith(12.34);
    expect(onTyped).toHaveBeenLastCalledWith("amount", null);
    await user.type(screen.getByTestId("plan-money-amount"), "5");
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(onTyped).toHaveBeenLastCalledWith("amount", FIELD_ERRORS.amount);
    await screen.unmount();
    expect(onTyped).toHaveBeenLastCalledWith("amount", null);
  });

  it("says a field can be left empty, to the eye and to a screen reader", async () => {
    await render(
      <ThemeProvider scheme="light">
        <PlanMoneyField {...planMoneyFieldStates.optional} />
      </ThemeProvider>,
    );
    expect(screen.getByText("Amount (optional)")).toBeOnTheScreen();
    expect(screen.getByLabelText("Amount (optional)")).toBeOnTheScreen();
  });

  it("says what is wrong under the field and in its name", async () => {
    await render(
      <ThemeProvider scheme="light">
        <PlanMoneyField {...planMoneyFieldStates.wrong} />
      </ThemeProvider>,
    );
    expect(screen.getByText(PLAN_FORM_PROBLEM.amount)).toBeOnTheScreen();
    expect(screen.getByLabelText(`Amount. ${PLAN_FORM_PROBLEM.amount}`)).toBeOnTheScreen();
  });

  it.each(Object.entries(planMoneyFieldStates))("holds at 200% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<PlanMoneyField {...props} />);
  });
});
